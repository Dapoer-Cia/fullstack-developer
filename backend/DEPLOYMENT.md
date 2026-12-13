# Panduan Deployment Production — Dapoer Cia Backend

Dokumen ini menjelaskan prasyarat, konfigurasi environment, prosedur backup, migration, pengujian, startup production, integrasi eksternal, serta prosedur rollback aman untuk backend Dapoer Cia.

---

## 1. Prasyarat Runtime

- **Node.js:** v20 LTS atau lebih baru (menggunakan ES Modules, native `fetch`, `FormData`, `Blob`, dan `node:test`).
- **PostgreSQL:** v14 atau lebih baru dengan dukungan `gen_random_uuid()`.
- **Network / Docker:** Backend mengikat alamat `HOST=0.0.0.0` secara default agar dapat diakses oleh reverse proxy, container Docker, maupun layanan lain dalam jaringan internal.

---

## 2. Environment Variables

Salin `backend/.env.example` menjadi `backend/.env` (atau suntikkan via secret manager / Docker environment). **Jangan pernah menyimpan secret asli ke Git.**

| Variabel | Wajib | Default | Keterangan |
| :--- | :---: | :--- | :--- |
| `HOST` | Tidak | `0.0.0.0` | Alamat bind HTTP server (kompatibel Docker). |
| `PORT` | Tidak | `5000` | Port HTTP backend. |
| `NODE_ENV` | Ya (Prod) | `development` | Set `production` di server produksi. |
| `FRONTEND_URL` | Ya (Prod) | `http://localhost:3000` (dev) | Origin frontend resmi untuk CORS & CSRF Origin protection. Ditolak jika menunjuk `localhost` saat `NODE_ENV=production`. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Ya | `DB_PORT=5432` | Kredensial koneksi PostgreSQL (`pg.Pool`, `max: 10`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`). |
| `JWT_SECRET` | Ya | - | Minimal 32 karakter acak untuk penandatanganan JWT admin. |
| `JWT_EXPIRES_IN` | Tidak | `1d` | Masa berlaku token sesi admin. |
| `JWT_COOKIE_NAME` | Tidak | `dc_admin_token` | Nama cookie `HttpOnly` admin. |
| `BCRYPT_SALT_ROUNDS` | Tidak | `12` | Cost factor bcrypt (10–15). |
| `PRICE_WARNING_THRESHOLD_PCT` | Tidak | `15` | Ambang peringatan deviasi harga pembelian (±%). |
| `PURCHASE_DRAFT_TTL_MINUTES` | Tidak | `60` | Masa kedaluwarsa draft pembelian (menit). |
| `PRODUCTION_FIXED_LABOR_COST` | Tidak | `0` | Biaya tetap tenaga kerja per estimasi produksi (opsional). |
| `PRODUCTION_FIXED_TRANSPORT_COST` | Tidak | `0` | Biaya tetap transportasi per estimasi produksi (opsional). |
| `AI_SERVICE_URL` | Opsional | - | Base URL layanan FastAPI AI Service (mis. `http://ai-service:8000`). |
| `AI_SERVICE_API_KEY` | Opsional | - | API key internal header `X-API-Key` ke AI Service. |
| `AI_SERVICE_TIMEOUT_MS` | Tidak | `30000` | Timeout panggilan ke AI Service (1000–120000 ms). |
| `TELEGRAM_WEBHOOK_SECRET` | Opsional | - | Secret minimal 16 karakter untuk header `x-telegram-bot-api-secret-token` (diverifikasi dengan `crypto.timingSafeEqual`). |
| `TELEGRAM_BOT_ADMIN_ID` | Opsional | - | UUID admin aktif di tabel `pengguna_admin` yang dipetakan untuk request service-to-service Telegram. |

---

## 3. Konfigurasi PostgreSQL

- Pastikan database target sudah dibuat dan role aplikasi memiliki hak `CREATE`, `SELECT`, `INSERT`, `UPDATE`, `DELETE` pada schema `public`.
- Jangan menjalankan script seed atau pengujian otomatis terhadap database production.

---

## 4. Prosedur Backup Database (Wajib Sebelum Migration)

Selalu lakukan backup penuh sebelum menerapkan migration baru:

```bash
pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -F c -b -v -f "backup_dapoer_cia_$(date +%Y%m%d_%H%M%S).dump" "$DB_NAME"
```

---

## 5. Menjalankan Migration

Migration dijalankan secara eksplisit (tidak pernah otomatis saat `npm start`):

```bash
cd backend
npm run db:migrate
```

**Catatan keamanan Migration 018 & 019:**
- Migration `018` memeriksa duplikasi historis `idempotency_key` pada `draft_pembelian` dan duplikasi `masuk_pembelian` per `detail_pembelian_id` pada `mutasi_persediaan`. Jika ditemukan konflik, migration akan **berhenti otomatis (`ROLLBACK`)** tanpa menghapus data apa pun.
- Migration `019` menambahkan `konversi_tervalidasi` dan melakukan backfill eksplisit terhadap konversi 1:1 antar satuan yang tidak kompatibel.

---

## 6. Menjalankan Test pada Database Terisolasi

Seluruh test suite berjalan serial (`--test-concurrency=1`) dan wajib diarahkan ke database test terisolasi (mis. `dapoer_cia_test`), **bukan** database development atau production:

```bash
cd backend
DB_NAME=dapoer_cia_test npm run db:migrate
DB_NAME=dapoer_cia_test npm test
```

---

## 7. Menjalankan Backend Production

```bash
cd backend
NODE_ENV=production npm start
```

Backend menangani sinyal `SIGINT` dan `SIGTERM` secara graceful (menutup HTTP server terlebih dahulu lalu menutup koneksi `pg.Pool`).

---

## 8. Health Check

- **Liveness:** `GET /api/v1/health` → HTTP `200` (`success: true`)
- **Database Readiness:** `GET /api/v1/health/db` → HTTP `200` (`PostgreSQL connection successful`) atau `503` jika PostgreSQL tidak dapat dijangkau.

---

## 9. Integrasi AI Service (FastAPI)

- Backend berkomunikasi dengan AI Service melalui `backend/src/modules/pembelian/services/aiProvider.js`:
  - Ekstraksi teks: `POST ${AI_SERVICE_URL}/api/v1/backend/extract-purchase`
  - Transkripsi suara: `POST ${AI_SERVICE_URL}/api/v1/backend/transcribe` (diteruskan dari `POST /api/v1/pembelian/draft/voice`, maks 15 MB)
- `AI_SERVICE_API_KEY` hanya disimpan di backend dan tidak pernah dikirim ke browser.

---

## 10. Integrasi Telegram Bot

- Telegram Bot mengirim header `x-telegram-bot-api-secret-token` yang cocok dengan `TELEGRAM_WEBHOOK_SECRET` serta opsional `Idempotency-Key` pada `POST /api/v1/pembelian/draft` dan `POST /api/v1/pembelian/draft/voice`.
- Autentikasi service-to-service Telegram dibatasi **hanya** pada endpoint draft pembelian (`/api/v1/pembelian/draft*`) dan ditolak (`401`) pada seluruh endpoint admin lainnya.

---

## 11. Prosedur Rollback Aplikasi & Migration

1. **Rollback Aplikasi:** Kembalikan image/release container atau commit aplikasi ke versi stabil sebelumnya lalu restart service (`NODE_ENV=production npm start`).
2. **Rollback Database:** **Jangan** menjalankan `DROP TABLE` atau rollback schema otomatis pada database production yang telah menerima transaksi baru. Jika migration gagal di tengah jalan, PostgreSQL transaction pada migration runner otomatis melakukan rollback untuk file tersebut. Jika terjadi insiden pasca-deploy, pulihkan dari file backup `pg_dump` yang dibuat pada langkah 4 ke instance terpisah terlebih dahulu, verifikasi integritas data, baru lakukan cutover.
