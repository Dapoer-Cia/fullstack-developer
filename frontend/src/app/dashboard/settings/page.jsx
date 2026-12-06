"use client";

import Image from "next/image";
import Link from "next/link";
import LogoutButton from "../LogoutButton";
import NavIcon from "../NavIcon";
import { useEffect, useState } from "react";

const primary = [["Beranda", "home", "/dashboard"], ["Pencatatan", "notebook", "/dashboard/pencatatan"], ["Pesanan", "bag", "/dashboard/pesanan"], ["Laporan", "chart", "/dashboard/laporan"]];

function Sidebar() { return <aside className="dc-dash__sidebar"><Link href="/" className="dc-dash__brand" aria-label="Dapoer Cia"><Image src="/images/logo-dapoer-cia.png" alt="Dapoer Cia" width={181} height={73} priority className="dc-dash__brand-img" /></Link><nav className="dc-dash__nav" aria-label="Menu utama"><p className="dc-dash__nav-group">Menu</p>{primary.map(([label, icon, href]) => <Link key={label} href={href} className="dc-dash__nav-item"><NavIcon name={icon} /><span>{label}</span></Link>)}</nav><nav className="dc-dash__nav dc-dash__nav--secondary" aria-label="Menu lainnya"><p className="dc-dash__nav-group">Lainnya</p><Link href="/dashboard/settings" className="dc-dash__nav-item dc-dash__nav-item--active" aria-current="page"><NavIcon name="gear" /><span>Settings</span></Link><Link href="/dashboard/bantuan" className="dc-dash__nav-item"><NavIcon name="help" /><span>Bantuan</span></Link></nav><LogoutButton><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span><span className="dc-record__account"><strong>Eka Cia</strong><small>Keluar</small></span></LogoutButton></aside>; }
function Header() { return <header className="dc-dash__topbar"><div className="dc-dash__greeting"><h1>Halo, Eka Cia!</h1><p>Selamat datang di Dapoer Cia</p></div><div className="dc-dash__actions"><button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><NavIcon name="bell" size={18} /></button><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span><span className="dc-record__owner"><strong>Eka Cia</strong><small>Pemilik</small></span></div></header>; }

export default function SettingsPage() {
  const [business, setBusiness] = useState("Dapoer Cia");
  const [owner, setOwner] = useState("Eka Cia");
  const [largeText, setLargeText] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem("dapoer-cia-settings") || "null");
      if (stored?.business) setBusiness(stored.business);
      if (stored?.owner) setOwner(stored.owner);
      if (typeof stored?.largeText === "boolean") setLargeText(stored.largeText);
    } catch { /* Gunakan nilai awal jika data lokal tidak valid. */ }
  }, []);

  function save(event) {
    event.preventDefault();
    window.localStorage.setItem("dapoer-cia-settings", JSON.stringify({ business, owner, largeText }));
    setDirty(false);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  }

  return <div className={`dc-dash dc-dash--record${largeText ? " dc-dash--large-text" : ""}`}><Sidebar /><main className="dc-dash__main dc-record dc-settings"><Header /><div className="dc-settings__heading"><div><h2>Pengaturan</h2><p>Profil usaha, catatan resep pribadi, dan status penyimpanan.</p></div><button form="settings-form" type="submit" disabled={!dirty} className="dc-dash__btn dc-dash__btn--red">{saved ? "Tersimpan" : "Simpan pengaturan"}</button></div><form id="settings-form" onSubmit={save}><div className="dc-settings__columns"><section className="dc-settings__panel"><h3>Profil usaha</h3><label>Nama usaha<input value={business} onChange={(event) => { setBusiness(event.target.value); setDirty(true); }} /></label><label>Nama pemilik<input value={owner} onChange={(event) => { setOwner(event.target.value); setDirty(true); }} /></label><small>Nama ini muncul pada ringkasan dan laporan.</small></section><section className="dc-settings__panel dc-settings__status"><h3>Status fitur</h3><strong>AI: prediksi produksi &amp; ekstraksi belanja</strong><b>Penyimpanan: belum terhubung</b><p>Riwayat dan laporan masih berupa data contoh.<br />Konfirmasi draft tidak menyimpan ke database.</p><Link href="/dashboard/bantuan" className="dc-settings__button">Lihat bantuan</Link></section></div><section className="dc-settings__readable"><div><h3>Tampilan mudah dibaca</h3><p>Bahasa Indonesia • Ukuran tulisan {largeText ? "besar" : "biasa"} • Angka uang dalam Rupiah</p></div><button type="button" className="dc-settings__button" aria-pressed={largeText} onClick={() => { setLargeText((value) => !value); setDirty(true); }}>{largeText ? "Ukuran biasa" : "Ukuran besar"}</button></section></form><p className="dc-settings__footnote">Contoh pengaturan • Preferensi profil disimpan di perangkat ini.</p></main></div>;
}
