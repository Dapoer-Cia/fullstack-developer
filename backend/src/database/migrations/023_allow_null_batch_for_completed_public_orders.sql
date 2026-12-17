ALTER TABLE catatan_penjualan
  DROP CONSTRAINT IF EXISTS chk_catatan_penjualan_selesai_wajib_batch,
  ADD CONSTRAINT chk_catatan_penjualan_selesai_wajib_batch
    CHECK (
      status <> 'selesai'
      OR kanal_penjualan = 'public_web'
      OR batch_produksi_id IS NOT NULL
    );
