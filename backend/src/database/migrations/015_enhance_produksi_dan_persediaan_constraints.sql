ALTER TABLE estimasi_produksi
  ADD COLUMN produk_id UUID,
  ADD COLUMN resep_id UUID,
  ADD COLUMN catatan TEXT,
  ADD CONSTRAINT fk_estimasi_produksi_produk
    FOREIGN KEY (produk_id)
    REFERENCES produk (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  ADD CONSTRAINT fk_estimasi_produksi_resep
    FOREIGN KEY (resep_id)
    REFERENCES resep (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

CREATE INDEX idx_estimasi_produksi_produk_id
  ON estimasi_produksi (produk_id);
CREATE INDEX idx_estimasi_produksi_resep_id
  ON estimasi_produksi (resep_id);

ALTER TABLE batch_produksi
  ADD COLUMN snapshot_resep JSONB,
  ADD COLUMN dimulai_pada TIMESTAMPTZ,
  ADD COLUMN diselesaikan_pada TIMESTAMPTZ,
  ADD COLUMN dibatalkan_pada TIMESTAMPTZ,
  ADD CONSTRAINT chk_batch_produksi_snapshot_resep_objek
    CHECK (snapshot_resep IS NULL OR jsonb_typeof(snapshot_resep) = 'object');

CREATE UNIQUE INDEX uq_batch_produksi_estimasi_aktif
  ON batch_produksi (estimasi_id)
  WHERE estimasi_id IS NOT NULL AND status <> 'dibatalkan';

CREATE UNIQUE INDEX uq_mutasi_persediaan_detail_pembelian_unik
  ON mutasi_persediaan (detail_pembelian_id)
  WHERE detail_pembelian_id IS NOT NULL AND jenis_mutasi = 'masuk_pembelian';

CREATE UNIQUE INDEX uq_mutasi_persediaan_batch_bahan_unik
  ON mutasi_persediaan (batch_produksi_id, bahan_baku_id)
  WHERE batch_produksi_id IS NOT NULL AND jenis_mutasi = 'keluar_produksi';
