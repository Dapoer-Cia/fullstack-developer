ALTER TABLE draft_pembelian
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_draft_pembelian_idempotency_key_tidak_kosong'
  ) THEN
    ALTER TABLE draft_pembelian
      ADD CONSTRAINT chk_draft_pembelian_idempotency_key_tidak_kosong
      CHECK (idempotency_key IS NULL OR btrim(idempotency_key) <> '');
  END IF;
END
$$;

DO $$
DECLARE
  v_dup_draft TEXT;
  v_dup_mutasi TEXT;
BEGIN
  SELECT string_agg(
           pengguna_admin_id::text || ':' || idempotency_key || ' (' || cnt || ')',
           ', '
         )
    INTO v_dup_draft
  FROM (
    SELECT pengguna_admin_id, idempotency_key, COUNT(*) AS cnt
    FROM draft_pembelian
    WHERE idempotency_key IS NOT NULL
    GROUP BY pengguna_admin_id, idempotency_key
    HAVING COUNT(*) > 1
  ) dup_d;

  IF v_dup_draft IS NOT NULL THEN
    RAISE EXCEPTION
      'Migration 018 dibatalkan: ditemukan duplikasi (pengguna_admin_id, idempotency_key) pada draft_pembelian: %',
      v_dup_draft;
  END IF;

  SELECT string_agg(
           detail_pembelian_id::text || ' (' || cnt || ')',
           ', '
         )
    INTO v_dup_mutasi
  FROM (
    SELECT detail_pembelian_id, COUNT(*) AS cnt
    FROM mutasi_persediaan
    WHERE jenis_mutasi = 'masuk_pembelian'
      AND detail_pembelian_id IS NOT NULL
    GROUP BY detail_pembelian_id
    HAVING COUNT(*) > 1
  ) dup_m;

  IF v_dup_mutasi IS NOT NULL THEN
    RAISE EXCEPTION
      'Migration 018 dibatalkan: ditemukan duplikasi mutasi masuk_pembelian pada mutasi_persediaan untuk detail_pembelian_id: %',
      v_dup_mutasi;
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_draft_pembelian_admin_idempotency_key
  ON draft_pembelian (pengguna_admin_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mutasi_persediaan_masuk_pembelian_detail
  ON mutasi_persediaan (detail_pembelian_id)
  WHERE jenis_mutasi = 'masuk_pembelian'
    AND detail_pembelian_id IS NOT NULL;
