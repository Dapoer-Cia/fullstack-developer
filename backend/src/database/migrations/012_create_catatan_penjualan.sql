CREATE TABLE catatan_penjualan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_produksi_id UUID NOT NULL,
  tanggal_penjualan DATE NOT NULL DEFAULT CURRENT_DATE,
  kanal_penjualan VARCHAR(100) NOT NULL,
  jumlah_terjual INTEGER NOT NULL,
  harga_satuan NUMERIC(15, 2) NOT NULL,
  total_penjualan NUMERIC(15, 2) NOT NULL,
  catatan TEXT,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_catatan_penjualan_batch_produksi
    FOREIGN KEY (batch_produksi_id)
    REFERENCES batch_produksi (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_catatan_penjualan_kanal_tidak_kosong
    CHECK (btrim(kanal_penjualan) <> ''),
  CONSTRAINT chk_catatan_penjualan_jumlah_positif
    CHECK (jumlah_terjual > 0),
  CONSTRAINT chk_catatan_penjualan_harga_satuan_nonnegatif
    CHECK (harga_satuan >= 0),
  CONSTRAINT chk_catatan_penjualan_total_nonnegatif
    CHECK (total_penjualan >= 0)
);

CREATE INDEX idx_catatan_penjualan_batch_produksi_id
  ON catatan_penjualan (batch_produksi_id);
CREATE INDEX idx_catatan_penjualan_tanggal
  ON catatan_penjualan (tanggal_penjualan);
CREATE INDEX idx_catatan_penjualan_kanal
  ON catatan_penjualan (kanal_penjualan);
