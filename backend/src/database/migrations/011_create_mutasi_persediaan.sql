CREATE TABLE mutasi_persediaan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bahan_baku_id UUID NOT NULL,
  detail_pembelian_id UUID,
  batch_produksi_id UUID,
  jenis_mutasi VARCHAR(30) NOT NULL,
  jumlah NUMERIC(14, 4) NOT NULL,
  biaya_satuan NUMERIC(15, 4) NOT NULL DEFAULT 0,
  total_biaya NUMERIC(15, 2) NOT NULL DEFAULT 0,
  waktu_mutasi TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  keterangan TEXT,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mutasi_persediaan_bahan_baku
    FOREIGN KEY (bahan_baku_id)
    REFERENCES bahan_baku (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_mutasi_persediaan_detail_pembelian
    FOREIGN KEY (detail_pembelian_id)
    REFERENCES detail_pembelian (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_mutasi_persediaan_batch_produksi
    FOREIGN KEY (batch_produksi_id)
    REFERENCES batch_produksi (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_mutasi_persediaan_jenis_mutasi
    CHECK (
      jenis_mutasi IN (
        'masuk_pembelian',
        'keluar_produksi',
        'penyesuaian_masuk',
        'penyesuaian_keluar',
        'rusak_kadaluarsa'
      )
    ),
  CONSTRAINT chk_mutasi_persediaan_jumlah_positif
    CHECK (jumlah > 0),
  CONSTRAINT chk_mutasi_persediaan_biaya_satuan_nonnegatif
    CHECK (biaya_satuan >= 0),
  CONSTRAINT chk_mutasi_persediaan_total_biaya_nonnegatif
    CHECK (total_biaya >= 0),
  CONSTRAINT chk_mutasi_persediaan_sumber_eksklusif
    CHECK (
      NOT (detail_pembelian_id IS NOT NULL AND batch_produksi_id IS NOT NULL)
    ),
  CONSTRAINT chk_mutasi_persediaan_referensi_pembelian
    CHECK (jenis_mutasi <> 'masuk_pembelian' OR detail_pembelian_id IS NOT NULL),
  CONSTRAINT chk_mutasi_persediaan_referensi_produksi
    CHECK (jenis_mutasi <> 'keluar_produksi' OR batch_produksi_id IS NOT NULL)
);

CREATE INDEX idx_mutasi_persediaan_bahan_baku_id
  ON mutasi_persediaan (bahan_baku_id);
CREATE INDEX idx_mutasi_persediaan_bahan_waktu
  ON mutasi_persediaan (bahan_baku_id, waktu_mutasi);
CREATE INDEX idx_mutasi_persediaan_detail_pembelian_id
  ON mutasi_persediaan (detail_pembelian_id);
CREATE INDEX idx_mutasi_persediaan_batch_produksi_id
  ON mutasi_persediaan (batch_produksi_id);
CREATE INDEX idx_mutasi_persediaan_jenis_mutasi
  ON mutasi_persediaan (jenis_mutasi);
