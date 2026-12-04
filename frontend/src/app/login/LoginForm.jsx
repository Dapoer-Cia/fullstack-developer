"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

function GoogleIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65Z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19Z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
      />
    </svg>
  );
}

export default function LoginForm() {
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    setNotice(
      "Fitur masuk sedang disiapkan. Untuk sementara, pesan langsung via WhatsApp dari halaman utama."
    );
  };

  return (
    <main className="dc-login">
      <section className="dc-login__form-col">
        <Link
          href="/"
          className="dc-login__brand"
          aria-label="Kembali ke beranda Dapoer Cia"
        >
          <Image
            src="/images/logo-dapoer-cia.png"
            alt="Dapoer Cia"
            width={181}
            height={73}
            priority
            className="dc-login__brand-img"
          />
        </Link>

        <div className="dc-login__inner">
          <header className="dc-login__header">
            <h1 className="dc-login__title">Masuk ke akunmu</h1>
            <p className="dc-login__subtitle">
              Kelola pesanan Onde Ketawa Unyil, simpan riwayat pembelian, dan
              pesan ulang camilan favoritmu lebih cepat.
            </p>
          </header>

          <form className="dc-login__form" onSubmit={handleSubmit}>
            <label className="dc-login__field">
              <span className="dc-login__label">Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                placeholder="nama@email.com"
                className="dc-login__input"
              />
            </label>

            <label className="dc-login__field">
              <span className="dc-login__label">Kata sandi</span>
              <span className="dc-login__input-wrap">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  required
                  placeholder="Masukkan kata sandi"
                  className="dc-login__input dc-login__input--password"
                />
                <button
                  type="button"
                  className="dc-login__eye"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                  aria-pressed={showPassword}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    {showPassword ? (
                      <>
                        <path d="M3 3l18 18" />
                        <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                        <path d="M9.4 5.3A9.7 9.7 0 0 1 12 5c5 0 9 4.5 9 7a11 11 0 0 1-2.2 3.2" />
                        <path d="M6.3 6.6C3.9 8.2 3 10 3 12c0 2.5 4 7 9 7a10 10 0 0 0 3.5-.6" />
                      </>
                    ) : (
                      <>
                        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
              </span>
            </label>

            <div className="dc-login__meta">
              <button
                type="button"
                className="dc-login__link"
                onClick={() =>
                  setNotice("Pemulihan kata sandi akan segera tersedia.")
                }
              >
                Lupa kata sandi?
              </button>
            </div>

            <button type="submit" className="dc-login__submit">
              Masuk
            </button>
          </form>

          {notice && (
            <p className="dc-login__status" role="status">
              {notice}
            </p>
          )}

          <div className="dc-login__divider" aria-hidden="true">
            <span>atau</span>
          </div>

          <button
            type="button"
            className="dc-login__google"
            onClick={() =>
              setNotice("Masuk dengan Google akan segera tersedia.")
            }
          >
            <GoogleIcon />
            <span>Lanjutkan dengan Google</span>
          </button>

          <Link href="/" className="dc-login__back">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
            Kembali ke beranda
          </Link>
        </div>
      </section>

      <aside className="dc-login__visual" aria-hidden="true">
        <span className="dc-login__glow" />
        <span className="dc-login__ring dc-login__ring--tr" />
        <span className="dc-login__ring dc-login__ring--bl" />
        <Image
          src="/images/Group 6.png"
          alt=""
          width={462}
          height={564}
          priority
          sizes="(max-width: 960px) 0px, 42vw"
          className="dc-login__visual-img"
        />
      </aside>
    </main>
  );
}
