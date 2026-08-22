-- =============================================================================
-- 00035 — Kimlik ve iş planı politikalarını ileri yönlü güvenli hale getir
-- 00034'ten sonra çalıştırılmalıdır.
-- Canlı veriye dokunmaz; geniş geçici politikayı kaldırır ve UUID bağımlılığını
-- idempotent veritabanı kurallarıyla değiştirir.
-- =============================================================================

drop policy if exists "dwp_delete_authenticated_temporary"
  on public.daily_work_plans;
drop policy if exists "dwp_delete_today_or_future"
  on public.daily_work_plans;
drop policy if exists "dwp_delete_site_chief"
  on public.daily_work_plans;
drop policy if exists "dwp_delete_module_writer"
  on public.daily_work_plans;

create policy "dwp_delete_module_writer"
  on public.daily_work_plans for delete
  to authenticated
  using (public.has_module_write_permission('work_plans'));

comment on policy "dwp_delete_module_writer"
  on public.daily_work_plans is
  'İş planı silme yalnız şantiye şefi veya açık work_plans yazma yetkili şirket yöneticisine açıktır.';

create unique index if not exists profiles_single_site_chief_idx
  on public.profiles (role)
  where role = 'site_chief';

create or replace function public.protect_primary_site_chief()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
begin
  if tg_op = 'DELETE' and old.role = 'site_chief' then
    raise exception 'Ana şantiye şefi hesabı silinemez'
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and old.role = 'site_chief' then
    if new.id <> old.id
      or new.role <> 'site_chief'
      or new.is_approved is not true
      or new.approved_at is null
      or new.approved_by is distinct from old.id then
      raise exception 'Ana şantiye şefinin rolü ve onayı değiştirilemez'
        using errcode = '42501';
    end if;
  end if;

  if tg_op in ('INSERT', 'UPDATE') and new.role = 'site_chief' then
    if new.is_approved is not true
      or new.approved_at is null
      or new.approved_by is distinct from new.id then
      raise exception 'Ana şantiye şefi yalnız korumalı rol ile oluşturulabilir'
        using errcode = '42501';
    end if;

    if exists (
      select 1
      from public.profiles p
      where p.role = 'site_chief'
        and p.id <> new.id
    ) then
      raise exception 'Başka bir kullanıcı şantiye şefi yapılamaz'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_primary_site_chief
  on public.profiles;
create trigger profiles_protect_primary_site_chief
before insert or update or delete
on public.profiles
for each row execute function public.protect_primary_site_chief();

comment on function public.protect_primary_site_chief() is
  'UUID sabitlemeden mevcut ana şefin silinmesini, rol/onay değişimini ve ikinci şef atanmasını engeller.';
