"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AUTH_API_BASE_URL } from "@/lib/auth";

export default function LoginForm() {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setNotice("");
    setError("");
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);

    try {
      const response = await fetch(`${AUTH_API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || "Login gagal. Periksa email dan kata sandi.");
      }

      router.replace("/dashboard");
      router.refresh();
    } catch (loginError) {
      setError(
        loginError instanceof TypeError
          ? "Tidak dapat terhubung ke server. Coba lagi sebentar."
          : loginError.message || "Login gagal. Coba lagi.",
      );
    } finally {
      setIsSubmitting(false);
    }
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
                placeholder="nama@email.com"
                className="dc-login__input"
                required
              />
            </label>

            <label className="dc-login__field">
              <span className="dc-login__label">Kata sandi</span>
              <span className="dc-login__input-wrap">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  className="dc-login__input dc-login__input--password"
                  required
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

            <button type="submit" className="dc-login__submit" disabled={isSubmitting}>
              {isSubmitting ? "Memeriksa..." : "Masuk"}
            </button>
          </form>

          {error && (
            <p className="dc-login__status dc-login__status--error" role="alert">
              {error}
            </p>
          )}

          {notice && (
            <p className="dc-login__status" role="status">
              {notice}
            </p>
          )}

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
