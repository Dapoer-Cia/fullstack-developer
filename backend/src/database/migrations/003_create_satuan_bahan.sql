CREATE TABLE satuan_bahan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bahan_baku_id UUID NOT NULL,
  nama_satuan VARCHAR(50) NOT NULL,
  simbol VARCHAR(20) NOT NULL,
  faktor_konversi NUMERIC(18, 6) NOT NULL,
  adalah_default BOOLEAN NOT NULL DEFAULT FALSE,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_satuan_bahan_bahan_baku
    FOREIGN KEY (bahan_baku_id)
    REFERENCES bahan_baku (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT uq_satuan_bahan_per_bahan UNIQUE (bahan_baku_id, nama_satuan),
  CONSTRAINT chk_satuan_bahan_nama_tidak_kosong CHECK (btrim(nama_satuan) <> ''),
  CONSTRAINT chk_satuan_bahan_simbol_tidak_kosong CHECK (btrim(simbol) <> ''),
  CONSTRAINT chk_satuan_bahan_faktor_positif CHECK (faktor_konversi > 0)
);

CREATE INDEX idx_satuan_bahan_bahan_baku_id ON satuan_bahan (bahan_baku_id);

CREATE UNIQUE INDEX uq_satuan_bahan_default_per_bahan
  ON satuan_bahan (bahan_baku_id)
  WHERE adalah_default IS TRUE;
