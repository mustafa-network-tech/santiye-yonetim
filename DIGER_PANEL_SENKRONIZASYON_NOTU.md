# Diğer Panel Senkronizasyon Notu

Bu belge, diğer panel klasörü çalışma alanından çıkarıldıktan sonra `santiye-yonetim` panelinde yapılan işlevsel değişikliklerin diğer panele aktarılması için hazırlanmıştır.

Karşılaştırma başlangıcı: `5c450be` (`Add manual work plan teams and payroll integration`)

## 1. Günlük İş Planı Paylaşım Görseli

- İş planından yüksek çözünürlüklü PNG tablo oluşturulur.
- Başlıkta şirket adı, günlük iş planı başlığı ve tarih bulunur.
- Her ekip ayrı renkte gösterilir.
- Sütunlar: personel, araç plakası, ekip türü, proje adı ve proje ID.
- Ekip başının adı ve telefonu gösterilir.
- Personel adı üstte, görev varsa altta daha küçük ve parantez içinde gösterilir.
- Görev boşsa görev satırı oluşturulmaz.
- İzinli/raporlu personeller görselin altında ayrı bölümde gösterilir.
- Web Share API destekleyen telefonlarda PNG dosyası doğrudan paylaşım ekranına gönderilir.
- Desteklemeyen cihazlarda PNG indirilir ve WhatsApp metin bağlantısı açılır.
- PNG indirme ve metni panoya kopyalama seçenekleri vardır.

İlgili dosyalar:

- `src/modules/workplans/utils/work-plan-image.ts`
- `src/modules/workplans/utils/whatsapp.ts`
- `src/app/(app)/gunluk-is-plani/page.tsx`

## 2. Ekip Oluşturma Kısıtları

- Bir ekipte seçilen personel diğer ekiplerin ekip başı ve üye listelerinde görünmez.
- Bir ekipte seçilen araç diğer ekiplerin araç listelerinde görünmez.
- İzinli/raporlu personel ekip başı veya ekip üyesi listesinde görünmez.
- Bir ekipte bulunan personel izinli/raporlu seçim listesinde görünmez.
- Aynı personelin birden fazla ekipte, aynı aracın birden fazla ekipte veya bir personelin hem ekipte hem izinli/raporlu olması kayıt/servis katmanında da reddedilir.
- Ekip seçimlerinde görev zorunlu değildir.
- Görev varsa adın altında küçük ve parantezli, yoksa yalnızca ad-soyad görünür.

İlgili dosyalar:

- `src/modules/workplans/components/work-plan-entry-card.tsx`
- `src/app/(app)/gunluk-is-plani/page.tsx`
- `src/services/workplans.service.ts`

## 3. Personel Listesi ve Detay Kartı

Personel listesinde yalnızca şunlar bulunur:

- Ad soyad
- TC kimlik numarası
- Görev
- Telefon

Maaş, avans, çalışma süresi ve puantaj listede gösterilmez. Personel satırına tıklanınca detay kartı açılır.

Detay kartında:

- TC, telefon ve görev
- İşe giriş tarihi ve kaç gündür çalıştığı
- Aylık ve yıllık puantaj özeti
- Aylık maaş
- Çalışılan gün, otomatik HT ve hak edilen gün
- Brüt hakediş
- Pazar mesaisi
- Avans toplamı ve avans dökümü
- Net alacak
- Personel notu ve aktif/pasif durumu
- Düzenleme ve pasife alma işlemleri

Görev alanı personel ekleme/güncellemede isteğe bağlıdır. Boş değer veritabanında `NULL`, listede ve detayda `-` olarak ele alınır.

İlgili dosyalar:

- `src/modules/personnel/components/personnel-list-tab.tsx`
- `src/modules/personnel/components/personnel-form.tsx`
- `src/modules/personnel/schemas/personnel.schema.ts`
- `src/services/payroll.service.ts`

## 4. Puantaj Tarih ve HT Kuralları

- Gelecek tarihe puantaj girilemez.
- Bugünün puantajı Türkiye saatiyle 09:00'dan önce girilemez.
- Geçmiş tarihler puantaj yazma yetkisi olan kullanıcı tarafından değiştirilebilir.
- Geleceğe daha önce yanlışlıkla girilmiş kayıtlar silinmez fakat ekranda ve maaş hesabında dikkate alınmaz.
- HT manuel durum listesinden kaldırılmıştır.
- Pazar günleri, personelin çalışma tarih aralığı dikkate alınarak otomatik HT oluşturulur.
- Pazar dışındaki bir güne HT kaydı veritabanı tarafından reddedilir.
- Normal HT mesai veya ek kazanç değildir.
- Pazar günü `Çalıştı` olarak değiştirilirse yalnızca bu kayıt bir günlük ek mesai sayılır.

İlgili dosyalar:

- `src/modules/attendance/components/attendance-grid.tsx`
- `src/services/attendance.service.ts`
- `src/app/(app)/puantaj/page.tsx`

## 5. Maaş ve Net Alacak Formülü

Yeni formül:

```text
Günlük ücret = Aylık maaş / 30
Hak edilen gün = Çalışılan gün + otomatik pazar HT
Brüt hakediş = Günlük ücret × hak edilen gün
Pazar mesaisi = Günlük ücret × pazar günü Çalıştı kayıt sayısı
Net alacak = Brüt hakediş + pazar mesaisi - avanslar
```

Örnek: 10 çalışılan gün + 1 otomatik HT = 11 günlük hakediş. Tam aylık maaş gösterilmez.

## 6. Zorunlu Migration

Diğer panele şu dosya aynı migration sürümüyle eklenmelidir:

- `supabase/migrations/20260810000034_attendance_time_and_accrued_payroll.sql`

Migration şunları yapar:

- Tarihi gelmeyen güne ve bugün 09:00'dan önce puantaj yazılmasını sunucu tarafında engeller.
- Pazar dışı HT kaydını engeller.
- Eksik pazar HT kayıtlarını çalışma tarih aralığına göre üretir.
- `get_monthly_payroll` fonksiyonunu gün bazlı hakediş formülüyle yeniler.
- Gelecek kayıtları hesap dışında bırakır.

İki panel aynı Supabase veritabanını kullanıyorsa migration yalnızca bir kez canlı veritabanına uygulanır; ancak kaynak kod takibi için migration dosyası iki repoda da bulunmalıdır.

```powershell
supabase link --project-ref PROJE_REF
supabase migration list
supabase db push
```

## 7. Aktarım Sonrası Kontrol Listesi

- Personel görevsiz kaydedilebiliyor mu?
- Personel listesinde yalnızca dört temel alan görünüyor mu?
- Personel detayında hak edilen gün ve net alacak doğru mu?
- 10 çalıştı + 1 HT sonucu 11 günlük hakediş mi?
- Gelecek gün hücreleri kilitli mi?
- Bugün 09:00 öncesi hücre kilitli mi?
- HT manuel listede yok mu?
- Pazar HT otomatik oluşuyor mu?
- Pazar `Çalıştı` kaydı mesaiye dönüşüyor mu?
- İzinli/raporlu personel ekip listesinde görünmüyor mu?
- Seçilmiş personel ve araç başka ekipte görünmüyor mu?
- WhatsApp PNG görseli görevli ve görevsiz personeli doğru gösteriyor mu?
- Tip kontrolü ve üretim derlemesi başarılı mı?

Doğrulama komutları:

```powershell
npm run typecheck
npm run build
```
