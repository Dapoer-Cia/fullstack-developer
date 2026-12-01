"use client";

import { useState } from "react";

const NAV_ITEMS = [
  { label: "ABOUT US", href: "#story" },
  { label: "FIND US", href: "#contact" },
  { label: "ALL CAMPAIGNS", href: "#order" },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="dc-navbar">
      <div className="dc-navbar__inner">
        <a href="#" className="dc-brand" aria-label="Dapoer Cia Beranda">
          <svg
            className="dc-brand__icon"
            viewBox="0 0 56 50"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Chef's toque outline */}
            <path
              d="M15.5 26.5C10.8 26.2 7.5 22.8 7.5 18.5C7.5 14.1 11.1 10.8 15.6 11C17.4 6.6 22.2 4 28 4C33.8 4 38.6 6.6 40.4 11C44.9 10.8 48.5 14.1 48.5 18.5C48.5 22.8 45.2 26.2 40.5 26.5L39.2 31.5M16.8 31.5L15.5 26.5"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Cloche top knob */}
            <ellipse cx="28" cy="26.8" rx="4.8" ry="2.2" fill="currentColor" />
            {/* Cloche dome */}
            <path
              d="M11.5 42.5C12.8 33.4 19.6 28 28 28C36.4 28 43.2 33.4 44.5 42.5H11.5Z"
              fill="currentColor"
            />
            {/* Subtle highlight arc on left side of dome */}
            <path
              d="M16.2 39.8C17.4 34.8 21.2 31.8 25.4 31.2"
              stroke="#FFFFFF"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            {/* Cloche base platter */}
            <rect
              x="7.5"
              y="42.2"
              width="41"
              height="3.8"
              rx="1.9"
              fill="currentColor"
            />
          </svg>
          <span className="dc-brand__text">
            <span className="dc-brand__title">Dapoer</span>
            <span className="dc-brand__subtitle">Cia</span>
          </span>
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
              href="#story"
              className="dc-icon-circle"
              aria-label="Profil dan cerita Dapoer Cia"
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
              href="#order"
              className="dc-icon-circle"
              aria-label="Pesan produk Dapoer Cia"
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
        <nav className="dc-navbar__mobile-drawer" aria-label="Menu seluler">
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
        </nav>
      )}
    </header>
  );
}
