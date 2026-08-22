-- =============================================================================
-- Aşama 5 — Personel, puantaj, araç, stok/zimmet ve iş planı özellik eşitliği
-- =============================================================================
-- Bu dosya ileri yönlüdür ve tekrar çalıştırılabilir (idempotent).
-- Canlı veritabanına OTOMATİK UYGULANMAZ; elle çalıştırılmalıdır.
--
-- MEVCUT VERİ KORUMA NOTU:
--   * Hiçbir tablo drop edilmez, hiçbir kayıt toplu silinmez.
--   * Tek veri dokunuşu, YENİ eklenen inventory_materials.material_category
--     kolonunun geriye dönük sınıflandırılmasıdır (bkz. Bölüm 4). Bu kolon
--     bu migration ile ilk kez oluşturulduğu için mevcut kullanıcı verisi
--     üzerine yazılmaz; yalnız varsayılan değeri ('stock') düzeltilir.
--   * Uygulama öncesi veritabanı yedeği alınması önerilir.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Bölüm 1 — Muhasebe rolünün modül yazma yetkileri
-- -----------------------------------------------------------------------------
-- Muhasebe varsayılan olarak personel/puantaj için SALT OKUNURDUR
-- (can_view_personnel_attendance zaten 'accounting' rolünü kapsıyor).
-- Şantiye şefi isterse modül bazında yazma yetkisi verebilsin diye
-- has_module_write_permission muhasebe rolünü de değerlendirir.

insert into public.company_manager_permissions (user_id)
select p.id from public.profiles p
where p.role = 'accounting' and p.is_approved = true
on conflict (user_id) do nothing;

create or replace function public.has_module_write_permission(p_module text)
returns boolean language sql stable security definer
set search_path = public set row_security = off
as $$
  select case
    when public.current_user_role() = 'site_chief' then true
    when public.current_user_role() not in ('company_manager', 'accounting') then false
    else coalesce((
      select case p_module
        when 'projects' then projects_write
        when 'work_plans' then work_plans_write
        when 'personnel' then personnel_write
        when 'attendance' then attendance_write
        when 'vehicles' then vehicles_write
        when 'inventory' then inventory_write
        when 'custody' then custody_write
        when 'productions' then productions_write
        else false
      end
      from public.company_manager_permissions
      where user_id = auth.uid()
    ), false)
  end;
$$;

comment on function public.has_module_write_permission(text) is
  'Modül yazma yetkisi: şantiye şefi her zaman, şirket yöneticisi ve muhasebe yalnız açıkça verilen modüllerde.';

create or replace function public.set_company_manager_permission(
  p_user_id uuid, p_module text, p_enabled boolean
)
returns public.company_manager_permissions language plpgsql security definer
set search_path = public set row_security = off
as $$
declare
  v_permissions public.company_manager_permissions;
  v_role text;
begin
  if not public.is_site_chief() then
    raise exception 'Bu işlem için şantiye şefi yetkisi gerekli' using errcode = '42501';
  end if;
  if p_module not in (
    'projects','work_plans','personnel','attendance',
    'vehicles','inventory','custody','productions'
  ) then raise exception 'Geçersiz yetki alanı'; end if;

  select role into v_role from public.profiles
  where id = p_user_id and is_approved = true;
  if v_role is null or v_role not in ('company_manager', 'accounting') then
    raise exception 'Kullanıcı yetkilendirilebilir bir rolde değil';
  end if;

  insert into public.company_manager_permissions(user_id, updated_by)
  values (p_user_id, auth.uid()) on conflict(user_id) do nothing;
  update public.company_manager_permissions set
    projects_write = case when p_module='projects' then p_enabled else projects_write end,
    work_plans_write = case when p_module='work_plans' then p_enabled else work_plans_write end,
    personnel_write = case when p_module='personnel' then p_enabled else personnel_write end,
    attendance_write = case when p_module='attendance' then p_enabled else attendance_write end,
    vehicles_write = case when p_module='vehicles' then p_enabled else vehicles_write end,
    inventory_write = case when p_module='inventory' then p_enabled else inventory_write end,
    custody_write = case when p_module='custody' then p_enabled else custody_write end,
    productions_write = case when p_module='productions' then p_enabled else productions_write end,
    updated_by = auth.uid()
  where user_id = p_user_id returning * into v_permissions;
  return v_permissions;
end;
$$;

-- NOT: personel/puantaj okuma politikaları (personnel_select_role_based,
-- attendance_records select) zaten can_view_personnel_attendance() kullanıyor ve
-- muhasebe rolünü kapsıyor; bu migration onlara dokunmaz.


-- -----------------------------------------------------------------------------
-- Bölüm 2 — Puantaj: aylık not, dönem arşivi, bordro v3
-- -----------------------------------------------------------------------------

create table if not exists public.attendance_month_notes (
  year integer not null check (year between 2000 and 2100),
  month integer not null check (month between 1 and 12),
  notes text not null default '',
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (year, month)
);

drop trigger if exists attendance_month_notes_set_updated_at on public.attendance_month_notes;
create trigger attendance_month_notes_set_updated_at
before update on public.attendance_month_notes
for each row execute function public.set_updated_at();

alter table public.attendance_month_notes enable row level security;
grant select, insert, update on public.attendance_month_notes to authenticated;

drop policy if exists "attendance_month_notes_select" on public.attendance_month_notes;
create policy "attendance_month_notes_select" on public.attendance_month_notes
for select to authenticated using (public.can_view_personnel_attendance());

drop policy if exists "attendance_month_notes_insert" on public.attendance_month_notes;
create policy "attendance_month_notes_insert" on public.attendance_month_notes
for insert to authenticated with check (public.has_module_write_permission('attendance'));

drop policy if exists "attendance_month_notes_update" on public.attendance_month_notes;
create policy "attendance_month_notes_update" on public.attendance_month_notes
for update to authenticated using (public.has_module_write_permission('attendance'))
with check (public.has_module_write_permission('attendance'));

comment on table public.attendance_month_notes is
  'Ay bazında tek satırlık puantaj notu (yıl+ay birincil anahtar).';

-- Kayıt bulunan puantaj dönemleri (arşiv listesi).
create or replace function public.get_attendance_periods()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(period order by (period->>'year')::int desc, (period->>'month')::int desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'year', extract(year from ar.attendance_date)::integer,
      'month', extract(month from ar.attendance_date)::integer,
      'record_count', count(*)::integer,
      'personnel_count', count(distinct ar.personnel_id)::integer,
      'worked_days', count(*) filter (where ar.status = 'worked')::integer
    ) period
    from public.attendance_records ar
    group by extract(year from ar.attendance_date), extract(month from ar.attendance_date)
  ) periods;
$$;

revoke all on function public.get_attendance_periods() from public, anon;
grant execute on function public.get_attendance_periods() to authenticated;

-- Bordro v3: pazar günü çalışması hafta tatili hakkını korur ve bir gün
-- ek mesai olarak eklenir. Hak edilen gün = çalışılan + hafta tatili + pazar mesaisi.
create or replace function public.get_monthly_payroll(p_year integer, p_month integer)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_start date;
  v_end date;
  v_effective_end date;
  v_today date := timezone('Europe/Istanbul', now())::date;
  v_now_time time := timezone('Europe/Istanbul', now())::time;
  v_result jsonb;
begin
  if p_year < 2000 or p_year > 2100 or p_month < 1 or p_month > 12 then
    raise exception 'Geçersiz ay veya yıl';
  end if;
  v_start := make_date(p_year, p_month, 1);
  v_end := (v_start + interval '1 month - 1 day')::date;
  v_effective_end := least(v_end, case when v_now_time >= time '09:00' then v_today else v_today - 1 end);

  select coalesce(jsonb_agg(jsonb_build_object(
    'personnel_id', p.id,
    'full_name', p.full_name,
    'monthly_salary', p.monthly_salary,
    'worked_days', coalesce(a.worked_days, 0),
    'weekly_rest_days', coalesce(a.weekly_rest_days, 0),
    'payable_days', coalesce(a.worked_days,0) + coalesce(a.weekly_rest_days,0) + coalesce(a.overtime_days,0),
    'absence_days', coalesce(a.absence_days, 0),
    'report_days', coalesce(a.report_days, 0),
    'leave_days', coalesce(a.leave_days, 0),
    'overtime_days', coalesce(a.overtime_days, 0),
    'advance_total', coalesce(v.advance_total, 0),
    'absence_deduction', round((p.monthly_salary / 30) * coalesce(a.absence_days, 0), 2),
    'overtime_payment', round((p.monthly_salary / 30) * coalesce(a.overtime_days, 0), 2),
    'gross_accrued', round((p.monthly_salary / 30) * (coalesce(a.worked_days,0) + coalesce(a.weekly_rest_days,0)), 2),
    'net_receivable', greatest(0, round(
      (p.monthly_salary / 30) * (coalesce(a.worked_days,0) + coalesce(a.weekly_rest_days,0) + coalesce(a.overtime_days,0))
      - coalesce(v.advance_total, 0), 2))
  ) order by p.full_name), '[]'::jsonb) into v_result
  from public.personnel p
  left join lateral (
    select
      count(*) filter (where ar.status = 'worked' and extract(isodow from ar.attendance_date) <> 7)::integer worked_days,
      count(*) filter (where extract(isodow from ar.attendance_date) = 7 and ar.status in ('weekly_rest','worked'))::integer weekly_rest_days,
      count(*) filter (where ar.status::text in ('absent','unexcused_absence'))::integer absence_days,
      count(*) filter (where ar.status = 'medical_report')::integer report_days,
      count(*) filter (where ar.status = 'leave')::integer leave_days,
      count(*) filter (where ar.status = 'worked' and extract(isodow from ar.attendance_date) = 7)::integer overtime_days
    from public.attendance_records ar
    where ar.personnel_id = p.id and ar.attendance_date between v_start and v_effective_end
  ) a on true
  left join lateral (
    select coalesce(sum(pa.amount), 0) advance_total
    from public.personnel_advances pa
    where pa.personnel_id = p.id and pa.advance_date between v_start and least(v_end, v_today)
  ) v on true;
  return v_result;
end;
$$;

revoke all on function public.get_monthly_payroll(integer, integer) from public, anon;
grant execute on function public.get_monthly_payroll(integer, integer) to authenticated;

comment on function public.get_monthly_payroll(integer, integer) is
  'Bordro v3: pazar çalışması hafta tatili hakkını korur, ayrıca ek mesai günü olarak ödenir.';


-- -----------------------------------------------------------------------------
-- Bölüm 3 — Araçlar: personel ataması ve yakıt/kilometre kayıtları
-- -----------------------------------------------------------------------------

alter table public.vehicles
  add column if not exists assigned_personnel_id uuid
  references public.personnel(id) on delete set null;

create unique index if not exists vehicles_one_per_personnel_unique
  on public.vehicles(assigned_personnel_id)
  where assigned_personnel_id is not null;

create index if not exists idx_vehicles_assigned_personnel
  on public.vehicles(assigned_personnel_id);

create or replace function public.assign_vehicle_personnel(
  p_vehicle_id uuid,
  p_personnel_id uuid default null
)
returns public.vehicles
language plpgsql security definer
set search_path = public set row_security = off
as $$
declare v_vehicle public.vehicles;
begin
  if not public.has_module_write_permission('vehicles') then
    raise exception 'Araç işlem yetkisi gerekli' using errcode = '42501';
  end if;
  if p_personnel_id is not null and not exists (
    select 1 from public.personnel where id = p_personnel_id and is_active = true
  ) then raise exception 'Aktif personel bulunamadı'; end if;

  update public.vehicles
  set assigned_personnel_id = p_personnel_id, updated_by = auth.uid()
  where id = p_vehicle_id
  returning * into v_vehicle;
  if not found then raise exception 'Araç bulunamadı'; end if;
  return v_vehicle;
exception when unique_violation then
  raise exception 'Bu personelin üzerinde zaten başka bir araç var';
end;
$$;

revoke all on function public.assign_vehicle_personnel(uuid, uuid) from public;
grant execute on function public.assign_vehicle_personnel(uuid, uuid) to authenticated;

create table if not exists public.vehicle_fuel_logs (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  fuel_date date not null default current_date,
  odometer_km bigint not null check (odometer_km >= 0),
  liters numeric(10, 3) not null check (liters > 0),
  total_amount numeric(14, 2) check (total_amount is null or total_amount >= 0),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.vehicle_fuel_logs
  add column if not exists total_amount numeric(14, 2);

create index if not exists idx_vehicle_fuel_logs_vehicle_date
  on public.vehicle_fuel_logs(vehicle_id, fuel_date desc, created_at desc);

alter table public.vehicle_fuel_logs enable row level security;
grant select on public.vehicle_fuel_logs to authenticated;

drop policy if exists "vehicle_fuel_logs_select_role_based" on public.vehicle_fuel_logs;
create policy "vehicle_fuel_logs_select_role_based"
  on public.vehicle_fuel_logs for select to authenticated
  using (public.can_view_all() or public.has_module_write_permission('vehicles'));

-- Yakıt kaydı aracın güncel kilometresini de yükseltir.
create or replace function public.record_vehicle_fuel_purchase(
  p_vehicle_id uuid,
  p_fuel_date date,
  p_odometer_km bigint,
  p_liters numeric,
  p_total_amount numeric default null,
  p_notes text default null
)
returns public.vehicle_fuel_logs
language plpgsql security definer
set search_path = public set row_security = off
as $$
declare
  v_vehicle public.vehicles;
  v_latest_km bigint;
  v_log public.vehicle_fuel_logs;
begin
  if not public.has_module_write_permission('vehicles') then
    raise exception 'Araç işlem yetkisi gerekli' using errcode = '42501';
  end if;
  if p_fuel_date is null or p_fuel_date > timezone('Europe/Istanbul', now())::date then
    raise exception 'Yakıt tarihi geçersiz';
  end if;
  if p_liters is null or p_liters <= 0 then
    raise exception 'Litre sıfırdan büyük olmalıdır';
  end if;
  if p_total_amount is not null and p_total_amount < 0 then
    raise exception 'Tutar negatif olamaz';
  end if;

  select * into v_vehicle from public.vehicles where id = p_vehicle_id for update;
  if not found then raise exception 'Araç bulunamadı'; end if;

  select max(odometer_km) into v_latest_km
  from public.vehicle_fuel_logs where vehicle_id = p_vehicle_id;
  v_latest_km := greatest(coalesce(v_vehicle.current_km, 0), coalesce(v_latest_km, 0));
  if p_odometer_km is null or p_odometer_km < v_latest_km then
    raise exception 'Yeni kilometre mevcut kilometreden düşük olamaz. Mevcut: % km', v_latest_km;
  end if;

  insert into public.vehicle_fuel_logs
    (vehicle_id, fuel_date, odometer_km, liters, total_amount, notes, created_by)
  values (p_vehicle_id, p_fuel_date, p_odometer_km, p_liters, p_total_amount,
    nullif(trim(p_notes), ''), auth.uid())
  returning * into v_log;

  update public.vehicles
  set current_km = greatest(coalesce(current_km, 0), p_odometer_km), updated_by = auth.uid()
  where id = p_vehicle_id;
  return v_log;
end;
$$;

revoke all on function public.record_vehicle_fuel_purchase(uuid, date, bigint, numeric, numeric, text) from public;
grant execute on function public.record_vehicle_fuel_purchase(uuid, date, bigint, numeric, numeric, text) to authenticated;

-- Muayene / sigorta uyarıları: 15 gün veya daha az kalanlar, en yakın önce.
create or replace function public.get_vehicle_document_alerts(p_within_days integer default 15)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(alert order by (alert->>'days_left')::int asc, alert->>'plate'), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'vehicle_id', v.id, 'plate', v.plate, 'document_type', d.document_type,
      'due_date', d.due_date, 'days_left', (d.due_date - timezone('Europe/Istanbul', now())::date)::integer
    ) alert
    from public.vehicles v
    cross join lateral (
      values ('inspection', v.inspection_date), ('insurance', v.insurance_date)
    ) as d(document_type, due_date)
    where d.due_date is not null
      and d.due_date - timezone('Europe/Istanbul', now())::date <= greatest(coalesce(p_within_days, 15), 0)
  ) alerts;
$$;

revoke all on function public.get_vehicle_document_alerts(integer) from public, anon;
grant execute on function public.get_vehicle_document_alerts(integer) to authenticated;


-- -----------------------------------------------------------------------------
-- Bölüm 4 — Stok / zimmet: stok–ekipman ayrımı ve araç zimmeti
-- -----------------------------------------------------------------------------

alter table public.inventory_materials
  add column if not exists material_category text not null default 'stock';

alter table public.inventory_materials
  drop constraint if exists inventory_materials_material_category_check;
alter table public.inventory_materials
  add constraint inventory_materials_material_category_check
  check (material_category in ('stock', 'equipment'));

comment on column public.inventory_materials.material_category is
  'stock: saha sarf malzemesi (stok hareketine girer); equipment: zimmetlenen ekipman (stok hareketine girmez).';

-- Geriye dönük sınıflandırma: kolon bu migration ile eklendiği için tüm satırlar
-- 'stock' varsayılanıyla başlar. Halihazırda zimmetlenmiş malzemeler tanım gereği
-- ekipmandır; yalnız bu satırların yeni kolonu düzeltilir. Kullanıcı verisi silinmez.
update public.inventory_materials m
set material_category = 'equipment'
where m.material_category = 'stock'
  and (
    exists (select 1 from public.inventory_custody_balances b where b.material_id = m.id)
    or exists (select 1 from public.inventory_custody_movements c where c.material_id = m.id)
  );

create index if not exists idx_inventory_materials_category_name
  on public.inventory_materials(material_category, material_name);

-- Zimmet tarafları: depo ↔ personel ↔ ekip ↔ araç
alter table public.inventory_custody_balances
  drop constraint if exists inventory_custody_balances_holder_type_check;
alter table public.inventory_custody_balances
  add constraint inventory_custody_balances_holder_type_check
  check (holder_type in ('personnel', 'team', 'vehicle'));

alter table public.inventory_custody_movements
  drop constraint if exists inventory_custody_movements_from_type_check;
alter table public.inventory_custody_movements
  add constraint inventory_custody_movements_from_type_check
  check (from_type in ('warehouse', 'personnel', 'team', 'vehicle'));

alter table public.inventory_custody_movements
  drop constraint if exists inventory_custody_movements_to_type_check;
alter table public.inventory_custody_movements
  add constraint inventory_custody_movements_to_type_check
  check (to_type in ('warehouse', 'personnel', 'team', 'vehicle'));

do $$
begin
  if to_regclass('public.inventory_custody_incidents') is not null then
    alter table public.inventory_custody_incidents
      drop constraint if exists inventory_custody_incidents_holder_type_check;
    alter table public.inventory_custody_incidents
      add constraint inventory_custody_incidents_holder_type_check
      check (holder_type in ('personnel', 'team', 'vehicle'));
  end if;
end $$;

-- Ekipman kalemleri stok giriş/çıkış hareketine girmez.
create or replace function public.record_inventory_movement(
  p_material_id uuid,
  p_movement_type public.inventory_movement_type,
  p_quantity numeric,
  p_usage_location text default null,
  p_description text default null
)
returns public.inventory_materials
language plpgsql
security definer
set search_path = public
as $$
declare
  v_material public.inventory_materials;
  v_new_balance numeric(14, 3);
begin
  if auth.uid() is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Miktar sıfırdan büyük olmalıdır';
  end if;

  select * into v_material from public.inventory_materials
  where id = p_material_id for update;
  if not found then raise exception 'Malzeme bulunamadı'; end if;
  if v_material.material_category = 'equipment' then
    raise exception 'Ekipman kalemleri stok hareketine giremez; zimmet transferi kullanın';
  end if;
  if v_material.unit = 'piece' and p_quantity <> trunc(p_quantity) then
    raise exception 'Adet biriminde miktar tam sayı olmalıdır';
  end if;
  if p_movement_type = 'out'
    and char_length(trim(coalesce(p_usage_location, ''))) < 2 then
    raise exception 'Kullanım yeri zorunlu';
  end if;

  v_new_balance := case
    when p_movement_type = 'in' then v_material.stock_quantity + p_quantity
    else v_material.stock_quantity - p_quantity
  end;
  if v_new_balance < 0 then
    raise exception 'Yetersiz stok. Mevcut: %', v_material.stock_quantity;
  end if;

  update public.inventory_materials
  set stock_quantity = v_new_balance, updated_by = auth.uid()
  where id = p_material_id
  returning * into v_material;

  insert into public.inventory_movements (
    material_id, movement_type, quantity, usage_location,
    description, balance_after, created_by
  ) values (
    p_material_id, p_movement_type, p_quantity,
    case when p_movement_type = 'out' then trim(p_usage_location) else null end,
    nullif(trim(p_description), ''), v_new_balance, auth.uid()
  );
  return v_material;
end;
$$;

revoke all on function public.record_inventory_movement(
  uuid, public.inventory_movement_type, numeric, text, text
) from public;
grant execute on function public.record_inventory_movement(
  uuid, public.inventory_movement_type, numeric, text, text
) to authenticated;

-- Kategori seçilerek malzeme oluşturma (opsiyonel ilk araç zimmeti ile).
create or replace function public.create_inventory_item(
  p_material_name text,
  p_material_code text,
  p_unit public.inventory_unit,
  p_initial_quantity numeric,
  p_notes text default null,
  p_material_category text default 'stock',
  p_vehicle_id uuid default null
)
returns public.inventory_materials
language plpgsql
security definer
set search_path = public set row_security = off
as $$
declare
  v_material public.inventory_materials;
  v_plate text;
  v_category text := coalesce(nullif(trim(p_material_category), ''), 'stock');
begin
  if v_category not in ('stock', 'equipment') then
    raise exception 'Geçersiz malzeme kategorisi';
  end if;
  if not public.has_module_write_permission(
    case when v_category = 'equipment' then 'custody' else 'inventory' end
  ) then
    raise exception 'Malzeme ekleme yetkisi gerekli' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_material_name, ''))) < 2 then
    raise exception 'Malzeme cinsi zorunlu';
  end if;
  if p_initial_quantity is null or p_initial_quantity <= 0 then
    raise exception 'Başlangıç miktarı sıfırdan büyük olmalıdır';
  end if;
  if p_unit = 'piece' and p_initial_quantity <> trunc(p_initial_quantity) then
    raise exception 'Adet biriminde miktar tam sayı olmalıdır';
  end if;
  if p_vehicle_id is not null and v_category <> 'equipment' then
    raise exception 'Yalnız ekipman kalemleri araca zimmetlenebilir';
  end if;

  insert into public.inventory_materials (
    material_code, material_name, unit, stock_quantity,
    notes, material_category, created_by, updated_by
  ) values (
    nullif(trim(p_material_code), ''), trim(p_material_name), p_unit,
    case when p_vehicle_id is null then p_initial_quantity else 0 end,
    nullif(trim(p_notes), ''), v_category, auth.uid(), auth.uid()
  ) returning * into v_material;

  insert into public.inventory_movements (
    material_id, movement_type, quantity, description, balance_after, created_by
  ) values (
    v_material.id, 'in', p_initial_quantity,
    case when v_category = 'equipment' then 'İlk ekipman girişi' else 'İlk stok girişi' end,
    case when p_vehicle_id is null then p_initial_quantity else 0 end, auth.uid()
  );

  if p_vehicle_id is not null then
    select plate into v_plate from public.vehicles where id = p_vehicle_id;
    if v_plate is null then raise exception 'Araç bulunamadı'; end if;
    insert into public.inventory_custody_balances
      (material_id, holder_type, holder_id, holder_name, quantity, updated_by)
    values (v_material.id, 'vehicle', p_vehicle_id, v_plate, p_initial_quantity, auth.uid());
    insert into public.inventory_custody_movements
      (material_id, from_type, from_id, from_name, to_type, to_id, to_name, quantity, notes, created_by)
    values (v_material.id, 'warehouse', null, 'Yeni Malzeme Girişi', 'vehicle', p_vehicle_id,
      v_plate, p_initial_quantity, 'İlk girişte araca zimmetlendi', auth.uid());
  end if;
  return v_material;
end;
$$;

revoke all on function public.create_inventory_item(
  text, text, public.inventory_unit, numeric, text, text, uuid
) from public;
grant execute on function public.create_inventory_item(
  text, text, public.inventory_unit, numeric, text, text, uuid
) to authenticated;

-- Zimmet transferi: depo ↔ personel ↔ ekip ↔ araç, yalnız ekipman kalemleri.
create or replace function public.transfer_inventory_custody(
  p_material_id uuid,
  p_quantity numeric,
  p_from_type text,
  p_from_id uuid,
  p_to_type text,
  p_to_id uuid,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public set row_security = off
as $$
declare
  v_material public.inventory_materials;
  v_source public.inventory_custody_balances;
  v_from_name text;
  v_to_name text;
  v_source_remaining numeric(14, 3);
  v_destination_quantity numeric(14, 3);
begin
  if not public.has_module_write_permission('custody') then
    raise exception 'Zimmet işlem yetkisi gerekli' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Miktar sıfırdan büyük olmalıdır';
  end if;
  if p_from_type not in ('warehouse','personnel','team','vehicle')
    or p_to_type not in ('warehouse','personnel','team','vehicle') then
    raise exception 'Geçersiz transfer konumu';
  end if;
  if (p_from_type = 'warehouse' and p_from_id is not null)
    or (p_from_type <> 'warehouse' and p_from_id is null)
    or (p_to_type = 'warehouse' and p_to_id is not null)
    or (p_to_type <> 'warehouse' and p_to_id is null) then
    raise exception 'Transfer konumu bilgisi geçersiz';
  end if;
  if p_from_type = p_to_type and p_from_id is not distinct from p_to_id then
    raise exception 'Kaynak ve hedef aynı olamaz';
  end if;

  select * into v_material from public.inventory_materials
  where id = p_material_id for update;
  if not found then raise exception 'Malzeme bulunamadı'; end if;
  if v_material.material_category <> 'equipment' then
    raise exception 'Saha stok malzemesi zimmetlenemez; yalnız ekipman kalemleri zimmete girer';
  end if;
  if v_material.unit = 'piece' and p_quantity <> trunc(p_quantity) then
    raise exception 'Adet biriminde miktar tam sayı olmalıdır';
  end if;

  if p_from_type = 'warehouse' then
    if v_material.stock_quantity < p_quantity then
      raise exception 'Şantiye deposunda yetersiz miktar. Mevcut: %', v_material.stock_quantity;
    end if;
    v_from_name := 'Şantiye Deposu';
    update public.inventory_materials
    set stock_quantity = stock_quantity - p_quantity, updated_by = auth.uid()
    where id = p_material_id;
    v_source_remaining := v_material.stock_quantity - p_quantity;
  else
    select * into v_source from public.inventory_custody_balances
    where material_id = p_material_id and holder_type = p_from_type
      and holder_id = p_from_id for update;
    if not found or v_source.quantity < p_quantity then
      raise exception 'Kaynak zimmette yetersiz malzeme';
    end if;
    v_from_name := v_source.holder_name;
    v_source_remaining := v_source.quantity - p_quantity;
    if v_source_remaining = 0 then
      delete from public.inventory_custody_balances where id = v_source.id;
    else
      update public.inventory_custody_balances
      set quantity = v_source_remaining, updated_by = auth.uid()
      where id = v_source.id;
    end if;
  end if;

  if p_to_type = 'warehouse' then
    v_to_name := 'Şantiye Deposu';
    update public.inventory_materials
    set stock_quantity = stock_quantity + p_quantity, updated_by = auth.uid()
    where id = p_material_id
    returning stock_quantity into v_destination_quantity;
  else
    if p_to_type = 'vehicle' then
      select plate into v_to_name from public.vehicles where id = p_to_id;
    elsif p_to_type = 'personnel' then
      select full_name into v_to_name from public.personnel where id = p_to_id;
    else
      select concat('Ekip · ', team_type, ' · ', project_name) into v_to_name
      from public.daily_work_plan_teams where id = p_to_id;
    end if;
    if v_to_name is null then raise exception 'Hedef bulunamadı'; end if;

    insert into public.inventory_custody_balances
      (material_id, holder_type, holder_id, holder_name, quantity, updated_by)
    values (p_material_id, p_to_type, p_to_id, v_to_name, p_quantity, auth.uid())
    on conflict (material_id, holder_type, holder_id) do update set
      quantity = public.inventory_custody_balances.quantity + excluded.quantity,
      holder_name = excluded.holder_name, updated_by = auth.uid()
    returning quantity into v_destination_quantity;
  end if;

  insert into public.inventory_custody_movements
    (material_id, from_type, from_id, from_name, to_type, to_id, to_name, quantity, notes, created_by)
  values (p_material_id, p_from_type, p_from_id, v_from_name,
    p_to_type, p_to_id, v_to_name, p_quantity, nullif(trim(p_notes), ''), auth.uid());

  return jsonb_build_object('material_id', p_material_id,
    'source_remaining', v_source_remaining, 'destination_quantity', v_destination_quantity);
end;
$$;

revoke all on function public.transfer_inventory_custody(
  uuid, numeric, text, uuid, text, uuid, text
) from public;
grant execute on function public.transfer_inventory_custody(
  uuid, numeric, text, uuid, text, uuid, text
) to authenticated;

-- Stok kalemlerinin zimmet tablolarına sızmasını engelleyen bekçi.
create or replace function public.guard_material_category_flow()
returns trigger
language plpgsql
set search_path = public
as $$
declare v_category text;
begin
  select material_category into v_category
  from public.inventory_materials where id = new.material_id;
  if v_category is distinct from 'equipment' then
    raise exception 'Saha stok malzemesi zimmet kaydına eklenemez';
  end if;
  return new;
end;
$$;

drop trigger if exists custody_balances_category_guard on public.inventory_custody_balances;
create trigger custody_balances_category_guard
before insert or update on public.inventory_custody_balances
for each row execute function public.guard_material_category_flow();

drop trigger if exists custody_movements_category_guard on public.inventory_custody_movements;
create trigger custody_movements_category_guard
before insert or update on public.inventory_custody_movements
for each row execute function public.guard_material_category_flow();

-- Araç ekipman listesi (Word/Excel çıktısı için tek sorgu).
create or replace function public.get_vehicle_equipment(p_vehicle_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'balance_id', b.id,
    'material_id', m.id,
    'material_code', m.material_code,
    'material_name', m.material_name,
    'unit', m.unit,
    'quantity', b.quantity,
    'updated_at', b.updated_at
  ) order by m.material_name), '[]'::jsonb)
  from public.inventory_custody_balances b
  join public.inventory_materials m on m.id = b.material_id
  where b.holder_type = 'vehicle' and b.holder_id = p_vehicle_id;
$$;

revoke all on function public.get_vehicle_equipment(uuid) from public, anon;
grant execute on function public.get_vehicle_equipment(uuid) to authenticated;


-- -----------------------------------------------------------------------------
-- Bölüm 5 — İş planı: taslaklar ve geçmiş plan silme kuralları
-- -----------------------------------------------------------------------------

create table if not exists public.daily_work_plan_drafts (
  id uuid primary key default gen_random_uuid(),
  title text not null default '' ,
  plan_date date not null,
  notes text,
  teams jsonb not null default '[]'::jsonb,
  absences jsonb not null default '[]'::jsonb,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.daily_work_plan_drafts
  add column if not exists title text not null default '';

create index if not exists idx_daily_work_plan_drafts_updated
  on public.daily_work_plan_drafts (updated_at desc);

drop trigger if exists daily_work_plan_drafts_set_updated_at on public.daily_work_plan_drafts;
create trigger daily_work_plan_drafts_set_updated_at
before update on public.daily_work_plan_drafts
for each row execute function public.set_updated_at();

alter table public.daily_work_plan_drafts enable row level security;
grant select, insert, update, delete on public.daily_work_plan_drafts to authenticated;

drop policy if exists "work_plan_drafts_select" on public.daily_work_plan_drafts;
create policy "work_plan_drafts_select" on public.daily_work_plan_drafts
  for select to authenticated using (public.current_user_role() <> 'pending');

drop policy if exists "work_plan_drafts_insert" on public.daily_work_plan_drafts;
create policy "work_plan_drafts_insert" on public.daily_work_plan_drafts
  for insert to authenticated
  with check (public.has_module_write_permission('work_plans') and created_by = auth.uid());

drop policy if exists "work_plan_drafts_update" on public.daily_work_plan_drafts;
create policy "work_plan_drafts_update" on public.daily_work_plan_drafts
  for update to authenticated
  using (public.has_module_write_permission('work_plans'))
  with check (public.has_module_write_permission('work_plans'));

drop policy if exists "work_plan_drafts_delete" on public.daily_work_plan_drafts;
create policy "work_plan_drafts_delete" on public.daily_work_plan_drafts
  for delete to authenticated
  using (public.has_module_write_permission('work_plans'));

comment on table public.daily_work_plan_drafts is
  'Kaydedilmemiş günlük iş planı taslakları; onaylanan plan daily_work_plans tablosuna yazılır.';

-- Geçmiş tarihli planlar tek tek silinemez; yalnız tamamlanmış ay toplu kaldırılır.
drop policy if exists "dwp_delete_module_writer" on public.daily_work_plans;
create policy "dwp_delete_module_writer"
  on public.daily_work_plans for delete
  to authenticated
  using (
    public.has_module_write_permission('work_plans')
    and plan_date >= timezone('Europe/Istanbul', now())::date
  );

comment on policy "dwp_delete_module_writer" on public.daily_work_plans is
  'Tek tek silme yalnız bugün ve sonrası için; geçmiş planlar delete_work_plans_for_month ile ay bazında kaldırılır.';

create or replace function public.delete_work_plans_for_month(
  p_year integer,
  p_month integer
)
returns integer
language plpgsql
security definer
set search_path = public set row_security = off
as $$
declare
  v_start date;
  v_end date;
  v_today date := timezone('Europe/Istanbul', now())::date;
  v_deleted integer;
begin
  if not public.has_module_write_permission('work_plans') then
    raise exception 'İş planı silme yetkisi gerekli' using errcode = '42501';
  end if;
  if p_year < 2000 or p_year > 2100 or p_month < 1 or p_month > 12 then
    raise exception 'Geçersiz ay veya yıl';
  end if;
  v_start := make_date(p_year, p_month, 1);
  v_end := (v_start + interval '1 month - 1 day')::date;
  if v_end >= v_today then
    raise exception 'Yalnızca tamamlanmış aylar silinebilir. % ayı henüz kapanmadı.',
      to_char(v_start, 'MM.YYYY');
  end if;

  delete from public.daily_work_plans
  where plan_date between v_start and v_end;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.delete_work_plans_for_month(integer, integer) from public;
grant execute on function public.delete_work_plans_for_month(integer, integer) to authenticated;

comment on function public.delete_work_plans_for_month(integer, integer) is
  'Tamamlanmış bir aya ait tüm günlük iş planlarını tek işlemde siler. Geri alınamaz; arayüzde onay diyaloğu zorunludur.';

-- Ay bazlı iş planı arşivi (silme öncesi kaç kayıt etkileneceğini gösterir).
create or replace function public.get_work_plan_months()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(item order by (item->>'year')::int desc, (item->>'month')::int desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'year', extract(year from p.plan_date)::integer,
      'month', extract(month from p.plan_date)::integer,
      'plan_count', count(*)::integer,
      'first_date', min(p.plan_date),
      'last_date', max(p.plan_date),
      'is_closed', (max(p.plan_date) < date_trunc('month', timezone('Europe/Istanbul', now()))::date)
    ) item
    from public.daily_work_plans p
    group by extract(year from p.plan_date), extract(month from p.plan_date)
  ) months;
$$;

revoke all on function public.get_work_plan_months() from public, anon;
grant execute on function public.get_work_plan_months() to authenticated;

-- Ekip türü ve araç plakası önerileri (autocomplete).
create or replace function public.get_work_plan_suggestions()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'team_types', coalesce((
      select jsonb_agg(team_type order by usage_count desc, team_type)
      from (
        select trim(t.team_type) team_type, count(*) usage_count
        from public.daily_work_plan_teams t
        where char_length(trim(coalesce(t.team_type, ''))) > 1
        group by trim(t.team_type)
        order by count(*) desc
        limit 30
      ) types
    ), '[]'::jsonb),
    'vehicle_plates', coalesce((
      select jsonb_agg(plate order by plate)
      from (select distinct v.plate from public.vehicles v where v.plate is not null) plates
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.get_work_plan_suggestions() from public, anon;
grant execute on function public.get_work_plan_suggestions() to authenticated;
