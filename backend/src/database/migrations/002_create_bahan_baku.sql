CREATE TABLE bahan_baku (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama_bahan VARCHAR(150) NOT NULL,
  satuan_dasar VARCHAR(50) NOT NULL,
  harga_referensi NUMERIC(15, 4) NOT NULL DEFAULT 0,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_bahan_baku_nama_bahan UNIQUE (nama_bahan),
  CONSTRAINT chk_bahan_baku_nama_tidak_kosong CHECK (btrim(nama_bahan) <> ''),
  CONSTRAINT chk_bahan_baku_satuan_dasar_tidak_kosong CHECK (btrim(satuan_dasar) <> ''),
  CONSTRAINT chk_bahan_baku_harga_referensi_nonnegatif CHECK (harga_referensi >= 0)
);

CREATE INDEX idx_bahan_baku_aktif ON bahan_baku (aktif);
