CREATE TABLE biaya_operasional (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_admin_id UUID NOT NULL,
  batch_produksi_id UUID,
  tanggal_biaya DATE NOT NULL DEFAULT CURRENT_DATE,
  kategori VARCHAR(100) NOT NULL,
  keterangan TEXT,
  jumlah_biaya NUMERIC(15, 2) NOT NULL,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_biaya_operasional_pengguna_admin
    FOREIGN KEY (pengguna_admin_id)
    REFERENCES pengguna_admin (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_biaya_operasional_batch_produksi
    FOREIGN KEY (batch_produksi_id)
    REFERENCES batch_produksi (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_biaya_operasional_kategori_tidak_kosong
    CHECK (btrim(kategori) <> ''),
  CONSTRAINT chk_biaya_operasional_jumlah_nonnegatif
    CHECK (jumlah_biaya >= 0)
);

CREATE INDEX idx_biaya_operasional_pengguna_admin_id
  ON biaya_operasional (pengguna_admin_id);
CREATE INDEX idx_biaya_operasional_batch_produksi_id
  ON biaya_operasional (batch_produksi_id);
CREATE INDEX idx_biaya_operasional_tanggal_biaya
  ON biaya_operasional (tanggal_biaya);
CREATE INDEX idx_biaya_operasional_kategori
  ON biaya_operasional (kategori);
