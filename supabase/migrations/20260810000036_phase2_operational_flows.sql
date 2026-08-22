-- Aşama 2: kalıcı ekip şablonları, güvenli araç silme ve kayıp/hasarlı zimmet hareketleri.
-- İleri yönlü ve idempotenttir; canlı veritabanına otomatik uygulanmaz.

create table if not exists public.team_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  team_type text not null,
  leader_personnel_id uuid references public.personnel(id) on delete set null,
  phone text,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.team_template_members (
  team_id uuid not null references public.team_templates(id) on delete cascade,
  personnel_id uuid not null references public.personnel(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (team_id, personnel_id)
);

drop trigger if exists team_templates_set_updated_at on public.team_templates;
create trigger team_templates_set_updated_at
before update on public.team_templates
for each row execute function public.set_updated_at();

alter table public.team_templates enable row level security;
alter table public.team_template_members enable row level security;
grant select, insert, update, delete on public.team_templates, public.team_template_members to authenticated;

drop policy if exists "team_templates_select_role_based" on public.team_templates;
create policy "team_templates_select_role_based" on public.team_templates
for select to authenticated using (public.can_view_all());
drop policy if exists "team_templates_write_permission" on public.team_templates;
create policy "team_templates_write_permission" on public.team_templates
for all to authenticated
using (public.has_module_write_permission('personnel'))
with check (public.has_module_write_permission('personnel'));

drop policy if exists "team_template_members_select_role_based" on public.team_template_members;
create policy "team_template_members_select_role_based" on public.team_template_members
for select to authenticated using (public.can_view_all());
drop policy if exists "team_template_members_write_permission" on public.team_template_members;
create policy "team_template_members_write_permission" on public.team_template_members
for all to authenticated
using (public.has_module_write_permission('personnel'))
with check (public.has_module_write_permission('personnel'));

grant delete on public.vehicles to authenticated;
drop policy if exists "vehicles_delete_permission" on public.vehicles;
create policy "vehicles_delete_permission" on public.vehicles
for delete to authenticated
using (public.has_module_write_permission('vehicles'));

create table if not exists public.inventory_custody_incidents (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  custody_balance_id uuid not null,
  material_id uuid not null references public.inventory_materials(id) on delete restrict,
  holder_type text not null check (holder_type in ('personnel', 'team')),
  holder_id uuid not null,
  holder_name text not null,
  quantity numeric(14, 3) not null check (quantity > 0),
  status text not null check (status in ('lost', 'damaged')),
  condition_note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_inventory_custody_incidents_created
  on public.inventory_custody_incidents(created_at desc);
alter table public.inventory_custody_incidents enable row level security;
grant select on public.inventory_custody_incidents to authenticated;
drop policy if exists "inventory_custody_incidents_select_role_based" on public.inventory_custody_incidents;
create policy "inventory_custody_incidents_select_role_based"
on public.inventory_custody_incidents for select to authenticated
using (public.can_view_all());

create or replace function public.record_inventory_custody_incident(
  p_request_id uuid,
  p_balance_id uuid,
  p_status text,
  p_condition_note text default null
)
returns public.inventory_custody_incidents
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_balance public.inventory_custody_balances;
  v_incident public.inventory_custody_incidents;
begin
  if not public.has_module_write_permission('custody') then
    raise exception 'Zimmet işlem yetkisi gerekli' using errcode = '42501';
  end if;
  if p_status not in ('lost', 'damaged') then
    raise exception 'Geçersiz zimmet olay durumu';
  end if;

  select * into v_incident
  from public.inventory_custody_incidents
  where request_id = p_request_id;
  if found then return v_incident; end if;

  select * into v_balance
  from public.inventory_custody_balances
  where id = p_balance_id
  for update;
  if not found then raise exception 'Aktif zimmet bulunamadı'; end if;

  insert into public.inventory_custody_incidents (
    request_id, custody_balance_id, material_id, holder_type, holder_id,
    holder_name, quantity, status, condition_note, created_by
  ) values (
    p_request_id, v_balance.id, v_balance.material_id, v_balance.holder_type,
    v_balance.holder_id, v_balance.holder_name, v_balance.quantity,
    p_status, nullif(trim(p_condition_note), ''), auth.uid()
  )
  on conflict (request_id) do update set request_id = excluded.request_id
  returning * into v_incident;

  delete from public.inventory_custody_balances where id = v_balance.id;
  return v_incident;
end;
$$;

revoke all on function public.record_inventory_custody_incident(uuid, uuid, text, text) from public;
grant execute on function public.record_inventory_custody_incident(uuid, uuid, text, text) to authenticated;

create or replace function public.record_inventory_adjustment(
  p_material_id uuid,
  p_new_quantity numeric,
  p_description text default null
)
returns public.inventory_materials
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_material public.inventory_materials;
  v_difference numeric(14, 3);
  v_movement_type public.inventory_movement_type;
begin
  if not public.has_module_write_permission('inventory') then
    raise exception 'Stok güncelleme yetkisi gerekli' using errcode = '42501';
  end if;
  if p_new_quantity is null or p_new_quantity < 0 then
    raise exception 'Yeni stok miktarı sıfır veya daha büyük olmalıdır';
  end if;

  select * into v_material
  from public.inventory_materials
  where id = p_material_id
  for update;
  if not found then raise exception 'Malzeme bulunamadı'; end if;
  if v_material.unit = 'piece' and p_new_quantity <> trunc(p_new_quantity) then
    raise exception 'Adet biriminde miktar tam sayı olmalıdır';
  end if;

  v_difference := p_new_quantity - v_material.stock_quantity;
  if v_difference = 0 then raise exception 'Yeni stok miktarı mevcut stokla aynı'; end if;
  v_movement_type := case when v_difference > 0 then 'in' else 'out' end;

  update public.inventory_materials
  set stock_quantity = p_new_quantity, updated_by = auth.uid()
  where id = p_material_id
  returning * into v_material;

  insert into public.inventory_movements (
    material_id, movement_type, quantity, usage_location,
    description, balance_after, created_by
  ) values (
    p_material_id, v_movement_type, abs(v_difference),
    case when v_movement_type = 'out' then 'Stok düzeltme' else null end,
    concat(
      '[Stok düzeltme] ',
      p_new_quantity - v_difference, ' → ', p_new_quantity,
      case when nullif(trim(p_description), '') is null then '' else ' · ' || trim(p_description) end
    ),
    p_new_quantity, auth.uid()
  );
  return v_material;
end;
$$;

revoke all on function public.record_inventory_adjustment(uuid, numeric, text) from public;
grant execute on function public.record_inventory_adjustment(uuid, numeric, text) to authenticated;
