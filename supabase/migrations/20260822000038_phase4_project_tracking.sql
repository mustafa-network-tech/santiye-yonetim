-- =============================================================================
-- Aşama 4 — Proje takip sistemi (HP odaklı pafta + BGFD dolap hiyerarşisi)
-- =============================================================================
-- Bu dosya ileri yönlüdür ve tekrar çalıştırılabilir (idempotent).
-- Canlı veritabanına OTOMATİK UYGULANMAZ; elle çalıştırılmalıdır.
--
-- MEVCUT VERİ KORUMA NOTU:
--   projects.project_type serbest metin olarak KALIR. Hiçbir toplu UPDATE ile
--   mevcut değerler ('BF', 'GF', 'Kurumsal', özel metinler) dönüştürülmez.
--   Yapılandırılmış tür desteği, salt okunur bir eşleme fonksiyonu
--   (public.resolve_project_type_key) üzerinden sağlanır.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1) Proje türü eşleme katmanı (serbest metin -> yapılandırılmış anahtar)
-- -----------------------------------------------------------------------------
create or replace function public.resolve_project_type_key(p_project_type text)
returns text
language sql
immutable
set search_path = pg_catalog, public
as $$
  select case
    when p_project_type is null then 'DIGER'
    when btrim(p_project_type) in (
      'HP_ODAKLI', 'HP Odaklı', 'HP ODAKLI', 'HP Odakli', 'BF', 'GF', 'bf', 'gf'
    ) then 'HP_ODAKLI'
    when btrim(p_project_type) in (
      'KURUMSAL_TTVPN', 'Kurumsal TTVPN', 'KURUMSAL TTVPN', 'Kurumsal',
      'kurumsal', 'TTVPN'
    ) then 'KURUMSAL_TTVPN'
    when btrim(p_project_type) in ('BGFD', 'bgfd', 'Bgfd') then 'BGFD'
    when btrim(p_project_type) in (
      'ERISIM_ZORUNLULUK', 'Erişim Zorunluluk', 'ERİŞİM ZORUNLULUK',
      'Erisim Zorunluluk', 'ERISIM ZORUNLULUK'
    ) then 'ERISIM_ZORUNLULUK'
    else 'DIGER'
  end;
$$;

comment on function public.resolve_project_type_key(text) is
  'Serbest metin project_type değerini yapılandırılmış proje türü anahtarına eşler. Mevcut veriyi değiştirmez.';

revoke all on function public.resolve_project_type_key(text) from public;
grant execute on function public.resolve_project_type_key(text) to authenticated;


-- -----------------------------------------------------------------------------
-- 2) projects tablosuna yeni takip alanları
-- -----------------------------------------------------------------------------
alter table public.projects
  add column if not exists sheet_count integer,
  add column if not exists hp_count integer,
  add column if not exists is_single_sheet boolean not null default false,
  add column if not exists progress_percent integer not null default 0,
  add column if not exists project_date date,
  add column if not exists priority_order integer,
  add column if not exists completed_by_personnel_id uuid
    references public.personnel (id) on delete set null,
  add column if not exists completed_by_name text,
  add column if not exists current_team_leader_personnel_id uuid
    references public.personnel (id) on delete set null,
  add column if not exists current_team_leader_name text;

alter table public.projects drop constraint if exists projects_sheet_count_valid;
alter table public.projects drop constraint if exists projects_hp_count_valid;
alter table public.projects drop constraint if exists projects_progress_percent_valid;
alter table public.projects drop constraint if exists projects_priority_order_valid;

alter table public.projects
  add constraint projects_sheet_count_valid
    check (sheet_count is null or sheet_count > 0),
  add constraint projects_hp_count_valid
    check (hp_count is null or hp_count >= 0),
  add constraint projects_progress_percent_valid
    check (progress_percent between 0 and 100),
  add constraint projects_priority_order_valid
    check (priority_order is null or priority_order > 0);

comment on column public.projects.progress_percent is
  'Alt pafta/dolap tamamlanma oranı — tetikleyiciler tarafından hesaplanır';
comment on column public.projects.priority_order is
  'Kurumsal TTVPN / Erişim Zorunluluk listelerinde manuel öncelik sırası';
comment on column public.projects.completed_by_name is
  'Projeyi kapatan son pafta/dolap işleminin ekip başı';
comment on column public.projects.current_team_leader_name is
  'Devam eden projede en son işlem yapan ekip başı';

create index if not exists idx_projects_priority_order
  on public.projects (priority_order asc, created_at asc)
  where is_archived = false and priority_order is not null;


-- -----------------------------------------------------------------------------
-- 3) HP odaklı pafta hiyerarşisi
-- -----------------------------------------------------------------------------
create table if not exists public.project_sheets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  sheet_no text,
  address text,
  location text,
  coordinates text,
  notes text,
  hp_count integer,
  manual_status text not null default 'not_started',
  tracks_cable boolean not null default false,
  tracks_joint boolean not null default false,
  tracks_obk boolean not null default false,
  tracks_excavation boolean not null default false,
  is_completed boolean not null default false,
  completed_at date,
  completed_by_personnel_id uuid
    references public.personnel (id) on delete set null,
  completed_by_name text,
  current_team_leader_personnel_id uuid
    references public.personnel (id) on delete set null,
  current_team_leader_name text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_sheets_project_name_unique unique (project_id, name),
  constraint project_sheets_name_length check (char_length(btrim(name)) >= 1),
  constraint project_sheets_hp_count_valid
    check (hp_count is null or hp_count >= 0),
  constraint project_sheets_manual_status_valid check (
    manual_status in (
      'not_started', 'excavation_permit_waiting', 'in_progress', 'completed'
    )
  ),
  constraint project_sheets_location_length
    check (location is null or char_length(btrim(location)) <= 300),
  constraint project_sheets_coordinates_length
    check (coordinates is null or char_length(btrim(coordinates)) <= 300)
);

comment on table public.project_sheets is
  'Proje altındaki paftalar — HP odaklı projelerde manuel durum ile yönetilir';

create table if not exists public.project_sheet_cables (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references public.project_sheets (id) on delete cascade,
  fiber_count integer not null check (fiber_count > 0),
  quantity integer not null default 1 check (quantity > 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.project_sheet_cables is
  'Paftada tanımlı kablolar — ilerleme adedi bu tanımı aşamaz';

create table if not exists public.project_sheet_progress (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references public.project_sheets (id) on delete cascade,
  cable_id uuid references public.project_sheet_cables (id) on delete cascade,
  stage text not null,
  quantity integer not null default 1 check (quantity > 0),
  team_leader_personnel_id uuid
    references public.personnel (id) on delete set null,
  team_leader_name text not null,
  progress_date date not null default current_date,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint project_sheet_progress_stage_valid check (
    stage in (
      'cable', 'joint', 'obk', 'excavation_permit_waiting',
      'excavation_waiting', 'excavation_done', 'completed'
    )
  ),
  constraint project_sheet_progress_cable_required
    check (stage <> 'cable' or cable_id is not null)
);

comment on table public.project_sheet_progress is
  'Pafta bazlı aşama ilerlemeleri';

create index if not exists idx_project_sheets_project
  on public.project_sheets (project_id);
create index if not exists idx_project_sheets_status
  on public.project_sheets (project_id, manual_status);
create index if not exists idx_project_sheet_cables_sheet
  on public.project_sheet_cables (sheet_id);
create index if not exists idx_project_sheet_progress_sheet
  on public.project_sheet_progress (sheet_id, progress_date desc);
create index if not exists idx_project_sheet_progress_cable
  on public.project_sheet_progress (cable_id) where cable_id is not null;

drop trigger if exists project_sheets_set_updated_at on public.project_sheets;
create trigger project_sheets_set_updated_at
before update on public.project_sheets
for each row execute function public.set_updated_at();


-- -----------------------------------------------------------------------------
-- 4) BGFD dolap hiyerarşisi
-- -----------------------------------------------------------------------------
create table if not exists public.project_cabinets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  cabinet_type text not null,
  cabinet_no integer not null check (cabinet_no > 0),
  sd_code text not null,
  name text not null,
  location text,
  coordinates text,
  notes text,
  tracks_excavation boolean not null default false,
  is_completed boolean not null default false,
  completed_at date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint project_cabinets_type_valid
    check (cabinet_type in ('T7', 'T9', 'T11', 'T21', 'T23')),
  constraint project_cabinets_sd_code_format check (sd_code ~ '^[0-9]{3}$'),
  constraint project_cabinets_no_unique unique (project_id, cabinet_type, cabinet_no),
  constraint project_cabinets_sd_unique unique (project_id, sd_code)
);

comment on table public.project_cabinets is
  'BGFD projelerindeki dolaplar — üç haneli SD kodu proje içinde tekildir';

create table if not exists public.project_cabinet_progress (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null
    references public.project_cabinets (id) on delete cascade,
  stage text not null,
  cable_info text,
  energy_cable_info text,
  transfer_info text,
  team_leader_personnel_id uuid
    references public.personnel (id) on delete set null,
  team_leader_name text not null,
  progress_date date not null default current_date,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint project_cabinet_progress_stage_valid check (
    stage in (
      'cable', 'excavation_permit_waiting', 'excavation_waiting',
      'excavation_done', 'energy_cable', 'energy', 'cabinet_installation',
      'joint', 'transfer'
    )
  ),
  constraint project_cabinet_progress_stage_unique unique (cabinet_id, stage),
  constraint project_cabinet_progress_energy_cable_required check (
    stage <> 'energy_cable'
    or nullif(btrim(coalesce(energy_cable_info, '')), '') is not null
  ),
  constraint project_cabinet_progress_transfer_required check (
    stage <> 'transfer'
    or nullif(btrim(coalesce(transfer_info, '')), '') is not null
  )
);

comment on table public.project_cabinet_progress is
  'Dolap aşama kayıtları — aşama başına tek kayıt tutulur (upsert)';

create index if not exists idx_project_cabinets_project
  on public.project_cabinets (project_id, cabinet_type, cabinet_no);
create index if not exists idx_project_cabinet_progress_cabinet
  on public.project_cabinet_progress (cabinet_id, progress_date desc);


-- -----------------------------------------------------------------------------
-- 5) RLS — gevşek politika yok: okuma can_view_all(), yazma modül yetkisi
-- -----------------------------------------------------------------------------
alter table public.project_sheets enable row level security;
alter table public.project_sheet_cables enable row level security;
alter table public.project_sheet_progress enable row level security;
alter table public.project_cabinets enable row level security;
alter table public.project_cabinet_progress enable row level security;

grant select, insert, update, delete on
  public.project_sheets,
  public.project_sheet_cables,
  public.project_sheet_progress,
  public.project_cabinets,
  public.project_cabinet_progress
to authenticated;

drop policy if exists "project_sheets_select_role_based" on public.project_sheets;
drop policy if exists "project_sheets_write_module_writer" on public.project_sheets;
create policy "project_sheets_select_role_based"
  on public.project_sheets for select to authenticated
  using (public.can_view_all());
create policy "project_sheets_write_module_writer"
  on public.project_sheets for all to authenticated
  using (public.has_module_write_permission('projects'))
  with check (public.has_module_write_permission('projects'));

drop policy if exists "project_sheet_cables_select_role_based"
  on public.project_sheet_cables;
drop policy if exists "project_sheet_cables_write_module_writer"
  on public.project_sheet_cables;
create policy "project_sheet_cables_select_role_based"
  on public.project_sheet_cables for select to authenticated
  using (public.can_view_all());
create policy "project_sheet_cables_write_module_writer"
  on public.project_sheet_cables for all to authenticated
  using (public.has_module_write_permission('projects'))
  with check (public.has_module_write_permission('projects'));

drop policy if exists "project_sheet_progress_select_role_based"
  on public.project_sheet_progress;
drop policy if exists "project_sheet_progress_write_module_writer"
  on public.project_sheet_progress;
create policy "project_sheet_progress_select_role_based"
  on public.project_sheet_progress for select to authenticated
  using (public.can_view_all());
create policy "project_sheet_progress_write_module_writer"
  on public.project_sheet_progress for all to authenticated
  using (public.has_module_write_permission('projects'))
  with check (public.has_module_write_permission('projects'));

drop policy if exists "project_cabinets_select_role_based" on public.project_cabinets;
drop policy if exists "project_cabinets_write_module_writer" on public.project_cabinets;
create policy "project_cabinets_select_role_based"
  on public.project_cabinets for select to authenticated
  using (public.can_view_all());
create policy "project_cabinets_write_module_writer"
  on public.project_cabinets for all to authenticated
  using (public.has_module_write_permission('projects'))
  with check (public.has_module_write_permission('projects'));

drop policy if exists "project_cabinet_progress_select_role_based"
  on public.project_cabinet_progress;
drop policy if exists "project_cabinet_progress_write_module_writer"
  on public.project_cabinet_progress;
create policy "project_cabinet_progress_select_role_based"
  on public.project_cabinet_progress for select to authenticated
  using (public.can_view_all());
create policy "project_cabinet_progress_write_module_writer"
  on public.project_cabinet_progress for all to authenticated
  using (public.has_module_write_permission('projects'))
  with check (public.has_module_write_permission('projects'));


-- -----------------------------------------------------------------------------
-- 6) Proje durumunu alt kayıtlardan yenileme
-- -----------------------------------------------------------------------------
create or replace function public.refresh_project_from_children(
  p_project_id uuid,
  p_date date default current_date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_received date;
  v_total integer := 0;
  v_done integer := 0;
  v_percent integer := 0;
  v_next public.project_status;
  v_in_progress boolean := false;
  v_permit_waiting boolean := false;
  v_finisher_id uuid;
  v_finisher_name text;
  v_leader_id uuid;
  v_leader_name text;
begin
  select public.resolve_project_type_key(project_type), received_at
    into v_type, v_received
  from public.projects
  where id = p_project_id;

  if v_type is null then
    return;
  end if;

  -- Kurumsal TTVPN ve Erişim Zorunluluk projelerinde durum manuel yönetilir.
  if v_type in ('KURUMSAL_TTVPN', 'ERISIM_ZORUNLULUK') then
    return;
  end if;

  if v_type = 'BGFD' then
    select count(*), count(*) filter (where is_completed)
      into v_total, v_done
    from public.project_cabinets
    where project_id = p_project_id;

    v_in_progress := exists (
      select 1
      from public.project_cabinet_progress cp
      join public.project_cabinets c on c.id = cp.cabinet_id
      where c.project_id = p_project_id
    );
  else
    select count(*), count(*) filter (where is_completed)
      into v_total, v_done
    from public.project_sheets
    where project_id = p_project_id;

    if v_type = 'HP_ODAKLI' then
      v_in_progress := exists (
        select 1 from public.project_sheets
        where project_id = p_project_id and manual_status = 'in_progress'
      );
      v_permit_waiting := exists (
        select 1 from public.project_sheets
        where project_id = p_project_id
          and manual_status = 'excavation_permit_waiting'
      );
    else
      v_in_progress := exists (
        select 1
        from public.project_sheet_progress sp
        join public.project_sheets s on s.id = sp.sheet_id
        where s.project_id = p_project_id
      );
    end if;
  end if;

  -- Alt kayıt yoksa proje kendi aşama alanlarından yönetilmeye devam eder.
  if v_total = 0 then
    return;
  end if;

  v_percent := round(v_done * 100.0 / v_total)::integer;

  if v_done = v_total then
    v_next := 'completed';
  elsif v_received is not null and v_received <= current_date - 30 then
    v_next := 'delayed';
  elsif v_in_progress then
    v_next := 'in_progress';
  elsif v_permit_waiting then
    v_next := 'excavation_permit_waiting';
  else
    v_next := 'waiting';
  end if;

  if v_next = 'completed' then
    if v_type = 'BGFD' then
      select cp.team_leader_personnel_id, cp.team_leader_name
        into v_finisher_id, v_finisher_name
      from public.project_cabinet_progress cp
      join public.project_cabinets c on c.id = cp.cabinet_id
      where c.project_id = p_project_id and cp.stage = 'transfer'
      order by cp.progress_date desc, cp.created_at desc
      limit 1;
    else
      select completed_by_personnel_id, completed_by_name
        into v_finisher_id, v_finisher_name
      from public.project_sheets
      where project_id = p_project_id and is_completed
      order by completed_at desc nulls last, updated_at desc
      limit 1;
    end if;
  else
    if v_type = 'BGFD' then
      select cp.team_leader_personnel_id, cp.team_leader_name
        into v_leader_id, v_leader_name
      from public.project_cabinet_progress cp
      join public.project_cabinets c on c.id = cp.cabinet_id
      where c.project_id = p_project_id
      order by cp.progress_date desc, cp.created_at desc
      limit 1;
    elsif v_type = 'HP_ODAKLI' then
      select current_team_leader_personnel_id, current_team_leader_name
        into v_leader_id, v_leader_name
      from public.project_sheets
      where project_id = p_project_id and manual_status = 'in_progress'
      order by updated_at desc
      limit 1;
    else
      select sp.team_leader_personnel_id, sp.team_leader_name
        into v_leader_id, v_leader_name
      from public.project_sheet_progress sp
      join public.project_sheets s on s.id = sp.sheet_id
      where s.project_id = p_project_id
      order by sp.progress_date desc, sp.created_at desc
      limit 1;
    end if;
  end if;

  update public.projects set
    status = v_next,
    progress_percent = v_percent,
    completed_at = case
      when v_next = 'completed' then coalesce(completed_at, p_date) else null end,
    is_archived = (v_next = 'completed'),
    archived_at = case
      when v_next = 'completed' then coalesce(archived_at, now()) else null end,
    in_progress_at = case
      when v_next = 'in_progress' then coalesce(in_progress_at, p_date)
      else in_progress_at end,
    delayed_at = case
      when v_next = 'delayed' then coalesce(delayed_at, p_date)
      else delayed_at end,
    excavation_permit_waiting_at = case
      when v_next = 'excavation_permit_waiting'
        then coalesce(excavation_permit_waiting_at, p_date)
      else excavation_permit_waiting_at end,
    completed_by_personnel_id = case
      when v_next = 'completed' then v_finisher_id else null end,
    completed_by_name = case
      when v_next = 'completed' then v_finisher_name else null end,
    current_team_leader_personnel_id = case
      when v_next = 'completed' then null else v_leader_id end,
    current_team_leader_name = case
      when v_next = 'completed' then null else v_leader_name end
  where id = p_project_id
    and (
      status is distinct from v_next
      or progress_percent is distinct from v_percent
      or is_archived is distinct from (v_next = 'completed')
      or current_team_leader_personnel_id is distinct from (
        case when v_next = 'completed' then null else v_leader_id end)
      or current_team_leader_name is distinct from (
        case when v_next = 'completed' then null else v_leader_name end)
      or completed_by_name is distinct from (
        case when v_next = 'completed' then v_finisher_name else null end)
    );
end;
$$;

comment on function public.refresh_project_from_children(uuid, date) is
  'Proje durumunu, ilerleme oranını ve ekip başı bilgilerini alt pafta/dolap kayıtlarından yeniler.';


-- -----------------------------------------------------------------------------
-- 7) Pafta tamamlanma otomasyonu
-- -----------------------------------------------------------------------------

-- HP odaklı projelerde pafta tamamlanması manuel duruma bağlıdır.
create or replace function public.sync_hp_sheet_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
begin
  select public.resolve_project_type_key(p.project_type) into v_type
  from public.projects p
  where p.id = new.project_id;

  if coalesce(v_type, '') <> 'HP_ODAKLI' then
    return new;
  end if;

  new.is_completed := (new.manual_status = 'completed');
  new.completed_at := case
    when new.is_completed then coalesce(new.completed_at, current_date)
    else null
  end;

  if not new.is_completed then
    new.completed_by_personnel_id := null;
    new.completed_by_name := null;
  end if;

  if new.manual_status <> 'in_progress' then
    new.current_team_leader_personnel_id := null;
    new.current_team_leader_name := null;
  end if;

  return new;
end;
$$;

drop trigger if exists project_sheets_sync_hp_completion on public.project_sheets;
create trigger project_sheets_sync_hp_completion
before insert or update on public.project_sheets
for each row execute function public.sync_hp_sheet_completion();


create or replace function public.recalculate_project_sheet_completion(
  p_sheet_id uuid,
  p_date date default current_date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sheet public.project_sheets;
  v_type text;
  v_done boolean;
  v_leader_id uuid;
  v_leader_name text;
  v_tracks_any boolean;
begin
  select * into v_sheet from public.project_sheets where id = p_sheet_id;
  if not found then
    return;
  end if;

  select public.resolve_project_type_key(p.project_type) into v_type
  from public.projects p
  where p.id = v_sheet.project_id;

  if v_type = 'HP_ODAKLI' then
    v_done := (v_sheet.manual_status = 'completed');
    update public.project_sheets set
      is_completed = v_done,
      completed_at = case
        when v_done then coalesce(completed_at, p_date) else null end
    where id = p_sheet_id and is_completed is distinct from v_done;
  else
    v_tracks_any := v_sheet.tracks_cable or v_sheet.tracks_joint
      or v_sheet.tracks_obk or v_sheet.tracks_excavation;

    if not v_tracks_any then
      v_done := exists (
        select 1 from public.project_sheet_progress
        where sheet_id = p_sheet_id and stage = 'completed'
      );
    else
      v_done :=
        (not v_sheet.tracks_cable or (
          exists (
            select 1 from public.project_sheet_cables c
            where c.sheet_id = p_sheet_id
          )
          and not exists (
            select 1 from public.project_sheet_cables c
            where c.sheet_id = p_sheet_id
              and coalesce((
                select sum(sp.quantity) from public.project_sheet_progress sp
                where sp.cable_id = c.id and sp.stage = 'cable'
              ), 0) < c.quantity
          )
        ))
        and (not v_sheet.tracks_joint or exists (
          select 1 from public.project_sheet_progress
          where sheet_id = p_sheet_id and stage = 'joint'
        ))
        and (not v_sheet.tracks_obk or exists (
          select 1 from public.project_sheet_progress
          where sheet_id = p_sheet_id and stage = 'obk'
        ))
        and (not v_sheet.tracks_excavation or (
          exists (
            select 1 from public.project_sheet_progress
            where sheet_id = p_sheet_id and stage = 'excavation_permit_waiting'
          )
          and exists (
            select 1 from public.project_sheet_progress
            where sheet_id = p_sheet_id and stage = 'excavation_waiting'
          )
          and exists (
            select 1 from public.project_sheet_progress
            where sheet_id = p_sheet_id and stage = 'excavation_done'
          )
        ));
    end if;

    select sp.team_leader_personnel_id, sp.team_leader_name
      into v_leader_id, v_leader_name
    from public.project_sheet_progress sp
    where sp.sheet_id = p_sheet_id
    order by sp.progress_date desc, sp.created_at desc
    limit 1;

    update public.project_sheets set
      is_completed = v_done,
      completed_at = case
        when v_done then coalesce(completed_at, p_date) else null end,
      completed_by_personnel_id = case when v_done then v_leader_id else null end,
      completed_by_name = case when v_done then v_leader_name else null end,
      current_team_leader_personnel_id = case
        when v_done then null else v_leader_id end,
      current_team_leader_name = case
        when v_done then null else v_leader_name end
    where id = p_sheet_id
      and (
        is_completed is distinct from v_done
        or completed_by_personnel_id is distinct from (
          case when v_done then v_leader_id else null end)
        or current_team_leader_personnel_id is distinct from (
          case when v_done then null else v_leader_id end)
        or current_team_leader_name is distinct from (
          case when v_done then null else v_leader_name end)
      );
  end if;

  perform public.refresh_project_from_children(v_sheet.project_id, p_date);
end;
$$;


create or replace function public.project_sheets_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_project_from_children(old.project_id, current_date);
    return old;
  end if;
  perform public.recalculate_project_sheet_completion(new.id, current_date);
  return new;
end;
$$;

drop trigger if exists project_sheets_after_change on public.project_sheets;
create trigger project_sheets_after_change
after insert or update or delete on public.project_sheets
for each row execute function public.project_sheets_after_change();


-- Kablo ilerleme adedi, paftada tanımlı kablo adedini aşamaz.
create or replace function public.validate_sheet_progress_quantity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_available integer;
  v_used integer;
begin
  if new.stage <> 'cable' then
    return new;
  end if;

  select quantity into v_available
  from public.project_sheet_cables
  where id = new.cable_id and sheet_id = new.sheet_id;

  if v_available is null then
    raise exception 'Seçilen kablo bu paftaya ait değil' using errcode = '23514';
  end if;

  select coalesce(sum(quantity), 0) into v_used
  from public.project_sheet_progress
  where cable_id = new.cable_id
    and stage = 'cable'
    and id is distinct from new.id;

  if v_used + new.quantity > v_available then
    raise exception 'Kablo ilerleme adedi tanımlı adedi aşamaz (tanımlı: %, girilen toplam: %)',
      v_available, v_used + new.quantity using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_sheet_progress_quantity
  on public.project_sheet_progress;
create trigger validate_sheet_progress_quantity
before insert or update on public.project_sheet_progress
for each row execute function public.validate_sheet_progress_quantity();


create or replace function public.project_sheet_progress_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalculate_project_sheet_completion(
      old.sheet_id, old.progress_date);
    return old;
  end if;
  perform public.recalculate_project_sheet_completion(
    new.sheet_id, new.progress_date);
  return new;
end;
$$;

drop trigger if exists project_sheet_progress_after_change
  on public.project_sheet_progress;
create trigger project_sheet_progress_after_change
after insert or update or delete on public.project_sheet_progress
for each row execute function public.project_sheet_progress_after_change();


create or replace function public.project_sheet_cables_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalculate_project_sheet_completion(
      old.sheet_id, current_date);
    return old;
  end if;
  perform public.recalculate_project_sheet_completion(new.sheet_id, current_date);
  return new;
end;
$$;

drop trigger if exists project_sheet_cables_after_change
  on public.project_sheet_cables;
create trigger project_sheet_cables_after_change
after insert or update or delete on public.project_sheet_cables
for each row execute function public.project_sheet_cables_after_change();


-- -----------------------------------------------------------------------------
-- 8) BGFD dolap otomasyonu
-- -----------------------------------------------------------------------------

-- Aşama sırası: kablo -> kazı izni -> kazı -> enerji kablosu -> enerji
--               -> dolap kurulumu -> ek -> devir
-- Devir kaydı için önceki bütün aşamalar girilmiş olmalıdır.
create or replace function public.validate_bgfd_transfer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tracks_excavation boolean;
  v_missing text;
begin
  if new.stage <> 'transfer' then
    return new;
  end if;

  select tracks_excavation into v_tracks_excavation
  from public.project_cabinets
  where id = new.cabinet_id;

  select required.stage into v_missing
  from unnest(
    case when v_tracks_excavation then array[
      'cable', 'excavation_permit_waiting', 'excavation_waiting',
      'excavation_done', 'energy_cable', 'energy', 'cabinet_installation', 'joint'
    ] else array[
      'cable', 'energy_cable', 'energy', 'cabinet_installation', 'joint'
    ] end
  ) with ordinality as required(stage, stage_order)
  where not exists (
    select 1 from public.project_cabinet_progress p
    where p.cabinet_id = new.cabinet_id and p.stage = required.stage
  )
  order by required.stage_order
  limit 1;

  if v_missing is not null then
    raise exception 'Devir öncesinde eksik aşama: %', v_missing
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_bgfd_transfer on public.project_cabinet_progress;
create trigger validate_bgfd_transfer
before insert or update on public.project_cabinet_progress
for each row execute function public.validate_bgfd_transfer();


create or replace function public.recalculate_project_cabinet_completion(
  p_cabinet_id uuid,
  p_date date default current_date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cabinet public.project_cabinets;
  v_done boolean;
begin
  select * into v_cabinet from public.project_cabinets where id = p_cabinet_id;
  if not found then
    return;
  end if;

  select not exists (
    select 1
    from unnest(
      case when v_cabinet.tracks_excavation then array[
        'cable', 'excavation_permit_waiting', 'excavation_waiting',
        'excavation_done', 'energy_cable', 'energy', 'cabinet_installation',
        'joint', 'transfer'
      ] else array[
        'cable', 'energy_cable', 'energy', 'cabinet_installation',
        'joint', 'transfer'
      ] end
    ) as required(stage)
    where not exists (
      select 1 from public.project_cabinet_progress p
      where p.cabinet_id = p_cabinet_id and p.stage = required.stage
    )
  ) into v_done;

  update public.project_cabinets set
    is_completed = v_done,
    completed_at = case
      when v_done then coalesce(completed_at, p_date) else null end
  where id = p_cabinet_id and is_completed is distinct from v_done;

  perform public.refresh_project_from_children(v_cabinet.project_id, p_date);
end;
$$;


create or replace function public.project_cabinets_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_project_from_children(old.project_id, current_date);
    return old;
  end if;
  perform public.recalculate_project_cabinet_completion(new.id, current_date);
  return new;
end;
$$;

drop trigger if exists project_cabinets_after_change on public.project_cabinets;
create trigger project_cabinets_after_change
after insert or update or delete on public.project_cabinets
for each row execute function public.project_cabinets_after_change();


create or replace function public.project_cabinet_progress_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalculate_project_cabinet_completion(
      old.cabinet_id, old.progress_date);
    return old;
  end if;
  perform public.recalculate_project_cabinet_completion(
    new.cabinet_id, new.progress_date);
  return new;
end;
$$;

drop trigger if exists project_cabinet_progress_after_change
  on public.project_cabinet_progress;
create trigger project_cabinet_progress_after_change
after insert or update or delete on public.project_cabinet_progress
for each row execute function public.project_cabinet_progress_after_change();


-- -----------------------------------------------------------------------------
-- 9) Proje kapanış kuralları
-- -----------------------------------------------------------------------------
create or replace function public.require_all_project_children_completed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status <> 'completed' then
    return new;
  end if;

  if exists (
    select 1 from public.project_sheets s
    where s.project_id = new.id and not s.is_completed
  ) then
    raise exception 'Projenin bütün paftaları tamamlanmadan proje bitirilemez.'
      using errcode = '23514';
  end if;

  if exists (
    select 1 from public.project_cabinets c
    where c.project_id = new.id and not c.is_completed
  ) then
    raise exception 'Projenin bütün dolapları tamamlanmadan proje bitirilemez.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists projects_require_all_children_completed on public.projects;
create trigger projects_require_all_children_completed
before insert or update of status on public.projects
for each row execute function public.require_all_project_children_completed();


create or replace function public.set_project_completion_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed' then
    new.current_team_leader_personnel_id := null;
    new.current_team_leader_name := null;

    if new.completed_by_name is null
      and public.resolve_project_type_key(new.project_type) = 'BGFD' then
      select cp.team_leader_personnel_id, cp.team_leader_name
        into new.completed_by_personnel_id, new.completed_by_name
      from public.project_cabinet_progress cp
      join public.project_cabinets c on c.id = cp.cabinet_id
      where c.project_id = new.id and cp.stage = 'transfer'
      order by cp.progress_date desc, cp.created_at desc
      limit 1;
    end if;
  else
    new.completed_by_personnel_id := null;
    new.completed_by_name := null;
  end if;

  return new;
end;
$$;

drop trigger if exists projects_set_completion_owner on public.projects;
create trigger projects_set_completion_owner
before insert or update of status on public.projects
for each row execute function public.set_project_completion_owner();


-- -----------------------------------------------------------------------------
-- 10) Otomatik durum hesabı — alt kayıt farkındalığı + tür muafiyeti
-- -----------------------------------------------------------------------------
create or replace function public.projects_derive_automatic_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_all_required_steps_done boolean;
  v_has_started_step boolean;
  v_sheets integer;
  v_sheets_done integer;
  v_cabinets integer;
  v_cabinets_done integer;
begin
  new.received_at := coalesce(new.received_at, current_date);

  select count(*), count(*) filter (where is_completed)
    into v_sheets, v_sheets_done
  from public.project_sheets where project_id = new.id;

  select count(*), count(*) filter (where is_completed)
    into v_cabinets, v_cabinets_done
  from public.project_cabinets where project_id = new.id;

  if v_cabinets > 0 then
    v_all_required_steps_done := v_cabinets_done = v_cabinets;
  elsif v_sheets > 0 then
    v_all_required_steps_done := v_sheets_done = v_sheets;
  else
    v_all_required_steps_done :=
      new.joint_done is true
      and new.cable_pulled is true
      and (new.tracks_obk is false or new.obk_pulled is true)
      and (new.tracks_excavation is false or new.excavation_done is true);
  end if;

  v_has_started_step :=
    new.obk_pulled is true
    or new.joint_done is true
    or new.cable_pulled is true
    or v_sheets_done > 0
    or v_cabinets_done > 0
    or exists (
      select 1
      from public.project_sheet_progress sp
      join public.project_sheets s on s.id = sp.sheet_id
      where s.project_id = new.id
    )
    or exists (
      select 1
      from public.project_cabinet_progress cp
      join public.project_cabinets c on c.id = cp.cabinet_id
      where c.project_id = new.id
    );

  if v_cabinets + v_sheets > 0 then
    new.progress_percent := round(
      (v_cabinets_done + v_sheets_done) * 100.0 / (v_cabinets + v_sheets)
    )::integer;
  end if;

  if v_all_required_steps_done then
    new.status := 'completed';
    new.completed_at := coalesce(new.completed_at, current_date);
    new.is_archived := true;
    new.archived_at := coalesce(new.archived_at, now());
  elsif new.received_at <= current_date - 30 then
    new.status := 'delayed';
    new.delayed_at := coalesce(new.delayed_at, current_date);
  elsif v_has_started_step then
    new.status := 'in_progress';
    new.in_progress_at := coalesce(new.in_progress_at, current_date);
  else
    new.status := 'waiting';
    new.waiting_at := coalesce(new.waiting_at, new.received_at, current_date);
  end if;

  if new.status <> 'completed' and new.is_archived = false then
    new.completed_at := null;
    new.archived_at := null;
  end if;

  return new;
end;
$$;

comment on function public.projects_derive_automatic_status() is
  'Durum sırası: tamamlandı, 30 gün gecikmiş, işlem başladı, başlamadı. Alt pafta/dolap kayıtları varsa onlar esas alınır.';

-- Kurumsal TTVPN ve Erişim Zorunluluk projeleri otomatik durumdan muaftır.
drop trigger if exists projects_derive_automatic_status on public.projects;
create trigger projects_derive_automatic_status
before insert or update of
  received_at,
  tracks_obk,
  obk_pulled,
  joint_done,
  cable_pulled,
  tracks_excavation,
  excavation_done
on public.projects
for each row
when (
  public.resolve_project_type_key(new.project_type)
    not in ('KURUMSAL_TTVPN', 'ERISIM_ZORUNLULUK')
)
execute function public.projects_derive_automatic_status();


-- -----------------------------------------------------------------------------
-- 11) Gecikme yenileme — manuel durumlu türleri atlar
-- -----------------------------------------------------------------------------
create or replace function public.refresh_overdue_project_statuses()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_updated integer;
begin
  update public.projects
  set received_at = received_at
  where is_archived = false
    and status <> 'completed'
    and status <> 'delayed'
    and received_at <= current_date - 30
    and public.resolve_project_type_key(project_type)
      not in ('KURUMSAL_TTVPN', 'ERISIM_ZORUNLULUK');

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

comment on function public.refresh_overdue_project_statuses() is
  '30 günü geçen, otomatik durumlu ve tamamlanmamış aktif projeleri gecikmiş olarak yeniler.';

grant execute on function public.refresh_overdue_project_statuses() to authenticated;


-- -----------------------------------------------------------------------------
-- 12) Atomik HP odaklı proje oluşturma
-- -----------------------------------------------------------------------------
-- Paylaşılan veritabanında bu ad altında "setof public.projects" dönen eski bir
-- sürüm bulunabilir. create or replace dönüş tipini değiştiremediği için
-- (42P13) önce imza güvenle kaldırılır, hemen ardından yeniden oluşturulur.
drop function if exists public.create_hp_project_with_sheets(jsonb, jsonb);

create or replace function public.create_hp_project_with_sheets(
  p_project jsonb,
  p_sheets jsonb
)
returns public.projects
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_project public.projects;
  v_project_id uuid;
  v_sheet_count integer;
  v_unique_count integer;
begin
  v_sheet_count := jsonb_array_length(coalesce(p_sheets, '[]'::jsonb));

  if v_sheet_count < 1 then
    raise exception 'En az bir pafta girilmelidir.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_sheets) as x(sheet_no text)
    where btrim(coalesce(x.sheet_no, '')) = ''
  ) then
    raise exception 'Her pafta için pafta numarası girilmelidir.'
      using errcode = 'P0001';
  end if;

  select count(distinct lower(btrim(x.sheet_no))) into v_unique_count
  from jsonb_to_recordset(p_sheets) as x(sheet_no text);

  if v_unique_count <> v_sheet_count then
    raise exception 'Aynı pafta numarası bir projede birden fazla kullanılamaz.'
      using errcode = 'P0001';
  end if;

  insert into public.projects (
    project_code, name, project_type, location, description, received_at,
    tracks_obk, tracks_joint, tracks_cable, tracks_excavation,
    sheet_count, hp_count, is_single_sheet, created_by, updated_by
  ) values (
    btrim(p_project->>'project_code'),
    btrim(p_project->>'name'),
    'HP_ODAKLI',
    coalesce(nullif(btrim(coalesce(p_project->>'location', '')), ''),
      'Adres belirtilmedi'),
    nullif(btrim(coalesce(p_project->>'description', '')), ''),
    coalesce(nullif(p_project->>'received_at', '')::date, current_date),
    false, false, false,
    coalesce(nullif(p_project->>'tracks_excavation', '')::boolean, false),
    v_sheet_count,
    nullif(p_project->>'hp_count', '')::integer,
    false,
    auth.uid(),
    auth.uid()
  )
  returning id into v_project_id;

  insert into public.project_sheets (
    project_id, name, sheet_no, address, location, coordinates,
    hp_count, notes, manual_status, tracks_excavation, created_by
  )
  select
    v_project_id,
    btrim(x.sheet_no),
    btrim(x.sheet_no),
    nullif(btrim(coalesce(x.address, '')), ''),
    nullif(btrim(coalesce(x.location, '')), ''),
    nullif(btrim(coalesce(x.coordinates, '')), ''),
    coalesce(x.hp_count, 0),
    nullif(btrim(coalesce(x.notes, '')), ''),
    'not_started',
    coalesce(x.tracks_excavation, false),
    auth.uid()
  from jsonb_to_recordset(p_sheets) as x(
    sheet_no text, address text, location text, coordinates text,
    hp_count integer, notes text, tracks_excavation boolean
  );

  select p.* into v_project from public.projects p where p.id = v_project_id;
  return v_project;
end;
$$;

comment on function public.create_hp_project_with_sheets(jsonb, jsonb) is
  'HP odaklı projeyi ve paftalarını tek işlemde oluşturur; RLS çağıran kullanıcı üzerinden uygulanır.';

revoke all on function public.create_hp_project_with_sheets(jsonb, jsonb) from public;
grant execute on function public.create_hp_project_with_sheets(jsonb, jsonb)
  to authenticated;
