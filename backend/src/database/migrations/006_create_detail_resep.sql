CREATE TABLE detail_resep (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resep_id UUID NOT NULL,
  bahan_baku_id UUID NOT NULL,
  satuan_id UUID NOT NULL,
  jumlah NUMERIC(14, 4) NOT NULL,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_detail_resep_resep
    FOREIGN KEY (resep_id)
    REFERENCES resep (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_detail_resep_bahan_baku
    FOREIGN KEY (bahan_baku_id)
    REFERENCES bahan_baku (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_detail_resep_satuan
    FOREIGN KEY (satuan_id)
    REFERENCES satuan_bahan (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT uq_detail_resep_resep_bahan UNIQUE (resep_id, bahan_baku_id),
  CONSTRAINT chk_detail_resep_jumlah_positif CHECK (jumlah > 0)
);

CREATE INDEX idx_detail_resep_resep_id ON detail_resep (resep_id);
CREATE INDEX idx_detail_resep_bahan_baku_id ON detail_resep (bahan_baku_id);
CREATE INDEX idx_detail_resep_satuan_id ON detail_resep (satuan_id);
