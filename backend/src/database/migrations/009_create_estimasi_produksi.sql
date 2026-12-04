CREATE TABLE estimasi_produksi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_admin_id UUID NOT NULL,
  jumlah_target_pouch INTEGER NOT NULL,
  model VARCHAR(100) NOT NULL,
  versi_model VARCHAR(50),
  status VARCHAR(30) NOT NULL DEFAULT 'selesai',
  hasil_prediksi JSONB NOT NULL DEFAULT '{}'::jsonb,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_estimasi_produksi_pengguna_admin
    FOREIGN KEY (pengguna_admin_id)
    REFERENCES pengguna_admin (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_estimasi_produksi_target_positif
    CHECK (jumlah_target_pouch > 0),
  CONSTRAINT chk_estimasi_produksi_model_tidak_kosong
    CHECK (btrim(model) <> ''),
  CONSTRAINT chk_estimasi_produksi_status
    CHECK (status IN ('draft', 'selesai', 'digunakan', 'dibatalkan')),
  CONSTRAINT chk_estimasi_produksi_hasil_objek
    CHECK (jsonb_typeof(hasil_prediksi) = 'object')
);

CREATE INDEX idx_estimasi_produksi_pengguna_admin_id
  ON estimasi_produksi (pengguna_admin_id);
CREATE INDEX idx_estimasi_produksi_status
  ON estimasi_produksi (status);
CREATE INDEX idx_estimasi_produksi_dibuat_pada
  ON estimasi_produksi (dibuat_pada);
