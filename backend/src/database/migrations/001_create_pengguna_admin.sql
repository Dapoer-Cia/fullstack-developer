CREATE TABLE pengguna_admin (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash TEXT NOT NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  singleton_key BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_pengguna_admin_email UNIQUE (email),
  CONSTRAINT uq_pengguna_admin_singleton UNIQUE (singleton_key),
  CONSTRAINT chk_pengguna_admin_singleton CHECK (singleton_key IS TRUE),
  CONSTRAINT chk_pengguna_admin_nama_tidak_kosong CHECK (btrim(nama) <> ''),
  CONSTRAINT chk_pengguna_admin_email_tidak_kosong CHECK (btrim(email) <> '')
);
