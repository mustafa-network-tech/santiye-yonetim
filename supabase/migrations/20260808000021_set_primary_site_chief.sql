-- =============================================================================
-- 00021 — Tek şantiye şefi bütünlük kuralı
-- 00020'den sonra çalıştırılmalıdır.
-- Hesap seçimi UUID ile yapılmaz; temiz kurulumda ilk kayıt 00018'deki
-- handle_new_user() fonksiyonuyla şantiye şefi olur.
-- =============================================================================

create unique index if not exists profiles_single_site_chief_idx
  on public.profiles (role)
  where role = 'site_chief';

comment on index public.profiles_single_site_chief_idx is
  'Sistemde UUID tahmini yapmadan en fazla bir şantiye şefi bulunmasını sağlar.';
