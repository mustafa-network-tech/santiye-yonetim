-- =============================================================================
-- Aşama 6 — Migration eşitleme ve doğrulama
-- =============================================================================
-- Bu dosya ileri yönlüdür ve tekrar çalıştırılabilir (idempotent).
-- Canlı veritabanına OTOMATİK UYGULANMAZ; elle çalıştırılmalıdır.
--
-- AMAÇ:
--   1. Paylaşılan canlı veritabanında (diğer panel tarafından oluşturulmuş)
--      eksik kalan kolonları tamamlamak. Aşama 3-5 dosyalarındaki
--      "create table if not exists" ifadeleri, tablo zaten var olduğunda
--      yeni kolonları eklemez; bu bölüm o boşluğu kapatır.
--   2. İki panelin aynı adla farklı imzada tanımladığı fonksiyonlardaki
--      çakışmaları gidermek.
--   3. Kaynak panelin 053/054/059/060/062 numaralı migrationlarında bulunan
--      kategori analizi ve liste sıralaması işlevlerini hedefe taşımak.
--   4. Kaynak panelin 050 numaralı migrationundaki muhasebe modül okuma
--      yetkisini hedefe taşımak.
--
-- MEVCUT VERİ KORUMA NOTU:
--   * Hiçbir tablo drop edilmez, hiçbir kayıt silinmez, toplu UPDATE yapılmaz.
--   * Yalnız kolon/indeks/politika/fonksiyon eklenir veya yenilenir.
--   * Uygulama öncesi veritabanı yedeği alınması önerilir.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Bölüm 1 — Paylaşılan şema uzlaştırması: eksik kolonlar
-- -----------------------------------------------------------------------------
-- Sıfırdan kurulumda bu kolonlar 038/039 tarafından tablo oluşturulurken
-- zaten yaratılır ve buradaki ifadeler no-op olur.

-- Dolap notu (038'de tablo tanımında var; mevcut tabloda eksik olabilir).
alter table public.project_cabinets
  add column if not exists notes text;

-- Pafta kablosunu kimin eklediği (arayüz created_by gönderiyor).
alter table public.project_sheet_cables
  add column if not exists created_by uuid
  references auth.users (id) on delete set null;

-- Aylık puantaj notunu kimin güncellediği (arayüz updated_by gönderiyor).
alter table public.attendance_month_notes
  add column if not exists updated_by uuid
  references auth.users (id) on delete set null;

-- Pafta ve dolap tablolarında 038'in beklediği diğer alanlar.
alter table public.project_sheets
  add column if not exists sheet_no text,
  add column if not exists address text,
  add column if not exists notes text,
  add column if not exists location text,
  add column if not exists coordinates text,
  add column if not exists manual_status text not null default 'not_started',
  add column if not exists is_completed boolean not null default false,
  add column if not exists completed_at date,
  add column if not exists tracks_excavation boolean not null default false,
  add column if not exists completed_by_personnel_id uuid
    references public.personnel (id) on delete set null,
  add column if not exists completed_by_name text,
  add column if not exists current_team_leader_personnel_id uuid
    references public.personnel (id) on delete set null,
  add column if not exists current_team_leader_name text;

alter table public.project_cabinets
  add column if not exists sd_code text,
  add column if not exists is_completed boolean not null default false,
  add column if not exists completed_at date;

-- Dolap aşama kaydı arayüzde upsert edilir (onConflict: cabinet_id,stage).
-- Mevcut veritabanında bu tekillik kısıtı olmayabilir. Yinelenen kayıt varsa
-- silme yapılmaz; kısıt atlanır ve uyarı verilir.
do $$
declare
  v_duplicates integer;
begin
  if to_regclass('public.project_cabinet_progress') is null then
    return;
  end if;

  select count(*)::integer into v_duplicates
  from (
    select cabinet_id, stage
    from public.project_cabinet_progress
    group by cabinet_id, stage
    having count(*) > 1
  ) duplicated;

  if v_duplicates > 0 then
    raise notice
      'project_cabinet_progress icinde % adet yinelenen (cabinet_id, stage) grubu var. Tekillik kisiti eklenmedi; KURULUM.md icindeki temizleme adimini uygulayin.',
      v_duplicates;
    return;
  end if;

  create unique index if not exists project_cabinet_progress_stage_unique
    on public.project_cabinet_progress (cabinet_id, stage);
end $$;


-- -----------------------------------------------------------------------------
-- Bölüm 2 — Fonksiyon imza çakışmalarının giderilmesi
-- -----------------------------------------------------------------------------
-- Aşama 5, record_vehicle_fuel_purchase fonksiyonunu p_total_amount parametresi
-- ile altı argümanlı olarak tanımlar. Paylaşılan veritabanında beş argümanlı
-- eski sürüm de bulunuyorsa, beş adlandırılmış argümanla yapılan çağrılar iki
-- imzaya da uyar ve PostgREST "birden fazla fonksiyon bulundu" hatası verir.
-- Yeni sürüm p_total_amount için varsayılan değer taşıdığı için eski imzayı
-- tamamen karşılar; eski imza güvenle kaldırılır.
drop function if exists public.record_vehicle_fuel_purchase(
  uuid, date, bigint, numeric, text
);


-- -----------------------------------------------------------------------------
-- Bölüm 3 — Kategori analizi (kaynak 053/054 karşılığı)
-- -----------------------------------------------------------------------------
-- Kategoriler proje türü anahtarından türetilir; serbest metin project_type
-- değerleri değiştirilmez. HP odaklı kategoride birim pafta, diğerlerinde
-- projedir. BGFD kategorisinde dolap tipleri alt kategori olarak döner.
create or replace function public.get_dashboard_overview()
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_result jsonb;
begin
  perform public.refresh_overdue_project_statuses();

  with typed_projects as (
    select
      p.*,
      public.resolve_project_type_key(p.project_type) as type_key
    from public.projects p
  ),
  hp_units as (
    select
      'HP_ODAKLI'::text as category,
      s.id as unit_id,
      case s.manual_status
        when 'completed' then 'completed'
        when 'excavation_permit_waiting' then 'excavation_waiting'
        when 'in_progress' then 'in_progress'
        else 'not_started'
      end as stage
    from public.project_sheets s
    join typed_projects p on p.id = s.project_id
    where p.type_key = 'HP_ODAKLI'
  ),
  project_units as (
    select
      p.type_key as category,
      p.id as unit_id,
      case p.status
        when 'completed' then 'completed'
        when 'excavation_permit_waiting' then 'excavation_waiting'
        when 'waiting' then 'not_started'
        else 'in_progress'
      end as stage
    from typed_projects p
    where p.type_key in ('KURUMSAL_TTVPN', 'ERISIM_ZORUNLULUK', 'BGFD')
  ),
  units as (
    select * from hp_units
    union all
    select * from project_units
  ),
  requested(category, label, unit_label, sort_order) as (
    values
      ('KURUMSAL_TTVPN'::text, 'Kurumsal TTVPN'::text, 'Proje'::text, 1),
      ('HP_ODAKLI', 'HP Odaklı', 'Pafta', 2),
      ('ERISIM_ZORUNLULUK', 'Erişim Zorunluluk', 'Proje', 3),
      ('BGFD', 'BGFD', 'Proje', 4)
  ),
  category_analysis as (
    select
      r.category,
      r.label,
      r.unit_label,
      r.sort_order,
      count(u.unit_id)::int as total,
      (count(u.unit_id) filter (where u.stage = 'not_started'))::int
        as not_started,
      (count(u.unit_id) filter (where u.stage = 'in_progress'))::int
        as in_progress,
      (count(u.unit_id) filter (where u.stage = 'excavation_waiting'))::int
        as excavation_waiting,
      (count(u.unit_id) filter (where u.stage = 'completed'))::int as completed
    from requested r
    left join units u on u.category = r.category
    group by r.category, r.label, r.unit_label, r.sort_order
  ),
  bgfd_subcategories as (
    select c.cabinet_type::text as label, count(*)::int as cabinet_count
    from public.project_cabinets c
    join typed_projects p on p.id = c.project_id
    where p.type_key = 'BGFD'
    group by c.cabinet_type
  )
  select jsonb_build_object(
    'stats', jsonb_build_object(
      'total', (select count(*)::int from typed_projects where not is_archived),
      'waiting', (select count(*)::int from typed_projects
        where not is_archived and status = 'waiting'),
      'in_progress', (select count(*)::int from typed_projects
        where not is_archived and status = 'in_progress'),
      'excavation_permit_waiting', (select count(*)::int from typed_projects
        where not is_archived and status = 'excavation_permit_waiting'),
      'delayed', (select count(*)::int from typed_projects
        where not is_archived and status = 'delayed'),
      'completed', (select count(*)::int from typed_projects
        where status = 'completed'),
      'archived', (select count(*)::int from typed_projects where is_archived)
    ),
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'category', category,
        'label', label,
        'unit_label', unit_label,
        'total', total,
        'not_started', not_started,
        'in_progress', in_progress,
        'excavation_waiting', excavation_waiting,
        'completed', completed,
        'obk_waiting', 0,
        'cable_waiting', 0,
        'delayed', 0,
        'subcategories', case
          when category = 'BGFD' then (
            select coalesce(jsonb_agg(
              jsonb_build_object('label', b.label, 'count', b.cabinet_count)
              order by case b.label
                when 'T7' then 1 when 'T9' then 2 when 'T11' then 3
                when 'T21' then 4 when 'T23' then 5 else 99 end
            ), '[]'::jsonb)
            from bgfd_subcategories b
          )
          else '[]'::jsonb
        end
      ) order by sort_order), '[]'::jsonb)
      from category_analysis
    ),
    'critical', jsonb_build_object(
      'delayed', (select count(*)::int from typed_projects
        where not is_archived and status = 'delayed'),
      'excavation_waiting', (select count(*)::int from typed_projects
        where not is_archived and status = 'excavation_permit_waiting'),
      'obk_waiting', 0,
      'cable_waiting', 0
    ),
    'recently_updated', (
      select coalesce(jsonb_agg(to_jsonb(recent)), '[]'::jsonb)
      from (
        select * from public.projects
        where is_archived = false
        order by updated_at desc
        limit 8
      ) recent
    ),
    'recently_created', (
      select coalesce(jsonb_agg(to_jsonb(recent)), '[]'::jsonb)
      from (
        select * from public.projects
        where is_archived = false
        order by created_at desc
        limit 8
      ) recent
    )
  ) into v_result;

  return v_result;
end;
$$;

comment on function public.get_dashboard_overview() is
  'Kategori analizi: HP odaklı pafta bazlı, Kurumsal TTVPN / Erişim Zorunluluk / BGFD proje bazlı. Proje türü anahtarından türetilir.';

grant execute on function public.get_dashboard_overview() to authenticated;


-- -----------------------------------------------------------------------------
-- Bölüm 4 — Liste sıralama kolonları ve indeksleri (kaynak 059/060/062)
-- -----------------------------------------------------------------------------
-- Üretilmiş kolonlarda ifade değişmez (immutable) olmak zorundadır; bu yüzden
-- tür eşlemesi fonksiyon çağrısı yerine yerinde CASE ile yazılır ve hem eski
-- serbest metin değerlerini hem yeni anahtarları kapsar.

alter table public.projects
  add column if not exists status_sort_order integer generated always as (
    case status
      when 'in_progress' then 1
      when 'excavation_permit_waiting' then 2
      when 'waiting' then 3
      when 'completed' then 4
      else 3
    end
  ) stored;

alter table public.projects
  add column if not exists project_type_sort_order integer generated always as (
    case
      when btrim(coalesce(project_type, '')) in (
        'KURUMSAL_TTVPN', 'Kurumsal TTVPN', 'KURUMSAL TTVPN',
        'Kurumsal', 'kurumsal', 'TTVPN'
      ) then 1
      when btrim(coalesce(project_type, '')) in (
        'HP_ODAKLI', 'HP Odaklı', 'HP ODAKLI', 'HP Odakli', 'BF', 'GF', 'bf', 'gf'
      ) then 2
      when btrim(coalesce(project_type, '')) in (
        'ERISIM_ZORUNLULUK', 'Erişim Zorunluluk', 'ERİŞİM ZORUNLULUK',
        'Erisim Zorunluluk', 'ERISIM ZORUNLULUK'
      ) then 3
      when btrim(coalesce(project_type, '')) in ('BGFD', 'bgfd', 'Bgfd') then 999
      else 4
    end
  ) stored;

alter table public.projects
  add column if not exists default_status_sort_order integer generated always as (
    case
      when btrim(coalesce(project_type, '')) not in (
        'KURUMSAL_TTVPN', 'Kurumsal TTVPN', 'KURUMSAL TTVPN',
        'Kurumsal', 'kurumsal', 'TTVPN',
        'ERISIM_ZORUNLULUK', 'Erişim Zorunluluk', 'ERİŞİM ZORUNLULUK',
        'Erisim Zorunluluk', 'ERISIM ZORUNLULUK'
      ) then 0
      when status = 'in_progress' then 1
      when status = 'excavation_permit_waiting' then 2
      when status = 'waiting' then 3
      when status = 'completed' then 4
      else 3
    end
  ) stored;

comment on column public.projects.project_type_sort_order is
  'Filtresiz aktif liste sırası: Kurumsal TTVPN, HP Odaklı, Erişim Zorunluluk, diğer türler, en son BGFD.';
comment on column public.projects.default_status_sort_order is
  'Manuel durumlu türlerde (TTVPN / Erişim Zorunluluk) durum bazlı ikincil sıra; diğer türlerde 0.';

create index if not exists idx_projects_default_active_list_order
  on public.projects (
    project_type_sort_order asc,
    priority_order asc nulls last,
    default_status_sort_order asc,
    updated_at desc
  )
  where is_archived = false;

create index if not exists idx_projects_manual_status_list_order
  on public.projects (
    priority_order asc nulls last,
    status_sort_order asc,
    updated_at desc
  )
  where is_archived = false;


-- -----------------------------------------------------------------------------
-- Bölüm 5 — Muhasebe rolüne modül okuma yetkisi (kaynak 050 karşılığı)
-- -----------------------------------------------------------------------------
-- can_view_all() yalnız şantiye şefi ve şirket yöneticisini kapsar. Şantiye
-- şefi muhasebeye bir modülde yazma yetkisi verdiğinde, o modülün tablolarını
-- okuyabilmesi gerekir. Politikalar OR mantığıyla birleşir; mevcut okuma
-- kuralları daraltılmaz. Tablo yoksa politika atlanır.
do $$
declare
  v_item record;
begin
  for v_item in
    select * from (values
      ('projects', 'projects'),
      ('app_settings', 'projects'),
      ('project_sheets', 'projects'),
      ('project_sheet_cables', 'projects'),
      ('project_sheet_progress', 'projects'),
      ('project_cabinets', 'projects'),
      ('project_cabinet_progress', 'projects'),
      ('daily_work_plans', 'work_plans'),
      ('daily_work_plan_teams', 'work_plans'),
      ('daily_work_plan_team_members', 'work_plans'),
      ('daily_work_plan_absences', 'work_plans'),
      ('daily_work_plan_drafts', 'work_plans'),
      ('team_templates', 'personnel'),
      ('team_template_members', 'personnel'),
      ('vehicles', 'vehicles'),
      ('vehicle_fuel_logs', 'vehicles'),
      ('inventory_materials', 'inventory'),
      ('inventory_movements', 'inventory'),
      ('inventory_custody_balances', 'custody'),
      ('inventory_custody_movements', 'custody'),
      ('inventory_custody_incidents', 'custody'),
      ('production_item_definitions', 'productions'),
      ('production_entries', 'productions'),
      ('production_jobs', 'productions'),
      ('production_items', 'productions')
    ) as allowed(table_name, module_name)
  loop
    if to_regclass('public.' || v_item.table_name) is not null then
      execute format(
        'drop policy if exists %I on public.%I',
        'accounting_granted_module_select', v_item.table_name
      );
      execute format(
        'create policy %I on public.%I for select to authenticated using (public.has_module_write_permission(%L))',
        'accounting_granted_module_select', v_item.table_name, v_item.module_name
      );
    end if;
  end loop;
end $$;

-- Puantaj denetim kayıtları personel/puantaj görebilen bütün rollere açıktır.
do $$
begin
  if to_regclass('public.attendance_audit_logs') is not null then
    drop policy if exists "attendance_audit_select_role_based"
      on public.attendance_audit_logs;
    drop policy if exists "attendance_audit_select_personnel_roles"
      on public.attendance_audit_logs;
    create policy "attendance_audit_select_personnel_roles"
      on public.attendance_audit_logs for select to authenticated
      using (public.can_view_personnel_attendance());
  end if;
end $$;


-- -----------------------------------------------------------------------------
-- Bölüm 6 — Bildirim sorgusunda onaysız kullanıcı filtresi
-- -----------------------------------------------------------------------------
-- Aşama 3 dosyası bu fonksiyonu yenilerken 00027'deki
-- current_user_role() <> 'pending' koşulunu düşürmüştü. Fonksiyon
-- security definer olduğu için koşul geri eklenir.
create or replace function public.get_due_note_notifications()
returns jsonb
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  with due_events as (
    select
      n.id as note_id, n.title, n.target_at, n.reminder_at,
      coalesce(p.full_name, p.email, 'Kullanıcı') as author_name,
      'reminder'::text as event_type,
      n.reminder_at as due_at
    from public.shared_note_recipients r
    join public.shared_notes n on n.id = r.note_id
    left join public.profiles p on p.id = n.created_by
    where r.user_id = auth.uid()
      and public.current_user_role() <> 'pending'
      and r.reminder_read_at is null
      and n.reminder_at is not null
      and n.reminder_at <= now()
    union all
    select
      n.id, n.title, n.target_at, n.reminder_at,
      coalesce(p.full_name, p.email, 'Kullanıcı'),
      'target'::text,
      n.target_at
    from public.shared_note_recipients r
    join public.shared_notes n on n.id = r.note_id
    left join public.profiles p on p.id = n.created_by
    where r.user_id = auth.uid()
      and public.current_user_role() <> 'pending'
      and r.target_read_at is null
      and n.target_at is not null
      and n.target_at <= now()
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'note_id', note_id,
    'title', title,
    'target_at', target_at,
    'reminder_at', reminder_at,
    'author_name', author_name,
    'event_type', event_type,
    'due_at', due_at
  ) order by due_at, event_type), '[]'::jsonb)
  from due_events;
$$;

revoke all on function public.get_due_note_notifications() from public, anon;
grant execute on function public.get_due_note_notifications() to authenticated;


-- -----------------------------------------------------------------------------
-- Bölüm 7 — Bordro zinciri doğrulaması (033 → 034 → 039)
-- -----------------------------------------------------------------------------
-- 00033, 00034 ve 00039 dosyalarının üçü de get_monthly_payroll(integer, integer)
-- fonksiyonunu "returns jsonb" olarak tanımlar. İmza ve dönüş tipi aynı olduğu
-- için create or replace zinciri hatasız çalışır ve sıfırdan kurulumda geçerli
-- son tanım 00039'un üçüncü sürümüdür:
--   * pazar günü "Çalıştı" kaydı hafta tatili hakkını korur,
--   * ayrıca bir günlük ek mesai olarak ödenir,
--   * hak edilen gün = çalışılan gün + hafta tatili + pazar mesaisi.
-- Zincirde tutarsızlık bulunmadığı için burada yeniden tanımlanmaz; aşağıdaki
-- açıklama son sürümün hangi dosyadan geldiğini kayda geçirir.
comment on function public.get_monthly_payroll(integer, integer) is
  'Bordro v3 (00039 ile son hali): pazar çalışması hafta tatili hakkını korur ve ek mesai günü olarak ödenir. Hak edilen gün = çalışılan + hafta tatili + pazar mesaisi.';
