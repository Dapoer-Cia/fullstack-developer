-- 1. Enhance catatan_penjualan for status lifecycle, product/admin FK, idempotency code, and HPP snapshot
ALTER TABLE catatan_penjualan
  ADD COLUMN produk_id UUID,
  ADD COLUMN pengguna_admin_id UUID,
  ADD COLUMN grup_transaksi_id UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN kode_transaksi VARCHAR(60),
  ADD COLUMN nama_pelanggan VARCHAR(150),
  ADD COLUMN metode_pembayaran VARCHAR(50),
  ADD COLUMN hpp_per_unit NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN total_hpp_bahan NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN status VARCHAR(30) NOT NULL DEFAULT 'selesai',
  ADD COLUMN dibatalkan_pada TIMESTAMPTZ,
  ADD COLUMN alasan_pembatalan TEXT;

UPDATE catatan_penjualan cp
SET produk_id = bp.produk_id,
    pengguna_admin_id = COALESCE(cp.pengguna_admin_id, bp.pengguna_admin_id),
    kode_transaksi = COALESCE(
      cp.kode_transaksi,
      'TRX-MIG-' || UPPER(SUBSTRING(REPLACE(cp.id::text, '-', ''), 1, 10))
    )
FROM batch_produksi bp
WHERE bp.id = cp.batch_produksi_id;

ALTER TABLE catatan_penjualan
  ALTER COLUMN produk_id SET NOT NULL,
  ALTER COLUMN pengguna_admin_id SET NOT NULL,
  ALTER COLUMN kode_transaksi SET NOT NULL,
  ADD CONSTRAINT fk_catatan_penjualan_produk
    FOREIGN KEY (produk_id)
    REFERENCES produk (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  ADD CONSTRAINT fk_catatan_penjualan_pengguna_admin
    FOREIGN KEY (pengguna_admin_id)
    REFERENCES pengguna_admin (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  ADD CONSTRAINT uq_catatan_penjualan_kode_transaksi
    UNIQUE (kode_transaksi),
  ADD CONSTRAINT chk_catatan_penjualan_kode_tidak_kosong
    CHECK (btrim(kode_transaksi) <> ''),
  ADD CONSTRAINT chk_catatan_penjualan_harga_positif
    CHECK (harga_satuan > 0),
  ADD CONSTRAINT chk_catatan_penjualan_total_positif
    CHECK (total_penjualan > 0),
  ADD CONSTRAINT chk_catatan_penjualan_hpp_nonnegatif
    CHECK (hpp_per_unit >= 0 AND total_hpp_bahan >= 0),
  ADD CONSTRAINT chk_catatan_penjualan_metode_pembayaran
    CHECK (
      metode_pembayaran IS NULL
      OR metode_pembayaran IN ('tunai', 'transfer', 'qris', 'cod', 'lainnya')
    ),
  ADD CONSTRAINT chk_catatan_penjualan_status
    CHECK (status IN ('selesai', 'dibatalkan')),
  ADD CONSTRAINT chk_catatan_penjualan_batal_konsisten
    CHECK (status <> 'dibatalkan' OR dibatalkan_pada IS NOT NULL);

CREATE INDEX idx_catatan_penjualan_produk_id
  ON catatan_penjualan (produk_id);
CREATE INDEX idx_catatan_penjualan_pengguna_admin_id
  ON catatan_penjualan (pengguna_admin_id);
CREATE INDEX idx_catatan_penjualan_grup_transaksi_id
  ON catatan_penjualan (grup_transaksi_id);
CREATE INDEX idx_catatan_penjualan_status
  ON catatan_penjualan (status);
CREATE INDEX idx_catatan_penjualan_tanggal_status
  ON catatan_penjualan (tanggal_penjualan, status);

-- 2. Enhance biaya_operasional for status lifecycle, strict operational categories, and positive nominal
ALTER TABLE biaya_operasional
  ADD COLUMN catatan TEXT,
  ADD COLUMN metode_pembayaran VARCHAR(50),
  ADD COLUMN status VARCHAR(30) NOT NULL DEFAULT 'aktif',
  ADD COLUMN dibatalkan_pada TIMESTAMPTZ,
  ADD COLUMN alasan_pembatalan TEXT,
  ADD CONSTRAINT chk_biaya_operasional_jumlah_positif
    CHECK (jumlah_biaya > 0),
  ADD CONSTRAINT chk_biaya_operasional_keterangan_wajib
    CHECK (keterangan IS NOT NULL AND btrim(keterangan) <> ''),
  ADD CONSTRAINT chk_biaya_operasional_kategori_valid
    CHECK (
      kategori IN (
        'kemasan',
        'operasional',
        'transportasi',
        'listrik_air',
        'tenaga_kerja',
        'pemasaran',
        'perawatan_peralatan',
        'lainnya'
      )
    ),
  ADD CONSTRAINT chk_biaya_operasional_metode_pembayaran
    CHECK (
      metode_pembayaran IS NULL
      OR metode_pembayaran IN ('tunai', 'transfer', 'qris', 'lainnya')
    ),
  ADD CONSTRAINT chk_biaya_operasional_status
    CHECK (status IN ('aktif', 'dibatalkan')),
  ADD CONSTRAINT chk_biaya_operasional_batal_konsisten
    CHECK (status <> 'dibatalkan' OR dibatalkan_pada IS NOT NULL);

CREATE INDEX idx_biaya_operasional_status
  ON biaya_operasional (status);
CREATE INDEX idx_biaya_operasional_tanggal_status
  ON biaya_operasional (tanggal_biaya, status);
