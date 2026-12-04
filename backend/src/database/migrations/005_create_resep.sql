CREATE TABLE resep (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produk_id UUID NOT NULL,
  pengguna_admin_id UUID NOT NULL,
  versi INTEGER NOT NULL,
  hasil_produksi NUMERIC(12, 2) NOT NULL,
  berlaku_mulai DATE NOT NULL DEFAULT CURRENT_DATE,
  catatan TEXT,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_resep_produk
    FOREIGN KEY (produk_id)
    REFERENCES produk (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_resep_pengguna_admin
    FOREIGN KEY (pengguna_admin_id)
    REFERENCES pengguna_admin (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT uq_resep_produk_versi UNIQUE (produk_id, versi),
  CONSTRAINT chk_resep_versi_positif CHECK (versi > 0),
  CONSTRAINT chk_resep_hasil_produksi_positif CHECK (hasil_produksi > 0)
);

CREATE INDEX idx_resep_produk_id ON resep (produk_id);
CREATE INDEX idx_resep_pengguna_admin_id ON resep (pengguna_admin_id);
CREATE INDEX idx_resep_berlaku_mulai ON resep (berlaku_mulai);
