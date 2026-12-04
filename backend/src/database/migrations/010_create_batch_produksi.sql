CREATE TABLE batch_produksi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produk_id UUID NOT NULL,
  resep_id UUID NOT NULL,
  estimasi_id UUID,
  pengguna_admin_id UUID NOT NULL,
  kode_batch VARCHAR(60) NOT NULL,
  tanggal_produksi DATE NOT NULL DEFAULT CURRENT_DATE,
  jumlah_produksi INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'direncanakan',
  catatan TEXT,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_batch_produksi_produk
    FOREIGN KEY (produk_id)
    REFERENCES produk (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_batch_produksi_resep
    FOREIGN KEY (resep_id)
    REFERENCES resep (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_batch_produksi_estimasi
    FOREIGN KEY (estimasi_id)
    REFERENCES estimasi_produksi (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_batch_produksi_pengguna_admin
    FOREIGN KEY (pengguna_admin_id)
    REFERENCES pengguna_admin (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT uq_batch_produksi_kode_batch UNIQUE (kode_batch),
  CONSTRAINT chk_batch_produksi_kode_tidak_kosong
    CHECK (btrim(kode_batch) <> ''),
  CONSTRAINT chk_batch_produksi_jumlah_nonnegatif
    CHECK (jumlah_produksi >= 0),
  CONSTRAINT chk_batch_produksi_status
    CHECK (status IN ('direncanakan', 'berlangsung', 'selesai', 'dibatalkan')),
  CONSTRAINT chk_batch_produksi_selesai_positif
    CHECK (status <> 'selesai' OR jumlah_produksi > 0)
);

CREATE INDEX idx_batch_produksi_produk_id ON batch_produksi (produk_id);
CREATE INDEX idx_batch_produksi_resep_id ON batch_produksi (resep_id);
CREATE INDEX idx_batch_produksi_estimasi_id ON batch_produksi (estimasi_id);
CREATE INDEX idx_batch_produksi_pengguna_admin_id
  ON batch_produksi (pengguna_admin_id);
CREATE INDEX idx_batch_produksi_tanggal_produksi
  ON batch_produksi (tanggal_produksi);
CREATE INDEX idx_batch_produksi_status ON batch_produksi (status);
