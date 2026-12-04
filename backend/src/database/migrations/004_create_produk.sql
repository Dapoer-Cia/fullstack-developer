CREATE TABLE produk (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama_produk VARCHAR(150) NOT NULL,
  deskripsi TEXT,
  satuan_produk VARCHAR(30) NOT NULL DEFAULT 'pouch',
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_produk_nama_produk UNIQUE (nama_produk),
  CONSTRAINT chk_produk_nama_tidak_kosong CHECK (btrim(nama_produk) <> ''),
  CONSTRAINT chk_produk_satuan_tidak_kosong CHECK (btrim(satuan_produk) <> '')
);

CREATE INDEX idx_produk_aktif ON produk (aktif);
