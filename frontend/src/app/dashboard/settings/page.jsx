"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatApiError, healthApi } from "@/lib/api";
import {
  DEFAULT_PROFILE_PHOTO,
  resizeImageToDataUrl,
  saveProfilePhoto,
  useProfilePhoto,
} from "@/lib/profilePhoto";
import { useAdminSession } from "../AdminSessionContext";
import DashboardSidebar from "../DashboardSidebar";
import NavIcon from "../NavIcon";
import ProfileAvatar from "../ProfileAvatar";

function Sidebar() {
  return <DashboardSidebar active="settings" />;
}

function Header({ ownerName }) {
  return (
    <header className="dc-dash__topbar">
      <div className="dc-dash__greeting"><h1>Halo, {ownerName}!</h1><p>Selamat datang di Dapoer Cia</p></div>
      <div className="dc-dash__actions">
        <button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><NavIcon name="bell" size={18} /></button>
        <ProfileAvatar ownerName={ownerName} />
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
  const [photoError, setPhotoError] = useState("");
  const currentPhoto = useProfilePhoto();
  const hasCustomPhoto = currentPhoto !== DEFAULT_PROFILE_PHOTO;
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

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPhotoError("Pilih file gambar (JPG, PNG, atau WebP).");
      return;
    }
    setPhotoError("");
    try {
      const dataUrl = await resizeImageToDataUrl(file, 256);
      saveProfilePhoto(dataUrl);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setPhotoError(err?.message || "Gagal memproses foto profil.");
    }
  }

  function handleResetPhoto() {
    setPhotoError("");
    saveProfilePhoto(null);
  }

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
              <div className="dc-settings__photo-row">
                <ProfileAvatar ownerName={ownerDisplay} size={68} />
                <div className="dc-settings__photo-actions">
                  <strong>Foto profil</strong>
                  <div className="dc-settings__photo-btns">
                    <label className="dc-settings__button dc-settings__upload-btn">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        hidden
                      />
                      {hasCustomPhoto ? "Ganti foto" : "Tambah foto"}
                    </label>
                    {hasCustomPhoto && (
                      <button
                        type="button"
                        className="dc-settings__button dc-settings__button--ghost"
                        onClick={handleResetPhoto}
                      >
                        Hapus foto
                      </button>
                    )}
                  </div>
                  {photoError ? (
                    <small style={{ color: "#c94135" }}>{photoError}</small>
                  ) : (
                    <small>Foto otomatis tampil di sidebar dan header.</small>
                  )}
                </div>
              </div>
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
