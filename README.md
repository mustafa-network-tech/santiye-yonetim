# Şantiye Yönetim ve Operasyon Takip Sistemi

Telekom / fiber altyapı şantiyeleri için hazırlanmış, gerçek kullanıma yönelik
profesyonel bir operasyon takip sistemi. 10–50 personel, birden fazla ekip,
araç, yüzlerce proje, günlük iş planı, malzeme stoğu, zimmet ve puantaj
takibini tek panelden yönetmek için tasarlanmıştır.

## Özellikler

- **Rol + İnce Taneli Yetki Sistemi**: 3 rol (Şantiye Şefi, Şirket Görevlisi,
  Muhasebe) + kullanıcı bazında tek tek açılıp kapatılabilen ~34 permission.
- **Onay Akışı**: İlk kayıt olan kullanıcı otomatik Şantiye Şefi olur; sonraki
  tüm kullanıcılar Şantiye Şefi onayı bekler.
- **Projeler**: Kategori (BF/GF/BGFD/Kurumsal/Diğer), durum, öncelik, teknik
  aşama takibi (EK/OBK/kazı/kablo), arşivleme.
- **Personel & Ekipler**: İzin takibi, ekip atamaları, pasife alma (silme yok).
- **Günlük İş Planı**: Ekip bazlı kart görünümü, önceki günü kopyalama,
  WhatsApp metni oluşturma, geçmiş plan arşivi.
- **Puantaj**: Excel benzeri aylık grid, hücre bazlı durum seçimi, toplu kayıt.
- **Araçlar**: Filo takibi, bakım/muayene/sigorta uyarıları.
- **Malzeme / Stok**: Giriş/çıkış/düzeltme hareketleri, kritik stok uyarıları.
- **Zimmetler**: Personel/ekip bazlı zimmet, otomatik stok düşümü ve iade.
- **Raporlar**: Modül bazlı özet rapor kartları (Excel/PDF export altyapısı hazır).
- **Mock Veri Modu**: Supabase olmadan tüm uygulamayı gerçekçi örnek verilerle
  uçtan uca test edebilirsiniz.

## Teknoloji

Next.js 14 (App Router) · TypeScript · Tailwind CSS · shadcn/ui · Supabase ·
React Hook Form · Zod · Recharts · date-fns · Sonner

## Kurulum

```bash
npm install
cp .env.example .env.local
npm run dev
```

Uygulama varsayılan olarak **mock veri modunda** (`NEXT_PUBLIC_USE_MOCK_DATA=true`)
açılır — Supabase kurmadan `http://localhost:3000` üzerinden tüm ekranları
gezebilirsiniz. Demo girişi: giriş sayfasında herhangi bir e-posta/şifre ile
"Giriş Yap" butonuna basmanız yeterlidir (varsayılan kullanıcı: Hakan Demir,
Şantiye Şefi).

## Supabase Kurulumu

1. [supabase.com](https://supabase.com) üzerinde yeni bir proje oluşturun.
2. Proje ayarlarından **Project URL** ve **anon public key** değerlerini alın,
   `.env.local` dosyasına yazın:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=xxxxx
   NEXT_PUBLIC_USE_MOCK_DATA=false
   ```
3. **Service Role Key**'i (Settings → API) `.env.local`'e ekleyin (yalnızca
   server-side admin işlemleri için kullanılır, asla client'a expose edilmez):
   ```
   SUPABASE_SERVICE_ROLE_KEY=xxxxx
   ```
4. Supabase SQL Editor'de aşağıdaki dosyaları **sırasıyla** çalıştırın:
   1. `supabase/schema.sql` — tablolar, enum'lar, trigger'lar, RPC fonksiyonları
   2. `supabase/rls.sql` — Row Level Security politikaları
5. Supabase Authentication ayarlarında e-posta doğrulamasını ihtiyacınıza göre
   yapılandırın (Confirm email açık/kapalı).
6. `npm run dev` ile uygulamayı başlatın. İlk kayıt olacak kullanıcı otomatik
   olarak **Şantiye Şefi** olur (bkz. aşağıdaki "Auth ve Roller" bölümü).

## Auth ve Roller

- **Şantiye Şefi (`site_manager`)**: Sisteme kayıt olan ilk kullanıcı otomatik
  bu role ve `approved` durumuna atanır (bkz. `schema.sql` içindeki
  `handle_new_user()` trigger fonksiyonu). Bu atama, eşzamanlı kayıt
  isteklerinde çift Şantiye Şefi oluşmasını engellemek için hem bir
  **advisory lock** hem de veritabanı seviyesinde bir **partial unique index**
  ile korunur. Sistemde her zaman yalnızca bir Şantiye Şefi bulunur.
- **Şirket Görevlisi (`company_officer`)**: Varsayılan olarak tüm operasyonel
  modülleri görüntüleyebilir, hiçbir kayıt üzerinde değişiklik yapamaz. Şantiye
  Şefi, Kullanıcılar → [kullanıcı] → Yetkiler ekranından tek tek işlem izni
  verebilir/kaldırabilir.
- **Muhasebe (`accounting`)**: Varsayılan olarak yalnızca Personel ve Puantaj
  modüllerini görüntüleyebilir. Diğer modüller sidebar'da görünmez.

Yeni kayıt olan kullanıcılar `approval_status = pending` durumunda oluşturulur
ve Şantiye Şefi onayı bekler ("Onay Bekleniyor" ekranı). Onay sırasında
Şantiye Şefi role (Şirket Görevlisi / Muhasebe) atar.

### Yetki Modeli

Efektif yetki şu formülle hesaplanır (bkz. `src/lib/permissions/index.ts`):

```
efektif_yetki = ROL_VARSAYILANLARI + KULLANICI_ÖZEL_YETKİLERİ(allow/deny)
```

Bu mantık üç katmanda da uygulanır:
1. **UI** — `PermissionGate` bileşeni ve `useAuth().can()` hook'u
2. **Servis katmanı** — her CRUD çağrısı öncesi (gerçek Supabase modunda ek olarak)
3. **Supabase RLS** — `supabase/rls.sql` içindeki `has_permission()` fonksiyonu

UI'da butonu gizlemek tek başına güvenlik sağlamadığı için üçüncü katman
(RLS) production için zorunludur.

## Mock Data Modu

`NEXT_PUBLIC_USE_MOCK_DATA=true` iken:
- Tüm servisler (`src/services/*.ts`) `src/lib/mock/store.ts` içindeki
  bellek-içi (in-memory) veriyle çalışır.
- Sayfa yenilendiğinde değişiklikler sıfırlanır — bu, demo/geliştirme için
  kasıtlı bir davranıştır.
- Supabase client'larına hiç istek gitmez, bu yüzden Supabase kurmadan
  uygulamanın tamamı gezilebilir.

`NEXT_PUBLIC_USE_MOCK_DATA=false` yapıldığında aynı servis fonksiyonları
otomatik olarak gerçek Supabase sorgularına yönlenir — sayfa/bileşen
kodlarında hiçbir değişiklik gerekmez.

## Production'a Geçerken Yapılacaklar

- [ ] `supabase/rls.sql` içindeki politikaları kendi iş akışlarınıza göre
      gözden geçirin ve her rol/permission kombinasyonunu test edin.
- [ ] `SUPABASE_SERVICE_ROLE_KEY`'in yalnızca güvenli sunucu ortamında
      (Vercel env vars vb.) tanımlı olduğundan emin olun.
- [ ] Supabase Storage kurup profil fotoğrafı yüklemeyi aktif edin
      (`profiles.avatar_url` alanı hazır, yükleme UI'ı eklenmeli).
- [ ] Raporlar modülüne gerçek Excel/PDF export entegrasyonu ekleyin.
- [ ] `activity_logs` tablosuna yazan trigger'lar veya servis katmanı
      kancaları (hooks) ekleyerek denetim izini tamamlayın.
- [ ] E-posta bildirimleri (yeni kayıt, onay, kritik stok vb.) için Supabase
      Edge Functions veya üçüncü parti bir servis entegre edin.
- [ ] Yük testleri ve gerçek veriyle performans/index doğrulaması yapın.

## Klasör Yapısı

```
src/
  app/
    (auth)/          Giriş, kayıt, onay bekleniyor sayfaları
    (app)/            Uygulama içi tüm modül sayfaları (AppShell ile sarmalı)
    api/admin/        Server-side admin route placeholder'ları
  components/
    ui/               shadcn/ui bazlı temel bileşenler
    layout/           Sidebar, header, app shell
    shared/           PageHeader, EmptyState, ConfirmDialog, PermissionGate...
  modules/            Modül bazlı form/bileşen/şema dosyaları
  lib/
    supabase/         Browser / server / admin client'lar
    permissions/       hasPermission() merkezi helper'ı
    mock/             Mock seed data + in-memory store
  services/           Her modül için mock/Supabase switch'li CRUD servisleri
  types/              Domain ve auth tipleri
supabase/
  schema.sql          Tablolar, enum'lar, trigger'lar, RPC fonksiyonları
  rls.sql             Row Level Security politikaları
```

## Bilinen Sınırlamalar (V1)

- Raporlar modülündeki "Dışa Aktar" butonları şu an placeholder'dır.
- Profil fotoğrafı yükleme UI'ı henüz eklenmemiştir (Storage altyapısı hazır).
- Mock modda değişiklikler kalıcı değildir (sayfa yenilenince sıfırlanır).

Sorularınız veya geliştirme talepleriniz için proje sahibine ulaşın.
