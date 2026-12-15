"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useAdminSession } from "./AdminSessionContext";
import LogoutButton from "./LogoutButton";

const ICONS = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </>
  ),
  notebook: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 3v18" />
      <path d="M12 8h4M12 12h4M12 16h3" />
    </>
  ),
  bag: (
    <>
      <path d="M6 8h12l1 13H5L6 8Z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V4" />
      <path d="M4 20h16" />
      <path d="M8 16v-5M13 16V7M18 16v-8" />
    </>
  ),
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
      <path d="m7 12 3-3 2.5 2.5L17 7" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06A2 2 0 1 1 7.03 4.14l.06.06A1.7 1.7 0 0 0 8.96 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51.86Z" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 1 1 3.4 2.33c-.55.23-.9.77-.9 1.37V13" />
      <path d="M12 16.5h.01" />
    </>
  ),
};

const PRIMARY_NAV = [
  { key: "beranda", label: "Beranda", icon: "home", href: "/dashboard" },
  {
    key: "pencatatan",
    label: "Pencatatan",
    icon: "notebook",
    href: "/dashboard/pencatatan",
  },
  { key: "pesanan", label: "Pesanan", icon: "bag", href: "/dashboard/pesanan" },
  {
    key: "laporan",
    label: "Laporan",
    icon: "chart",
    href: "/dashboard/laporan",
  },
  {
    key: "streamlit",
    label: "Dashboard Streamlit",
    icon: "monitor",
    href: "/dashboard/streamlit",
  },
];

const SECONDARY_NAV = [
  {
    key: "settings",
    label: "Settings",
    icon: "gear",
    href: "/dashboard/settings",
  },
  { key: "bantuan", label: "Bantuan", icon: "help", href: "/dashboard/bantuan" },
];

function NavSvg({ name, size = 17 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}

export default function DashboardSidebar({ active }) {
  const admin = useAdminSession();
  const ownerName = admin?.nama || "Eka Cia";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const closeMenu = () => setOpen(false);

  const renderItem = (item) => {
    const isActive = item.key === active;
    return (
      <Link
        key={item.key}
        href={item.href}
        className={`dc-dash__nav-item${isActive ? " dc-dash__nav-item--active" : ""}`}
        aria-current={isActive ? "page" : undefined}
        onClick={closeMenu}
      >
        <NavSvg name={item.icon} />
        <span>{item.label}</span>
      </Link>
    );
  };

  return (
    <>
      <button
        type="button"
        className="dc-dash__menu-btn"
        aria-label={open ? "Tutup menu dashboard" : "Buka menu dashboard"}
        aria-expanded={open}
        aria-controls="dc-dash-sidebar"
        onClick={() => setOpen((prev) => !prev)}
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
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
      </button>

      {open && (
        <div
          className="dc-dash__scrim"
          onClick={closeMenu}
          aria-hidden="true"
        />
      )}

      <aside
        id="dc-dash-sidebar"
        className={`dc-dash__sidebar${open ? " is-open" : ""}`}
      >
        <Link
          href="/"
          className="dc-dash__brand"
          aria-label="Dapoer Cia"
          onClick={closeMenu}
        >
          <Image
            src="/images/logo-dapoer-cia.png"
            alt="Dapoer Cia"
            width={181}
            height={73}
            priority
            className="dc-dash__brand-img"
          />
        </Link>

        <nav className="dc-dash__nav" aria-label="Menu utama">
          <p className="dc-dash__nav-group">Menu</p>
          {PRIMARY_NAV.map(renderItem)}
        </nav>

        <nav
          className="dc-dash__nav dc-dash__nav--secondary"
          aria-label="Menu lainnya"
        >
          <p className="dc-dash__nav-group">Lainnya</p>
          {SECONDARY_NAV.map(renderItem)}
        </nav>

        <LogoutButton>
          <span className="dc-record__avatar">
            <Image
              src="/images/ibu-eka-card.png"
              alt={`Foto ${ownerName}`}
              fill
              sizes="40px"
            />
          </span>
          <span className="dc-record__account">
            <strong>{ownerName}</strong>
            <small>Keluar</small>
          </span>
        </LogoutButton>
      </aside>
    </>
  );
}
