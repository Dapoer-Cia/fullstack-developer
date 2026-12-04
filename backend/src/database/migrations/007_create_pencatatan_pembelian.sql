CREATE TABLE pencatatan_pembelian (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_admin_id UUID NOT NULL,
  tanggal_pembelian DATE NOT NULL DEFAULT CURRENT_DATE,
  metode_input VARCHAR(30) NOT NULL DEFAULT 'manual',
  input_asli TEXT,
  transkrip TEXT,
  referensi_audio TEXT,
  nama_pemasok VARCHAR(150),
  metode_pembayaran VARCHAR(50),
  status VARCHAR(30) NOT NULL DEFAULT 'menunggu_tinjauan',
  total_pembelian NUMERIC(15, 2) NOT NULL DEFAULT 0,
  catatan TEXT,
  dikonfirmasi_pada TIMESTAMPTZ,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pencatatan_pembelian_pengguna_admin
    FOREIGN KEY (pengguna_admin_id)
    REFERENCES pengguna_admin (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_pencatatan_pembelian_metode_input
    CHECK (metode_input IN ('teks', 'suara', 'manual')),
  CONSTRAINT chk_pencatatan_pembelian_status
    CHECK (status IN ('menunggu_tinjauan', 'terkonfirmasi', 'dibatalkan')),
  CONSTRAINT chk_pencatatan_pembelian_total_nonnegatif
    CHECK (total_pembelian >= 0)
);

CREATE INDEX idx_pencatatan_pembelian_pengguna_admin_id
  ON pencatatan_pembelian (pengguna_admin_id);
CREATE INDEX idx_pencatatan_pembelian_tanggal
  ON pencatatan_pembelian (tanggal_pembelian);
CREATE INDEX idx_pencatatan_pembelian_status
  ON pencatatan_pembelian (status);
