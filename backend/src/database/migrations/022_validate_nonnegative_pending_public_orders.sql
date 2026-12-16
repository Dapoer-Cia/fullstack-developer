ALTER TABLE catatan_penjualan
  DROP CONSTRAINT IF EXISTS chk_catatan_penjualan_harga_positif,
  DROP CONSTRAINT IF EXISTS chk_catatan_penjualan_total_positif;

ALTER TABLE catatan_penjualan
  ADD CONSTRAINT chk_catatan_penjualan_harga_positif
    CHECK (
      (status = 'menunggu_konfirmasi' AND harga_satuan >= 0)
      OR (
        status = 'dibatalkan'
        AND batch_produksi_id IS NULL
        AND harga_satuan >= 0
      )
      OR harga_satuan > 0
    ),
  ADD CONSTRAINT chk_catatan_penjualan_total_positif
    CHECK (
      (status = 'menunggu_konfirmasi' AND total_penjualan >= 0)
      OR (
        status = 'dibatalkan'
        AND batch_produksi_id IS NULL
        AND total_penjualan >= 0
      )
      OR total_penjualan > 0
    );
