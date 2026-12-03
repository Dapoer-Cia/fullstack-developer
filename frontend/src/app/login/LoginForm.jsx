"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

export default function LoginForm() {
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    setSubmitted(true);
  };

  return (
    <main className="dc-auth">
      <div className="dc-auth__card">
        <Link href="/" className="dc-auth__logo" aria-label="Kembali ke Dapoer Cia">
          <Image
            src="/images/logo-dapoer-cia.png"
            alt="Dapoer Cia"
            width={181}
            height={73}
            priority
            className="dc-auth__logo-img"
          />
        </Link>

        <h1 className="dc-auth__title">Masuk ke Dapoer Cia</h1>
        <p className="dc-auth__subtitle">
          Kelola pesanan Onde Ketawa Unyil dan simpan riwayat pembelianmu di
          satu tempat.
        </p>

        <form className="dc-auth__form" onSubmit={handleSubmit}>
          <label className="dc-auth__field">
            <span className="dc-auth__label">Email</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              placeholder="nama@email.com"
              className="dc-auth__input"
            />
          </label>

          <label className="dc-auth__field">
            <span className="dc-auth__label">Kata sandi</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              placeholder="••••••••"
              className="dc-auth__input"
            />
          </label>

          <button type="submit" className="dc-auth__submit">
            Masuk
          </button>
        </form>

        {submitted && (
          <p className="dc-auth__status" role="status">
            Fitur login sedang disiapkan. Untuk sementara, pesan langsung via
            WhatsApp dari halaman utama.
          </p>
        )}

        <Link href="/" className="dc-auth__back">
          &larr; Kembali ke beranda
        </Link>
      </div>
    </main>
  );
}
