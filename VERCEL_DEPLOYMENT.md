# Panduan Deployment Fullstack Dapoer Cia ke Vercel

Dokumen ini menjelaskan langkah lengkap untuk men-deploy repository fullstack Dapoer Cia ke **dua Vercel Projects terpisah** dari **satu repository GitHub**, dengan **PostgreSQL eksternal**.

> **Scope Deployment:** Hanya `frontend` (Next.js 16) dan `backend` (Express.js via Vercel Functions). AI Engine (FastAPI) dan Telegram Bot berada di luar scope deployment ini.

---

## Arsitektur Deployment

| Komponen | Vercel Project | Root Directory | Framework Preset | Akses Database |
| :--- | :--- | :--- | :--- | :---: |
| Frontend | `dapoer-cia-frontend` (contoh) | `frontend` | Next.js | Tidak |
| Backend | `dapoer-cia-backend` (contoh) | `backend` | Express (Vercel Functions) | Ya (satu-satunya) |
| Database | PostgreSQL Eksternal (Neon / Supabase / Railway / Render / Aiven) | — | PostgreSQL 14+ | — |

---

## 1. Membuat Vercel Project Backend (Deploy Lebih Dulu)

Disarankan membuat Project **Backend** terlebih dahulu agar URL production backend tersedia untuk diisikan ke environment variable `NEXT_PUBLIC_API_URL` pada Project Frontend.

1. Masuk ke [Vercel Dashboard](https://vercel.com/dashboard) → klik **Add New...** → **Project**.
2. Pilih repository GitHub fullstack ini → klik **Import**.
3. Isi konfigurasi berikut:
   - **Project Name:** misalnya `dapoer-cia-backend`.
   - **Root Directory:** klik **Edit** → pilih `backend`.
   - **Framework Preset:** pilih **Express** (Vercel mengenali `backend/src/app.js` sebagai zero-config entry point tanpa perlu `vercel.json`).
   - **Node.js Version:** `20.x` atau `22.x` (`package.json` menetapkan `engines.node >= 20.0.0`).
4. **Build & Output Settings (Backend):**
   - **Build Command:** biarkan kosong / default (tidak ada tahap build).
   - **Output Directory:** biarkan kosong / default.
   - **Install Command:** `npm install` (default).
5. Tambahkan **Environment Variables** backend (lihat Bagian 5).
   - *Catatan:* Untuk deploy pertama sebelum domain frontend diketahui, isi sementara `FRONTEND_URL` dengan URL target frontend (mis. `https://dapoer-cia-frontend.vercel.app`), lalu perbarui dan redeploy setelah URL final frontend terbentuk.
6. Klik **Deploy** dan catat domain production backend, misalnya:
   `https://dapoer-cia-backend.vercel.app`

---

## 2. Membuat Vercel Project Frontend

1. Kembali ke Vercel Dashboard → klik **Add New...** → **Project**.
2. Pilih **repository GitHub yang sama** → klik **Import**.
3. Isi konfigurasi berikut:
   - **Project Name:** misalnya `dapoer-cia-frontend`.
   - **Root Directory:** klik **Edit** → pilih `frontend`.
   - **Framework Preset:** **Next.js** (terdeteksi otomatis).
   - **Node.js Version:** `20.x` atau `22.x`.
4. **Build & Output Settings (Frontend):**
   - **Build Command:** `npm run build`
   - **Output Directory:** default Next.js (`.next`, biarkan kosong/default).
   - **Install Command:** `npm install` (default).
5. Tambahkan **Environment Variables** frontend (lihat Bagian 5), khususnya:
   - `NEXT_PUBLIC_API_URL=https://dapoer-cia-backend.vercel.app/api/v1`
6. Klik **Deploy** dan catat domain production frontend, misalnya:
   `https://dapoer-cia-frontend.vercel.app`
7. **Penting:** Pastikan `FRONTEND_URL` pada Project Backend sudah persis sama dengan domain production frontend (tanpa trailing slash), lalu lakukan **Redeploy** pada Backend jika baru saja diperbarui.

---

## 3. Root Directory Masing-Masing

- **Frontend Project:** `frontend`
- **Backend Project:** `backend`

Jangan menggabungkan kedua project menjadi satu deployment atau mengarahkan Root Directory ke root repository.

---

## 4. Build Configuration Ringkas

| Setting | Frontend (`frontend`) | Backend (`backend`) |
| :--- | :--- | :--- |
| Framework | Next.js (`16.4.6`) | Express (`5.3.0`) via Vercel Functions |
| Entry Point | Next.js App Router (`src/app`) | `src/app.js` (`package.json` `"main": "src/app.js"`) |
| Build Command | `npm run build` | Default / kosong |
| Output Directory | Default (`.next`) | Default / kosong |
| `vercel.json` | Tidak diperlukan | Tidak diperlukan |

---

## 5. Environment Variables

> **Aturan Keamanan:**
> - Jangan pernah menaruh secret backend (`DATABASE_URL`, `JWT_SECRET`, `AI_SERVICE_API_KEY`, dll.) di Project Frontend.
> - Jangan pernah commit file `.env` lokal ke Git. Gunakan `.env.example` yang hanya berisi placeholder.

### 5.1 Frontend (`frontend`)

| Variabel | Wajib | Contoh Nilai Production | Keterangan |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | **Ya** | `https://dapoer-cia-backend.vercel.app/api/v1` | Base URL API backend (tanpa trailing slash). Di production, frontend **tidak** akan fallback ke `localhost`. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Opsional | `6281234567890` | Nomor WhatsApp untuk tombol pemesanan di landing page. |
| `NEXT_PUBLIC_WHATSAPP_DISPLAY` | Opsional | `0812 - 3456 - 7890` | Teks nomor WhatsApp di footer. |
| `NEXT_PUBLIC_PHONE_DISPLAY` | Opsional | `(021) 889 - 0011` | Teks nomor telepon di footer. |
| `NEXT_PUBLIC_PHONE_NUMBER` | Opsional | `+62218890011` | Link `tel:` pada footer. |
| `NEXT_PUBLIC_FACEBOOK_URL` | Opsional | `https://facebook.com/...` | Link media sosial footer. |
| `NEXT_PUBLIC_TWITTER_URL` | Opsional | `https://twitter.com/...` | Link media sosial footer. |
| `NEXT_PUBLIC_INSTAGRAM_URL` | Opsional | `https://instagram.com/...` | Link media sosial footer. |

### 5.2 Backend (`backend`)

| Variabel | Wajib | Default | Keterangan |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | **Ya** | `development` | Wajib `production` di Vercel Production. |
| `FRONTEND_URL` | **Ya** | — | URL origin frontend production (contoh: `https://dapoer-cia-frontend.vercel.app`, tanpa trailing slash). Ditolak jika `localhost` saat `NODE_ENV=production`. |
| `DATABASE_URL` | **Ya*** | — | Connection string PostgreSQL eksternal (contoh: `postgresql://user:pass@host:5432/dbname?sslmode=require`). *Alternatif: isi `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` secara terpisah. |
| `JWT_SECRET` | **Ya** | — | Secret acak minimal 32 karakter (generate via `openssl rand -hex 32`). |
| `JWT_EXPIRES_IN` | Opsional | `1d` | Masa berlaku JWT sesi admin. |
| `JWT_COOKIE_NAME` | Opsional | `dc_admin_token` | Nama cookie `HttpOnly` untuk sesi admin. |
| `BCRYPT_SALT_ROUNDS` | Opsional | `12` | Cost factor bcrypt (10–15). |
| `CORS_ALLOWED_ORIGINS` | Opsional | — | Daftar origin tambahan dipisahkan koma (mis. preview domain atau custom domain). |
| `COOKIE_SAME_SITE` | Opsional | `none` (prod) / `lax` (dev) | Gunakan `none` untuk dua domain `*.vercel.app` terpisah. |
| `DB_SSL` | Opsional | Auto (`true` di prod non-localhost) | Nilai: `true`, `false`, `require`, `no-verify`. |
| `DB_SSL_REJECT_UNAUTHORIZED` | Opsional | `true` | Set `false` hanya jika provider PostgreSQL menggunakan self-signed CA. |
| `DB_POOL_MAX` | Opsional | `3` (Vercel) / `10` (lokal) | Batas koneksi pool per instance serverless. |
| `DB_IDLE_TIMEOUT_MS` | Opsional | `10000` (Vercel) / `30000` (lokal) | Waktu tutup koneksi idle (ms). |
| `DB_CONNECTION_TIMEOUT_MS` | Opsional | `10000` (prod) / `5000` (dev) | Batas timeout saat membuka koneksi DB (ms). |
| `PRICE_WARNING_THRESHOLD_PCT` | Opsional | `15` | Ambang peringatan deviasi harga pembelian (±%). |
| `PURCHASE_DRAFT_TTL_MINUTES` | Opsional | `60` | Masa kedaluwarsa draft pembelian (menit). |
| `PRODUCTION_FIXED_LABOR_COST` | Opsional | `0` | Biaya tetap tenaga kerja per estimasi produksi. |
| `PRODUCTION_FIXED_TRANSPORT_COST` | Opsional | `0` | Biaya tetap transportasi per estimasi produksi. |
| `PORT` | Tidak diperlukan di Vercel | `5000` | Hanya dipakai saat startup lokal (`npm run dev` / `npm start`). |
| `AI_SERVICE_URL` | Opsional (Kosongkan) | — | Di luar scope deployment ini. Kosongkan jika AI Engine belum tersedia. |
| `AI_SERVICE_API_KEY` | Opsional (Kosongkan) | — | API key internal ke AI Engine. |
| `AI_SERVICE_TIMEOUT_MS` | Opsional | `30000` | Timeout panggilan ke AI Engine (1000–120000 ms). |
| `TELEGRAM_WEBHOOK_SECRET` | Opsional (Kosongkan) | — | Secret minimal 16 karakter untuk integrasi Telegram Bot eksternal. |
| `TELEGRAM_BOT_ADMIN_ID` | Opsional (Kosongkan) | — | UUID admin di `pengguna_admin` untuk request service-to-service Telegram. |

---

## 6. PostgreSQL Production Setup

1. Buat database PostgreSQL 14+ pada provider pilihan Anda (disarankan **Neon** atau **Supabase** dengan connection pooler / PgBouncer untuk serverless Vercel).
2. Pastikan ekstensi/fungsi `gen_random_uuid()` tersedia (bawaan PostgreSQL 13+).
3. Salin **Pooled Connection String** (untuk runtime Vercel) ke `DATABASE_URL` pada Vercel Backend Project.
   - Contoh: `postgresql://user:password@ep-xxx-pooler.region.aws.neon.tech/dapoer_cia?sslmode=require`
4. **SSL:** Secara otomatis aktif saat `NODE_ENV=production` pada host non-localhost atau saat `DATABASE_URL` memiliki `sslmode`. Jika provider menggunakan sertifikat self-signed, set `DB_SSL_REJECT_UNAUTHORIZED=false` atau `DB_SSL=no-verify`.
5. **Serverless Connection Pooling:** Saat berjalan di Vercel (`VERCEL=1`), `pg.Pool` otomatis dikonfigurasi aman untuk konkurensi serverless:
   - `max: 3` koneksi per instance (mencegah kehabisan slot koneksi saat traffic paralel).
   - `idleTimeoutMillis: 10000` ms.
   - `connectionTimeoutMillis: 10000` ms.
   - `allowExitOnIdle: true`.
   - Pool di-cache sebagai singleton pada `globalThis` untuk mencegah kebocoran koneksi.

---

## 7. CORS dan Cookie Configuration

Dua Vercel Projects (`https://frontend.vercel.app` dan `https://backend.vercel.app`) dianggap **cross-site** oleh browser karena `.vercel.app` terdaftar di Public Suffix List.

Konfigurasi yang telah disiapkan di backend:
- `app.set("trust proxy", 1)` aktif di production/Vercel.
- **CORS:** Hanya mengizinkan origin dari `FRONTEND_URL` (dan `CORS_ALLOWED_ORIGINS` jika diisi) dengan `credentials: true`. Origin tidak dikenal tidak diberi header `Access-Control-Allow-Origin` dan ditolak dengan HTTP `403` pada request mutasi (`POST`, `PUT`, `PATCH`, `DELETE`).
- **Cookie JWT (`dc_admin_token`):**
  - `HttpOnly: true`
  - `Secure: true` (wajib HTTPS di production)
  - `SameSite: "none"` (default di production agar cookie terkirim antar domain `*.vercel.app`)
  - `Path: "/"`
- **Frontend Fetch:** Semua permintaan di `frontend/src/lib/api.js` mengirim `credentials: "include"`.

---

## 8. Migration & Initial Admin Procedure

> **PENTING:** Migration **tidak pernah** dijalankan otomatis saat startup server atau saat Vercel Function dipanggil. Jalankan migration secara eksplisit dari mesin lokal/CI menggunakan koneksi langsung (Direct Connection String) ke PostgreSQL production.

### 8.1 Backup Database Sebelum Migration

```bash
pg_dump "$DATABASE_URL" -F c -b -v -f "backup_dapoer_cia_$(date +%Y%m%d_%H%M%S).dump"
```

### 8.2 Daftar Migration yang Perlu Diterapkan (Urut `001` – `019`)

Seluruh file berada di `backend/src/database/migrations/` dan dicatat otomatis pada tabel `schema_migrations`:

1. `001_create_pengguna_admin.sql`
2. `002_create_bahan_baku.sql`
3. `003_create_satuan_bahan.sql`
4. `004_create_produk.sql`
5. `005_create_resep.sql`
6. `006_create_detail_resep.sql`
7. `007_create_pencatatan_pembelian.sql`
8. `008_create_detail_pembelian.sql`
9. `009_create_estimasi_produksi.sql`
10. `010_create_batch_produksi.sql`
11. `011_create_mutasi_persediaan.sql`
12. `012_create_catatan_penjualan.sql`
13. `013_create_biaya_operasional.sql`
14. `014_create_draft_pembelian.sql`
15. `015_enhance_produksi_dan_persediaan_constraints.sql`
16. `016_enhance_penjualan_dan_biaya_operasional.sql`
17. `017_create_alias_bahan_baku.sql`
18. `018_add_draft_idempotency_and_unique_purchase_mutation.sql`
19. `019_add_konversi_tervalidasi_to_satuan_bahan.sql`

### 8.3 Menjalankan Migration

Dari folder `backend/`:

```bash
# PowerShell
$env:DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DB_NAME?sslmode=require"
$env:JWT_SECRET="placeholder_minimal_32_karakter_untuk_cli_saja"
$env:NODE_ENV="production"
$env:FRONTEND_URL="https://dapoer-cia-frontend.vercel.app"
npm run db:migrate
```

### 8.4 Provisioning Akun Admin Awal (Hanya Sekali pada Database Baru)

```bash
# PowerShell (setelah db:migrate selesai)
$env:ADMIN_NAME="Ibu Eka Rahayu"
$env:ADMIN_EMAIL="admin@dapoercia.id"
$env:ADMIN_INITIAL_PASSWORD="GantiDenganPasswordKuat123!"
npm run db:seed:admin
```

Script `db:seed:admin` bersifat idempotent — jika admin sudah ada, kredensial existing tidak akan ditimpa.

---

## 9. Fitur yang Belum Aktif (Di Luar Scope Deployment)

Karena **AI Engine (FastAPI)** dan **Telegram Bot** belum di-deploy dalam scope ini (`AI_SERVICE_URL` dan `TELEGRAM_WEBHOOK_SECRET` dikosongkan):

| Fitur | Endpoint Terkait | Perilaku Saat Ini |
| :--- | :--- | :--- |
| Ekstraksi teks bebas pembelian via AI | `POST /api/v1/pembelian/draft` (tanpa array `items`) | Mengembalikan HTTP `503` terkontrol: *"Provider ekstraksi AI belum terhubung. Sertakan array items terstruktur atau konfigurasi AI_SERVICE_URL."* |
| Pencatatan pembelian via rekaman suara (STT) | `POST /api/v1/pembelian/draft/voice` | Mengembalikan HTTP `503` terkontrol: *"Layanan speech-to-text untuk upload audio belum terhubung."* |
| Integrasi webhook Telegram Bot | `/api/v1/pembelian/draft*` via header `x-telegram-bot-api-secret-token` | Mengembalikan HTTP `401` / `503` hingga `TELEGRAM_WEBHOOK_SECRET` dan `TELEGRAM_BOT_ADMIN_ID` dikonfigurasi. |

**Seluruh fitur lainnya tetap berfungsi penuh:**
- Landing page & pemesanan WhatsApp
- Login/Logout Admin & proteksi sesi JWT cookie
- Dashboard ringkasan, grafik, transaksi terbaru
- Master Data: Satuan, Bahan Baku, Produk, Resep & Komposisi
- Pencatatan Pembelian terstruktur (manual via web dengan array `items`), Draft & Konfirmasi
- Estimasi Produksi & Batch Produksi
- Persediaan & Mutasi Stok
- Pencatatan Penjualan & Biaya Operasional
- Laporan Keuangan & Export CSV

---

## 10. Cara Menguji Deployment

Setelah kedua project aktif di Vercel:

1. **Liveness Backend:**
   ```bash
   curl -i https://dapoer-cia-backend.vercel.app/api/v1/health
   ```
   Harus mengembalikan HTTP `200` dengan `"success": true`.

2. **Konektivitas PostgreSQL:**
   ```bash
   curl -i https://dapoer-cia-backend.vercel.app/api/v1/health/db
   ```
   Harus mengembalikan HTTP `200` dengan `"message": "PostgreSQL connection successful"`.

3. **Verifikasi CORS:**
   ```bash
   curl -i -X OPTIONS https://dapoer-cia-backend.vercel.app/api/v1/auth/login \
     -H "Origin: https://dapoer-cia-frontend.vercel.app" \
     -H "Access-Control-Request-Method: POST"
   ```
   Pastikan header `Access-Control-Allow-Origin: https://dapoer-cia-frontend.vercel.app` dan `Access-Control-Allow-Credentials: true` muncul. Ulangi dengan `Origin: https://evil.example.com` dan pastikan header CORS **tidak** muncul.

4. **End-to-End Frontend & Cookie:**
   - Buka `https://dapoer-cia-frontend.vercel.app/login`.
   - Login menggunakan akun admin yang telah di-seed.
   - Buka DevTools → Network → cek response `POST /api/v1/auth/login` memiliki `Set-Cookie` dengan `HttpOnly; Secure; SameSite=None`.
   - Refresh halaman `/dashboard` dan pastikan sesi tetap aktif (`GET /api/v1/auth/me` → `200`).
   - Cek halaman `/dashboard/settings` untuk melihat status koneksi Backend dan PostgreSQL.
   - Klik Logout dan pastikan redirect ke `/login` dan cookie terhapus.

---

## 11. Cara Rollback Aplikasi

### 11.1 Rollback Aplikasi di Vercel (Instant Rollback)
1. Buka Vercel Dashboard → pilih Project yang bermasalah (`dapoer-cia-frontend` atau `dapoer-cia-backend`).
2. Masuk ke tab **Deployments**.
3. Temukan deployment production stabil sebelumnya → klik menu `...` → pilih **Instant Rollback** (atau **Promote to Production**).
4. Verifikasi kembali menggunakan langkah pada Bagian 10.

### 11.2 Rollback Database (Jika Terkait Migration)
- **Jangan** menjalankan `DROP TABLE` atau reset data pada database production.
- Jika migration gagal saat dijalankan, `migrationRunner.js` otomatis melakukan `ROLLBACK` transaksi untuk file tersebut.
- Jika terjadi insiden pasca-deploy yang memerlukan pemulihan data, pulihkan file backup `pg_dump` (Bagian 8.1) ke database terpisah terlebih dahulu, verifikasi integritas data, lalu perbarui `DATABASE_URL` di Vercel Backend dan lakukan redeploy.
