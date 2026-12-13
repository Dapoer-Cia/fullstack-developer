CREATE TABLE alias_bahan_baku (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bahan_baku_id UUID NOT NULL,
  nama_alias VARCHAR(150) NOT NULL,
  nama_alias_normal VARCHAR(150) NOT NULL,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_alias_bahan_baku_bahan_baku
    FOREIGN KEY (bahan_baku_id)
    REFERENCES bahan_baku (id)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT uq_alias_bahan_baku_nama_alias_normal
    UNIQUE (nama_alias_normal),
  CONSTRAINT chk_alias_bahan_baku_nama_tidak_kosong
    CHECK (btrim(nama_alias) <> ''),
  CONSTRAINT chk_alias_bahan_baku_normal_tidak_kosong
    CHECK (btrim(nama_alias_normal) <> '')
);

CREATE INDEX idx_alias_bahan_baku_bahan_baku_id
  ON alias_bahan_baku (bahan_baku_id);
