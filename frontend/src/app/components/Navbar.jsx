"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

const NAV_ITEMS = [
  { label: "TENTANG KAMI", href: "#story" },
  { label: "TESTIMONI", href: "#testimonials" },
  { label: "CARA PESAN", href: "#ordering-guide" },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let frame = 0;

    const onScroll = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        setScrolled(window.scrollY > 8);
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <header className={`dc-navbar${scrolled ? " is-scrolled" : ""}`}>
      <div className="dc-navbar__inner">
        <a href="#top" className="dc-brand" aria-label="Dapoer Cia Beranda">
          <Image
            src="/images/logo-dapoer-cia.png"
            alt="Dapoer Cia"
            width={181}
            height={73}
            priority
            className="dc-brand__logo"
          />
        </a>

        <div className="dc-navbar__right">
          <nav aria-label="Navigasi utama">
            <ul className="dc-navbar__nav">
              {NAV_ITEMS.map((item) => (
                <li key={item.label}>
                  <a href={item.href} className="dc-navbar__link">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="dc-navbar__actions">
            <a
              href="/login"
              className="dc-icon-circle"
              aria-label="Masuk ke akun Dapoer Cia"
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
              </svg>
            </a>

            <a
              href="/login"
              className="dc-icon-circle"
              aria-label="Masuk untuk memesan produk Dapoer Cia"
            >
              <span className="dc-icon-circle__badge" aria-hidden="true" />
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 7h12l1 13H5L6 7Z" />
                <path d="M9 7V5a3 3 0 0 1 6 0v2" />
              </svg>
            </a>

            <button
              type="button"
              className="dc-navbar__menu-toggle"
              aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
              aria-expanded={mobileOpen}
              aria-controls="dc-mobile-menu"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                {mobileOpen ? (
                  <path d="M6 6l12 12M18 6L6 18" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="dc-mobile-menu"
          className="dc-navbar__mobile-drawer"
          aria-label="Menu seluler"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="dc-navbar__link"
              onClick={() => setMobileOpen(false)}
            >
              {item.label}
            </a>
          ))}
          <a
            href="#order"
            className="dc-navbar__mobile-cta"
            onClick={() => setMobileOpen(false)}
          >
            Pesan Sekarang
          </a>
        </nav>
      )}
    </header>
  );
}
