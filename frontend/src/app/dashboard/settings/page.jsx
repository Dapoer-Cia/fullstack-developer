"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatApiError, healthApi } from "@/lib/api";
import { useAdminSession } from "../AdminSessionContext";
import LogoutButton from "../LogoutButton";
import NavIcon from "../NavIcon";

const primary = [["Beranda", "home", "/dashboard"], ["Pencatatan", "notebook", "/dashboard/pencatatan"], ["Pesanan", "bag", "/dashboard/pesanan"], ["Laporan", "chart", "/dashboard/laporan"]];

function Sidebar({ ownerName }) {
  return (
    <aside className="dc-dash__sidebar">
      <Link href="/" className="dc-dash__brand" aria-label="Dapoer Cia">
        <Image src="/images/logo-dapoer-cia.png" alt="Dapoer Cia" width={181} height={73} priority className="dc-dash__brand-img" />
      </Link>
      <nav className="dc-dash__nav" aria-label="Menu utama">
        <p className="dc-dash__nav-group">Menu</p>
        {primary.map(([label, icon, href]) => (
          <Link key={label} href={href} className="dc-dash__nav-item">
            <NavIcon name={icon} /><span>{label}</span>
          </Link>
        ))}
      </nav>
      <nav className="dc-dash__nav dc-dash__nav--secondary" aria-label="Menu lainnya">
        <p className="dc-dash__nav-group">Lainnya</p>
        <Link href="/dashboard/settings" className="dc-dash__nav-item dc-dash__nav-item--active" aria-current="page">
          <NavIcon name="gear" /><span>Settings</span>
        </Link>
        <Link href="/dashboard/bantuan" className="dc-dash__nav-item">
          <NavIcon name="help" /><span>Bantuan</span>
        </Link>
      </nav>
      <LogoutButton>
        <span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt={`Foto ${ownerName}`} fill sizes="40px" /></span>
        <span className="dc-record__account"><strong>{ownerName}</strong><small>Keluar</small></span>
      </LogoutButton>
    </aside>
  );
}

function Header({ ownerName }) {
  return (
    <header className="dc-dash__topbar">
      <div className="dc-dash__greeting"><h1>Halo, {ownerName}!</h1><p>Selamat datang di Dapoer Cia</p></div>
      <div className="dc-dash__actions">
        <button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><NavIcon name="bell" size={18} /></button>
        <span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt={`Foto ${ownerName}`} fill sizes="40px" /></span>
        <span className="dc-record__owner"><strong>{ownerName}</strong><small>Pemilik</small></span>
      </div>
    </header>
  );
}

export default function SettingsPage() {
  const admin = useAdminSession();
  const [business, setBusiness] = useState("Dapoer Cia");
  const [owner, setOwner] = useState(admin?.nama || "Eka Cia");
  const [largeText, setLargeText] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [dbStatus, setDbStatus] = useState({
    loading: true,
    connected: false,
    message: "Memeriksa koneksi database...",
  });

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const stored = JSON.parse(
          window.localStorage.getItem("dapoer-cia-settings") || "null"
        );
        if (stored?.business) setBusiness(stored.business);
        if (stored?.owner) setOwner(stored.owner);
        else if (admin?.nama) setOwner(admin.nama);
        if (typeof stored?.largeText === "boolean") {
          setLargeText(stored.largeText);
        }
      } catch {
        if (admin?.nama) setOwner(admin.nama);
      }
    });
    return () => {
      active = false;
    };
  }, [admin?.nama]);

  useEffect(() => {
    let active = true;
    healthApi
      .checkDb()
      .then((res) => {
        if (!active) return;
        setDbStatus({
          loading: false,
          connected: true,
          message: res?.message || "PostgreSQL terhubung",
        });
      })
      .catch((err) => {
        if (!active) return;
        setDbStatus({
          loading: false,
          connected: false,
          message: formatApiError(err, "Koneksi database tidak tersedia"),
        });
      });
    return () => {
      active = false;
    };
  }, []);

  function save(event) {
    event.preventDefault();
    window.localStorage.setItem("dapoer-cia-settings", JSON.stringify({ business, owner, largeText }));
    setDirty(false);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  }

  const ownerDisplay = admin?.nama || owner || "Eka Cia";

  return (
    <div className={`dc-dash dc-dash--record${largeText ? " dc-dash--large-text" : ""}`}>
      <Sidebar ownerName={ownerDisplay} />
      <main className="dc-dash__main dc-record dc-settings">
        <Header ownerName={ownerDisplay} />
        <div className="dc-settings__heading">
          <div>
            <h2>Pengaturan</h2>
            <p>Profil usaha, preferensi tampilan, dan status koneksi penyimpanan.</p>
          </div>
          <button form="settings-form" type="submit" disabled={!dirty} className="dc-dash__btn dc-dash__btn--red">
            {saved ? "Tersimpan" : "Simpan pengaturan"}
          </button>
        </div>
        <form id="settings-form" onSubmit={save}>
          <div className="dc-settings__columns">
            <section className="dc-settings__panel">
              <h3>Profil usaha</h3>
              <label>
                Nama usaha
                <input
                  value={business}
                  onChange={(event) => {
                    setBusiness(event.target.value);
                    setDirty(true);
                  }}
                />
              </label>
              <label>
                Nama pemilik ({admin?.email || "Admin aktif"})
                <input
                  value={owner}
                  onChange={(event) => {
                    setOwner(event.target.value);
                    setDirty(true);
                  }}
                />
              </label>
              <small>Preferensi tampilan profil disimpan pada perangkat ini.</small>
            </section>
            <section className="dc-settings__panel dc-settings__status">
              <h3>Status fitur</h3>
              <strong>Backend API &amp; autentikasi sesi aktif</strong>
              <b style={dbStatus.connected ? { color: "#008464" } : undefined}>
                {dbStatus.loading
                  ? "Penyimpanan: memeriksa koneksi..."
                  : dbStatus.connected
                  ? "Penyimpanan: terhubung ke PostgreSQL"
                  : "Penyimpanan: koneksi bermasalah"}
              </b>
              <p>
                {dbStatus.connected ? (
                  <>
                    Beranda, konfirmasi draft belanja, pesanan, dan laporan
                    menggunakan data aktual dari database PostgreSQL.
                  </>
                ) : (
                  dbStatus.message
                )}
              </p>
              <Link href="/dashboard/bantuan" className="dc-settings__button">
                Lihat bantuan
              </Link>
            </section>
          </div>
          <section className="dc-settings__readable">
            <div>
              <h3>Tampilan mudah dibaca</h3>
              <p>Bahasa Indonesia • Ukuran tulisan {largeText ? "besar" : "biasa"} • Angka uang dalam Rupiah</p>
            </div>
            <button
              type="button"
              className="dc-settings__button"
              aria-pressed={largeText}
              onClick={() => {
                setLargeText((value) => !value);
                setDirty(true);
              }}
            >
              {largeText ? "Ukuran biasa" : "Ukuran besar"}
            </button>
          </section>
        </form>
        <p className="dc-settings__footnote">
          Akun terautentikasi: {admin?.email || ownerDisplay} • Preferensi tampilan disimpan di perangkat ini.
        </p>
      </main>
    </div>
  );
}
