CREATE TABLE detail_pembelian (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pembelian_id UUID NOT NULL,
  bahan_baku_id UUID,
  satuan_id UUID,
  nama_bahan_asli VARCHAR(200),
  satuan_input VARCHAR(50),
  jumlah NUMERIC(14, 4),
  jumlah_dasar NUMERIC(14, 4),
  harga_satuan NUMERIC(15, 4),
  subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0,
  harga_referensi NUMERIC(15, 4),
  selisih_harga NUMERIC(15, 4),
  metadata_ai JSONB,
  field_belum_lengkap JSONB NOT NULL DEFAULT '[]'::jsonb,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_detail_pembelian_pembelian
    FOREIGN KEY (pembelian_id)
    REFERENCES pencatatan_pembelian (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_detail_pembelian_bahan_baku
    FOREIGN KEY (bahan_baku_id)
    REFERENCES bahan_baku (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_detail_pembelian_satuan
    FOREIGN KEY (satuan_id)
    REFERENCES satuan_bahan (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_detail_pembelian_identitas_bahan
    CHECK (
      bahan_baku_id IS NOT NULL
      OR (nama_bahan_asli IS NOT NULL AND btrim(nama_bahan_asli) <> '')
    ),
  CONSTRAINT chk_detail_pembelian_jumlah_positif
    CHECK (jumlah IS NULL OR jumlah > 0),
  CONSTRAINT chk_detail_pembelian_jumlah_dasar_positif
    CHECK (jumlah_dasar IS NULL OR jumlah_dasar > 0),
  CONSTRAINT chk_detail_pembelian_harga_satuan_nonnegatif
    CHECK (harga_satuan IS NULL OR harga_satuan >= 0),
  CONSTRAINT chk_detail_pembelian_subtotal_nonnegatif
    CHECK (subtotal >= 0),
  CONSTRAINT chk_detail_pembelian_harga_referensi_nonnegatif
    CHECK (harga_referensi IS NULL OR harga_referensi >= 0),
  CONSTRAINT chk_detail_pembelian_metadata_ai_objek
    CHECK (metadata_ai IS NULL OR jsonb_typeof(metadata_ai) = 'object'),
  CONSTRAINT chk_detail_pembelian_field_belum_lengkap_array
    CHECK (jsonb_typeof(field_belum_lengkap) = 'array')
);

CREATE INDEX idx_detail_pembelian_pembelian_id
  ON detail_pembelian (pembelian_id);
CREATE INDEX idx_detail_pembelian_bahan_baku_id
  ON detail_pembelian (bahan_baku_id);
CREATE INDEX idx_detail_pembelian_satuan_id
  ON detail_pembelian (satuan_id);
