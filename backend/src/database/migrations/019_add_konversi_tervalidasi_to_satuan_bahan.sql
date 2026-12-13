ALTER TABLE satuan_bahan
  ADD COLUMN IF NOT EXISTS konversi_tervalidasi BOOLEAN NOT NULL DEFAULT TRUE;

-- Backfill eksplisit: tandai satuan yang memiliki faktor_konversi = 1
-- tetapi tidak identik/sinonim dengan satuan_dasar bahan baku sebagai belum tervalidasi.
UPDATE satuan_bahan sb
SET konversi_tervalidasi = FALSE,
    diperbarui_pada = CURRENT_TIMESTAMP
FROM bahan_baku bb
WHERE bb.id = sb.bahan_baku_id
  AND sb.faktor_konversi = 1
  AND LOWER(btrim(sb.nama_satuan)) <> LOWER(btrim(bb.satuan_dasar))
  AND LOWER(btrim(sb.simbol)) <> LOWER(btrim(bb.satuan_dasar))
  AND NOT (
    (LOWER(btrim(bb.satuan_dasar)) IN ('gram', 'gr', 'g')
      AND (LOWER(btrim(sb.nama_satuan)) IN ('gram', 'gr', 'g') OR LOWER(btrim(sb.simbol)) IN ('gram', 'gr', 'g')))
    OR (LOWER(btrim(bb.satuan_dasar)) IN ('kilogram', 'kg', 'kilo')
      AND (LOWER(btrim(sb.nama_satuan)) IN ('kilogram', 'kg', 'kilo') OR LOWER(btrim(sb.simbol)) IN ('kilogram', 'kg', 'kilo')))
    OR (LOWER(btrim(bb.satuan_dasar)) IN ('liter', 'l', 'ltr')
      AND (LOWER(btrim(sb.nama_satuan)) IN ('liter', 'l', 'ltr') OR LOWER(btrim(sb.simbol)) IN ('liter', 'l', 'ltr')))
    OR (LOWER(btrim(bb.satuan_dasar)) IN ('mililiter', 'ml', 'cc')
      AND (LOWER(btrim(sb.nama_satuan)) IN ('mililiter', 'ml', 'cc') OR LOWER(btrim(sb.simbol)) IN ('mililiter', 'ml', 'cc')))
    OR (LOWER(btrim(bb.satuan_dasar)) IN ('butir', 'btr')
      AND (LOWER(btrim(sb.nama_satuan)) IN ('butir', 'btr') OR LOWER(btrim(sb.simbol)) IN ('butir', 'btr')))
    OR (LOWER(btrim(bb.satuan_dasar)) IN ('pcs', 'buah', 'biji', 'unit')
      AND (LOWER(btrim(sb.nama_satuan)) IN ('pcs', 'buah', 'biji', 'unit') OR LOWER(btrim(sb.simbol)) IN ('pcs', 'buah', 'biji', 'unit')))
  );

CREATE INDEX IF NOT EXISTS idx_satuan_bahan_konversi_tervalidasi
  ON satuan_bahan (bahan_baku_id, konversi_tervalidasi);
