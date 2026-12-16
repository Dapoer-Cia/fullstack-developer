ALTER TABLE catatan_penjualan
  ALTER COLUMN batch_produksi_id DROP NOT NULL;

ALTER TABLE catatan_penjualan
  ADD COLUMN IF NOT EXISTS lokasi_pembeli VARCHAR(200);

ALTER TABLE catatan_penjualan
  DROP CONSTRAINT IF EXISTS chk_catatan_penjualan_status,
  ADD CONSTRAINT chk_catatan_penjualan_status
    CHECK (status IN ('menunggu_konfirmasi', 'selesai', 'dibatalkan'));

ALTER TABLE catatan_penjualan
  DROP CONSTRAINT IF EXISTS chk_catatan_penjualan_harga_positif,
  ADD CONSTRAINT chk_catatan_penjualan_harga_positif
    CHECK (status = 'menunggu_konfirmasi' OR harga_satuan > 0);

ALTER TABLE catatan_penjualan
  DROP CONSTRAINT IF EXISTS chk_catatan_penjualan_total_positif,
  ADD CONSTRAINT chk_catatan_penjualan_total_positif
    CHECK (status = 'menunggu_konfirmasi' OR total_penjualan > 0);

ALTER TABLE catatan_penjualan
  DROP CONSTRAINT IF EXISTS chk_catatan_penjualan_selesai_wajib_batch,
  ADD CONSTRAINT chk_catatan_penjualan_selesai_wajib_batch
    CHECK (status <> 'selesai' OR batch_produksi_id IS NOT NULL);
