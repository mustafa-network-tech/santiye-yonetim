# Supabase Kurulum ve Migration Rehberi

Bu belge iki senaryoyu kapsar:

- **A. Sıfırdan yeni Supabase projesi** — bütün migrationlar sırayla uygulanır.
- **B. Mevcut paylaşılan veritabanı** — yalnız `035`–`040` arası dosyalar uygulanır.

> **Önce yedek alın.** Her iki senaryoda da uygulama öncesi veritabanı yedeği
> alınması zorunludur. Supabase Studio → Database → Backups üzerinden anlık
> yedek alın veya `supabase db dump -f yedek.sql` komutunu çalıştırın.
> Migrationlar veri silmez, ancak kısıt (constraint) ekleme adımları mevcut
> veriyle çelişirse işlem yarıda durabilir.

---

## 1. Ön koşullar

| Gereksinim | Sürüm / Not |
| --- | --- |
| Supabase CLI | Güncel sürüm (`supabase --version`) |
| PostgreSQL | 15+ (Supabase varsayılanı) |
| Node.js | 18.17 veya üzeri |
| Uzantı | `pgcrypto` (`gen_random_uuid()` için, Supabase'de öntanımlı açık) |

Ortam değişkenleri `.env.local` dosyasına yazılır:

```text
NEXT_PUBLIC_SUPABASE_URL=https://<proje-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
```

---

## 2. Senaryo A — Sıfırdan yeni Supabase projesi

### 2.1. Projeyi bağla

```powershell
supabase login
supabase link --project-ref <PROJE_REF>
supabase migration list
```

### 2.2. Migrationları uygula

```powershell
supabase db push
```

`supabase/migrations` klasöründeki dosyalar **dosya adındaki zaman damgasına
göre artan sırada** çalışır. Uygulanma sırası ve her aşamanın getirdiği
işlevler:

| Sıra | Dosya | İçerik |
| --- | --- | --- |
| 001–004 | `20260804000001` … `20260804000004` | Temel proje şeması, aşama tarihleri, manuel proje kodu |
| 005–006 | `20260804000005`, `20260805000006` | Günlük iş planı ve plan silme |
| 007–012 | `20260805000007` … `20260805000012` | BF/GF/OBK takibi, kategori analizi, Excel takip, otomatik proje durumu |
| 013–015 | `20260805000013` … `20260805000015` | Aylık puantaj, personel özetleri, puantaj geçmişi ve çalışma dönemi |
| 016–017 | `20260808000016`, `20260808000017` | Şirket araçları, malzeme stoğu |
| 018–023 | `20260808000018` … `20260808000023` | Roller, kullanıcı onayı, modül yetkileri, profil, tek şantiye şefi kuralı, muhasebe sınırı |
| 024–028 | `20260808000024` … `20260808000028` | Zimmet, zimmetli personel koruması, ortak notlar, çift bildirim, güvenli kullanıcı silme |
| 029–032 | `20260809000029` … `20260809000032` | TC kimlik no, mazeretsiz devamsızlık, iş planı izinli/raporlu, personel görevi |
| 033–034 | `20260810000033`, `20260810000034` | Maaş/avans ve bordro, puantaj saat kuralları + hak edilen gün bordrosu |
| **035** | `20260810000035_harden_auth_and_work_plan_policies` | Geniş geçici iş planı silme politikasını kaldırır, ana şantiye şefini UUID'siz korur |
| **036** | `20260810000036_phase2_operational_flows` | Kalıcı ekip şablonları, güvenli araç silme, kayıp/hasarlı zimmet, stok düzeltme |
| **037** | `20260822000037_phase3_modules` | İmalat modülü (`productions_write` yetkisi dahil), paylaşılan notlar |
| **038** | `20260822000038_phase4_project_tracking` | Proje türü eşleme katmanı, HP odaklı pafta ve BGFD dolap hiyerarşisi, otomasyon tetikleyicileri, atomik HP proje oluşturma |
| **039** | `20260822000039_phase5_operations_parity` | Muhasebe modül yetkileri, puantaj ay notu ve dönem arşivi, bordro v3, araç personel ataması ve yakıt kayıtları, stok/ekipman ayrımı, iş planı taslakları ve ay bazlı silme |
| **040** | `20260822000040_phase6_migration_sync` | Şema uzlaştırması, fonksiyon imza çakışmalarının giderilmesi, kategori analizi, liste sıralama kolonları, muhasebe modül okuma yetkisi |

Sıfırdan kurulumda `040` dosyasındaki `add column if not exists` ifadelerinin
çoğu **no-op** olur; çünkü ilgili kolonlar `038` ve `039` tarafından tablo
oluşturulurken zaten yaratılır. Dosyanın asıl katkısı kategori analizi,
sıralama kolonları, muhasebe okuma politikaları ve imza çakışması
düzeltmeleridir.

### 2.3. İlk şantiye şefi kullanıcısını oluştur

Migrationlarda **hiçbir sabit (hardcoded) UUID bulunmaz.** İlk şantiye şefi
veritabanı tarafından otomatik belirlenir:

1. Uygulamayı çalıştır: `npm run dev`
2. `/kayit` sayfasından **ilk kullanıcıyı** kaydet (ad soyad, e-posta, şifre).
3. `public.handle_new_user()` tetikleyicisi, sistemde onaylı bir şantiye şefi
   olmadığını `pg_advisory_xact_lock` ile atomik biçimde doğrular ve bu ilk
   kaydı otomatik olarak:
   - `role = 'site_chief'`
   - `is_approved = true`
   - `approved_at = now()`
   - `approved_by = <kendi id'si>`
   olarak oluşturur.
4. E-posta doğrulaması açıksa gelen bağlantıyı onayla, sonra `/giris`
   sayfasından oturum aç.

Sonraki bütün kayıtlar `role = 'pending'` olarak açılır ve şantiye şefinin
**Kullanıcılar** ekranından rol atamasıyla (`assign_user_role`) onaylanır.

Koruma kuralları:

- `profiles_single_site_chief_idx` — sistemde en fazla bir şantiye şefi bulunur.
- `protect_primary_site_chief()` — mevcut şantiye şefi silinemez, rolü ve onayı
  değiştirilemez, ikinci bir kullanıcı şantiye şefi yapılamaz.

Şantiye şefi hesabı kaybedilirse tek çözüm, veritabanı yöneticisi olarak
`public.profiles` üzerindeki tetikleyiciyi geçici devre dışı bırakıp rolü elle
taşımaktır. Bu işlem yedek alınarak yapılmalıdır.

### 2.4. Depolama (opsiyonel)

Profil fotoğrafları için `avatars` bucket'ı `20260808000020` migrationu ile
tanımlanır. Supabase Studio → Storage üzerinden bucket'ın oluştuğu
doğrulanmalıdır.

---

## 3. Senaryo B — Mevcut paylaşılan veritabanı

> **UYARI:** Bu proje, `mavi kadraj dashboard` paneliyle **aynı Supabase
> veritabanını** kullanır. Veritabanında `001`–`034` karşılıkları ve diğer
> panelin `035`–`063` migrationları **zaten uygulanmıştır.**
>
> Bu nedenle mevcut veritabanına **yalnız aşağıdaki altı dosya, bu sırayla**
> uygulanır:
>
> 1. `20260810000035_harden_auth_and_work_plan_policies.sql`
> 2. `20260810000036_phase2_operational_flows.sql`
> 3. `20260822000037_phase3_modules.sql`
> 4. `20260822000038_phase4_project_tracking.sql`
> 5. `20260822000039_phase5_operations_parity.sql`
> 6. `20260822000040_phase6_migration_sync.sql`
>
> `001`–`034` arası dosyalar mevcut veritabanına **tekrar uygulanmamalıdır.**
> Bu dosyaların bir kısmı (örneğin `20260810000033` içindeki
> `add constraint personnel_monthly_salary_nonnegative`) tekrar çalıştırıldığında
> "constraint already exists" hatası verir; ayrıca `20260808000018` içindeki
> toplu rol sıfırlama, mevcut kullanıcı onaylarını silerdi.

### 3.1. Uygulama yöntemi

`supabase db push` bütün geçmişi uygulamaya çalışacağı için **kullanılmaz.**
Dosyalar Supabase Studio → SQL Editor üzerinden tek tek, yukarıdaki sırayla
çalıştırılır. Her dosya idempotenttir; hata alınırsa düzeltilip yeniden
çalıştırılabilir.

Alternatif olarak migration geçmişi elle işaretlenebilir:

```powershell
# 001-034 arası dosyalar uygulanmış sayılır (SQL çalıştırmaz, yalnız kayıt açar)
supabase migration repair --status applied <versiyon>
# ardından yalnız kalan dosyalar gönderilir
supabase db push
```

### 3.2. Uygulama sonrası doğrulama

```sql
-- Eksik kolonlar tamamlandı mı
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'project_cabinets' and column_name = 'notes';

select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'attendance_month_notes' and column_name = 'updated_by';

select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'project_sheet_cables' and column_name = 'created_by';

-- Yakıt kaydı fonksiyonundan tek imza kaldı mı (1 satır dönmeli)
select oid::regprocedure from pg_proc where proname = 'record_vehicle_fuel_purchase';

-- HP proje oluşturma fonksiyonu tek satır (composite) dönüyor mu
select oid::regprocedure, prorettype::regtype, proretset
from pg_proc where proname = 'create_hp_project_with_sheets';
```

### 3.3. Dolap aşama tekilliği (gerekirse elle müdahale)

Diğer panel dolap aşamalarını `insert` ile yazdığı için mevcut veritabanında
aynı `(cabinet_id, stage)` çifti birden fazla satırda bulunabilir. Bu panel ise
aşama kaydını `upsert` eder ve `project_cabinet_progress_stage_unique` tekillik
indeksine ihtiyaç duyar.

`040` dosyası yinelenen kayıt bulursa **hiçbir şey silmez**, indeksi atlar ve
şu uyarıyı verir:

```text
NOTICE: project_cabinet_progress icinde N adet yinelenen (cabinet_id, stage) grubu var.
```

Bu durumda önce yinelenenler incelenir:

```sql
select cabinet_id, stage, count(*) as adet,
       array_agg(id order by progress_date desc, created_at desc) as kayitlar
from public.project_cabinet_progress
group by cabinet_id, stage
having count(*) > 1;
```

Hangi kaydın kalacağına **kullanıcı karar verir.** Karar verildikten sonra
yalnız fazla satırlar silinir ve ardından `040` dosyası yeniden çalıştırılır.
Bu silme işlemi veri kaybı içerdiği için yedek alınmadan yapılmamalıdır.

### 3.4. İki panel arasında bilinen çakışmalar

Aynı veritabanını iki panel kullandığı için aşağıdaki noktalar bilinçli olarak
kabul edilmiştir:

| Konu | Durum |
| --- | --- |
| `create_hp_project_with_sheets` | `038` bu fonksiyonu `setof projects` yerine tek satır döndürecek şekilde yeniden oluşturur. Diğer panel çağrıyı `.single()` ile yaptığı için uyumlu kalır. |
| `record_vehicle_fuel_purchase` | `040` eski beş argümanlı imzayı kaldırır. Yeni altı argümanlı sürüm `p_total_amount` için varsayılan taşıdığı için diğer panelin beş argümanlı çağrısı da çalışır. |
| `get_monthly_payroll` | `039` son sürümü kurar. `absence_deduction` alanı artık hesaplanmış değer döner (eskiden 0'dı). `net_receivable` formülü değişmez. |
| Eski otomasyon tetikleyicileri | Diğer panelin `refresh_hp_focused_project`, `refresh_sheet_completion_from_progress`, `refresh_bgfd_project_status` gibi tetikleyicileri veritabanında kalır ve bu panelin yeni tetikleyicileriyle **paralel** çalışır. Sonuçlar örtüşür; yalnız gereksiz yazma yükü oluşur. Bu tetikleyiciler **silinmemelidir**, aksi halde diğer panelin davranışı bozulur. |
| `get_dashboard_overview` | `040` fonksiyonu proje türü anahtarı üzerinden yeniden yazar ve `ERISIM_ZORUNLULUK` kategorisini ekler. JSON şeması diğer panelin beklediği alanları korur. |

---

## 4. Uygulama sonrası kontrol listesi

```powershell
npm run typecheck
npx eslint src --ext .ts,.tsx
npm run build
```

İşlevsel kontroller:

- İlk kullanıcı şantiye şefi olarak açıldı mı, ikinci kullanıcı `pending` mi?
- Şantiye şefi bir muhasebe kullanıcısına modül yetkisi verdiğinde o modülün
  listesi muhasebe hesabında görünüyor mu?
- HP odaklı proje + pafta oluşturma tek işlemde tamamlanıyor mu?
- BGFD dolabında devir aşaması eksik aşama varken reddediliyor mu?
- Bütün paftalar tamamlanmadan proje kapanmıyor mu?
- Puantajda pazar günü `Çalıştı` kaydı hem hafta tatili hakkını koruyup hem ek
  mesai olarak ödeniyor mu?
- Araca personel ataması ve yakıt/kilometre kaydı çalışıyor mu?
- Stok kalemi zimmete eklenmeye çalışıldığında reddediliyor mu?
- Aylık puantaj notu kaydedilip tekrar okunabiliyor mu?
- Geçmiş tarihli iş planı tek tek silinemiyor, tamamlanmış ay toplu
  silinebiliyor mu?

---

## 5. Sabit UUID bulunmadığına dair not

`supabase/migrations` klasöründeki hiçbir dosyada sabit (hardcoded) UUID
bulunmaz. Aşağıdaki komut boş sonuç döndürür:

```powershell
Select-String -Path supabase/migrations/*.sql -Pattern "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
```

Şantiye şefi seçimi, kullanıcı onayları ve yetkiler tamamen veritabanı
kurallarıyla (`handle_new_user`, `assign_user_role`,
`set_company_manager_permission`, `protect_primary_site_chief`) yönetilir.
