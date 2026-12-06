CREATE TABLE draft_pembelian (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_admin_id UUID NOT NULL,
  sumber_input VARCHAR(20) NOT NULL DEFAULT 'web',
  metode_input VARCHAR(20) NOT NULL DEFAULT 'teks',
  input_asli TEXT NOT NULL,
  transkrip TEXT,
  referensi_audio TEXT,
  tanggal_pembelian DATE NOT NULL DEFAULT CURRENT_DATE,
  nama_pemasok VARCHAR(150),
  metode_pembayaran VARCHAR(50),
  catatan TEXT,
  parsed_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_estimasi NUMERIC(15, 2) NOT NULL DEFAULT 0,
  metadata_ekstraksi JSONB,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  pembelian_terkonfirmasi_id UUID,
  kedaluwarsa_pada TIMESTAMPTZ NOT NULL,
  dikonfirmasi_pada TIMESTAMPTZ,
  dibatalkan_pada TIMESTAMPTZ,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_draft_pembelian_pengguna_admin
    FOREIGN KEY (pengguna_admin_id)
    REFERENCES pengguna_admin (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_draft_pembelian_pembelian_terkonfirmasi
    FOREIGN KEY (pembelian_terkonfirmasi_id)
    REFERENCES pencatatan_pembelian (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT uq_draft_pembelian_pembelian_terkonfirmasi
    UNIQUE (pembelian_terkonfirmasi_id),
  CONSTRAINT chk_draft_pembelian_sumber_input
    CHECK (sumber_input IN ('web', 'telegram')),
  CONSTRAINT chk_draft_pembelian_metode_input
    CHECK (metode_input IN ('teks', 'suara', 'manual')),
  CONSTRAINT chk_draft_pembelian_status
    CHECK (status IN ('draft', 'confirmed', 'cancelled', 'expired')),
  CONSTRAINT chk_draft_pembelian_items_array
    CHECK (jsonb_typeof(parsed_items) = 'array'),
  CONSTRAINT chk_draft_pembelian_metadata_objek
    CHECK (
      metadata_ekstraksi IS NULL OR jsonb_typeof(metadata_ekstraksi) = 'object'
    ),
  CONSTRAINT chk_draft_pembelian_total_nonnegatif
    CHECK (total_estimasi >= 0),
  CONSTRAINT chk_draft_pembelian_input_tidak_kosong
    CHECK (btrim(input_asli) <> ''),
  CONSTRAINT chk_draft_pembelian_konfirmasi_konsisten
    CHECK (status <> 'confirmed' OR pembelian_terkonfirmasi_id IS NOT NULL)
);

CREATE INDEX idx_draft_pembelian_pengguna_admin_id
  ON draft_pembelian (pengguna_admin_id);
CREATE INDEX idx_draft_pembelian_status
  ON draft_pembelian (status);
CREATE INDEX idx_draft_pembelian_kedaluwarsa_pada
  ON draft_pembelian (kedaluwarsa_pada);
