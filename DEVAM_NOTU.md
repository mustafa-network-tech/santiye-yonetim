# Şantiye Yönetim — Durum Notu (22 Ağustos 2026)

"Şantiye Yönetim Sistem Eksiklerini Tamamlama" planının **altı aşaması da tamamlandı**.
Kod tarafında bekleyen iş yok. Kalan tek adım, migration dosyalarının onayınızla
veritabanına uygulanmasıdır.

## 1. Bağlam

- Değiştirilen proje: `santiye-yonetim(yedek)`
- Salt okunur kaynak: `mavi kadraj dashboard` (hiç dokunulmadı)
- İki proje **aynı** Supabase projesini kullanıyor (`kxvowdnxfexfgwqjrocw`).
- Hedef: Next.js 14 + React 18, Türkçe rotalar. Kaynak: Next.js 15 + React 19.
  Kod kopyalanmadı, hedef mimarisine uyarlandı.
- Hedefin tasarımı/UI'ı değiştirilmedi; yalnız sistem eksikleri giderildi.

## 2. Tamamlanan aşamalar

### Aşama 1 — Güvenlik ve kırık temel akışlar
- `src/app/auth/callback` route'u ve güvenli yönlendirme izin listesi.
- `sifremi-unuttum` ve `sifre-guncelle` sayfaları.
- `middleware.ts` ve `(app)/layout.tsx` içinde sunucu tarafı oturum, onay ve
  modül yetkisi kontrolü.
- Geçici geniş iş planı silme politikası kapatıldı.
- Migration 018/021/023'teki sabit şantiye şefi UUID'si kaldırıldı.

### Aşama 2 — Yarım kalan işlevler
- Raporlar sayfasındaki 6 kart gerçek Excel çıktısına bağlandı (`exceljs`).
- Profil fotoğrafı yükleme, araç silme, stok düzeltme, ekip oluşturma ve
  kayıp/hasarlı zimmet akışları gerçek servis/RPC işlemlerine bağlandı.

### Aşama 3 — Operasyon modülleri
- İmalatlar modülü (tanımlar, günlük giriş, ekip başı doğrulaması, Word çıktısı).
- Paylaşılan notlar (çift tarihli hatırlatma, okundu takibi, bildirim).
- Global arama, proje arşivi, geçmiş puantaj rotaları.
- Arama sonuçları kullanıcının modül yetkisiyle sınırlandırıldı.

### Aşama 4 — Proje takip sistemi
- Sunucu tarafı sayfalama, gelişmiş filtreler, konum önerileri.
- HP odaklı pafta/kablo/ilerleme hiyerarşisi.
- BGFD dolap aşamaları ve SD kodu.
- Alt kayıtlar tamamlanmadan proje kapanmaması, tamamlayan ekip başı kaydı.
- Mevcut serbest metin `project_type` değerleri **dönüştürülmedi**; eşleme katmanı kullanıldı.

### Aşama 5 — Modül eşitliği
- Puantaj: ay notu, dönem arşivi, bordro v3 (pazar çalışma + hafta tatili + hak edilen gün),
  avanslar, pazar otomasyonu, muhasebe izinleri.
- Araçlar: yakıt/kilometre kayıtları, 15 günlük muayene-sigorta uyarıları, personel atama.
- Stok/zimmet: stok–ekipman ayrımı, depo/personel/ekip/araç transferleri, Word ekipman listesi.
- İş planı: taslaklar, ay bazlı silme, çakışma kontrolleri, WhatsApp metni, öneriler.

### Aşama 6 — Migration eşitleme
- Kaynak 035–063 arası tüm işlevler çapraz kontrol edildi; eksikler tamamlandı.
- Bordro zinciri (033 → 034 → 039) tutarlı doğrulandı.
- `create_hp_project_with_sheets` dönüş tipi çakışması ve `record_vehicle_fuel_purchase`
  aşırı yükleme belirsizliği giderildi.
- `supabase/KURULUM.md` kurulum ve uygulama rehberi oluşturuldu.

## 3. Doğrulama sonuçları

- `npm run typecheck` — hatasız
- `npx eslint src --ext .ts,.tsx` — hatasız, uyarı yok
- `npm run build` — başarılı, 28 rota derlendi
- Mavi Kadraj Dashboard reposu — tamamen temiz, hiç değişiklik yok

## 4. KALAN TEK İŞ: migrationları uygulamak

Aşağıdaki **altı** dosya henüz veritabanına uygulanmadı. Sıra önemlidir:

1. `20260810000035_harden_auth_and_work_plan_policies.sql`
2. `20260810000036_phase2_operational_flows.sql`
3. `20260822000037_phase3_modules.sql`
4. `20260822000038_phase4_project_tracking.sql`
5. `20260822000039_phase5_operations_parity.sql`
6. `20260822000040_phase6_migration_sync.sql`

Önemli uyarılar:

- Uygulama öncesi **veritabanı yedeği alın**. İki panel aynı veritabanını kullanıyor.
- `supabase db push` **kullanmayın**; tüm geçmişi uygulamaya çalışır.
  Dosyaları SQL Editor'den tek tek çalıştırın.
- `001`–`034` arası dosyalar tekrar uygulanmamalıdır.
- Ayrıntılı adımlar, doğrulama sorguları ve bilinen çakışmalar: `supabase/KURULUM.md`

Migration uygulanmadan da uygulama çalışır: eksik tablo/RPC durumunda ilgili paneller
boş liste döner veya "migration uygulanmalıdır" uyarısı gösterir.

## 5. Git durumu

Değişiklikler **commit edilmedi**. Commit almak isterseniz proje klasöründe:

```powershell
git add -A
git commit -m "feat: sistem eksiklerini tamamla (auth, raporlar, imalatlar, notlar, proje takibi, modül eşitliği)"
```
