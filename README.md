# Şantiye Yönetim ve Operasyon Takip Sistemi

Cloudflare Workers üzerinde çalışan, D1 veritabanı kullanan Next.js şantiye yönetim paneli.

## Teknoloji

- Next.js 15 ve TypeScript
- OpenNext Cloudflare adaptörü
- Cloudflare Workers
- Cloudflare D1 (SQLite)
- Uygulama içi PBKDF2 parola ve HTTP-only cookie oturumu
- Tailwind CSS ve shadcn/ui

## Yerel kurulum

```powershell
npm install
npm run cf:types
npm run db:migrate:local
npm run dev
```

Cloudflare çalışma ortamını yerelde sınamak için:

```powershell
npm run preview
```

## Cloudflare kurulumu

1. D1 veritabanını oluşturun:

   ```powershell
   npx wrangler d1 create santiye-yonetim
   ```

2. Komutun döndürdüğü `database_id` değerini `wrangler.jsonc` içindeki geçici değerle değiştirin.
3. D1 şemasını uygulayın:

   ```powershell
   npm run db:migrate:remote
   ```

4. Uygulamayı dağıtın:

   ```powershell
   npm run deploy
   ```

## Push ile otomatik yayın

`.github/workflows/deploy-cloudflare.yml` iş akışı `main` dalına yapılan her
push sonrasında Ubuntu üzerinde tip kontrolü, uzak D1 migrationları ve Worker
deploy işlemini sırasıyla çalıştırır.

GitHub deposunda `Settings > Secrets and variables > Actions` bölümüne şu iki
repository secret eklenmelidir:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`

Token yalnızca ilgili Cloudflare hesabıyla sınırlandırılmalı; Workers Scripts ve
D1 düzenleme izinlerine sahip olmalıdır.

## Veri mimarisi

İşletme kayıtları D1 içindeki `app_records` tablosunda tablo adı + UUID + doğrulanmış JSON olarak saklanır. Kullanıcılar ve oturumlar ayrı, indeksli D1 tablolarındadır. Bu yaklaşım mevcut modül sözleşmelerini korurken PostgreSQL RPC bağımlılığını kaldırır.

İkili dosyalar veritabanında tutulmaz. Profil görseli yükleme kullanılacaksa Wrangler yapılandırmasına R2 binding’i eklenmelidir.

## Güvenlik

- Parolalar PBKDF2-SHA256 ile 210.000 iterasyonda, kullanıcıya özel salt ile saklanır.
- Oturum belirteçlerinin yalnızca SHA-256 özeti D1’e yazılır.
- Oturum cookie’si HTTP-only, SameSite=Lax ve üretimde Secure’dur.
- Cloudflare binding’leri doğrudan kullanılır; API anahtarı kaynak koda yazılmaz.
- Üretim migrationundan önce D1 Time Travel/yedek politikanızı doğrulayın.
