"use client";

import Image from "next/image";
import Link from "next/link";
import LogoutButton from "../LogoutButton";
import { useMemo, useState } from "react";

function Icon({ name, size = 17 }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9M9 21v-6h6v6" /></>,
    notebook: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 3v18m3-13h4m-4 4h4m-4 4h3" /></>,
    bag: <><path d="M6 8h12l1 13H5L6 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>,
    chart: <><path d="M4 20V4m0 16h16M8 16v-5m5 5V7m5 9V8" /></>,
    gear: <><circle cx="12" cy="12" r="3" /><path d="M19 13.5a2 2 0 0 0 .4 2.2l.1.1-2.8 2.8-.1-.1a2 2 0 0 0-2.2-.4 2 2 0 0 0-1.2 1.8v.1h-4v-.1a2 2 0 0 0-1.2-1.8 2 2 0 0 0-2.2.4l-.1.1-2.8-2.8.1-.1a2 2 0 0 0 .4-2.2 2 2 0 0 0-1.8-1.2h-.1v-4h.1a2 2 0 0 0 1.8-1.2 2 2 0 0 0-.4-2.2l-.1-.1 2.8-2.8.1.1a2 2 0 0 0 2.2.4A2 2 0 0 0 9 2.7v-.1h4v.1a2 2 0 0 0 1.2 1.8 2 2 0 0 0 2.2-.4l.1-.1 2.8 2.8-.1.1a2 2 0 0 0-.4 2.2 2 2 0 0 0 1.8 1.2h.1v4h-.1a2 2 0 0 0-1.6 1.2Z" /></>,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4m0 3h.01" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7m-7.5 12a2 2 0 0 0 3 0" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M8 3v4m8-4v4m-12.5 3h17" /></>,
    down: <path d="m7 10 5 5 5-5" />,
    power: <><path d="M12 3v9" /><path d="M6.5 6.6a8 8 0 1 0 11 0" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    upload: <><path d="M12 16V4m-5 5 5-5 5 5" /><path d="M4 16v4h16v-4" /></>,
    sparkle: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></>,
  };

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

const baseIngredients = [
  ["Terigu Cakra", 5.25, "kg", 12000],
  ["Wijen putih", 1.2, "kg", 60000],
  ["Telur ayam", 8, "butir", 2500],
  ["Gula pasir", 1.5, "kg", 16000],
  ["Margarin", 0.75, "kg", 24000],
  ["Minyak goreng", 3.6, "liter", 20000],
  ["Air", 1.5, "liter", 1000],
  ["Baking powder", 0.03, "kg", 100000],
  ["Garam", 0.03, "kg", 10000],
  ["Vanili", 0.024, "kg", 50000],
];

const initialDraft = [
  { name: "Terigu Cakra", qty: "5", unit: "kg", price: "12000", reference: 12000 },
  { name: "Wijen putih", qty: "1", unit: "kg", price: "75000", reference: 60000 },
  { name: "Minyak goreng", qty: "2", unit: "liter", price: "20000", reference: 20000 },
];

const rupiah = (value) => `Rp ${Math.round(value).toLocaleString("id-ID")}`;

export default function PencatatanPage() {
  const [activeTab, setActiveTab] = useState("estimate");
  const [pouchCount, setPouchCount] = useState("60");
  const [estimatedCount, setEstimatedCount] = useState(60);
  const [draft, setDraft] = useState(initialDraft);
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState("");

  const scale = estimatedCount / 60;
  const totalCost = Math.round(330000 * scale);
  const costPerPouch = estimatedCount > 0 ? Math.round(totalCost / estimatedCount) : 0;
  const draftTotal = useMemo(
    () => draft.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.price || 0), 0),
    [draft],
  );

  function updateDraft(index, key, value) {
    setConfirmed(false);
    setDraft((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row));
  }

  return (
    <div className="dc-dash dc-dash--record">
      <aside className="dc-dash__sidebar">
        <Link href="/" className="dc-dash__brand" aria-label="Dapoer Cia">
          <Image src="/images/logo-dapoer-cia.png" alt="Dapoer Cia" width={181} height={73} priority className="dc-dash__brand-img" />
        </Link>
        <nav className="dc-dash__nav" aria-label="Menu utama">
          <p className="dc-dash__nav-group">Menu</p>
          {[
            ["Beranda", "home", "/dashboard"],
            ["Pencatatan", "notebook", "/dashboard/pencatatan"],
            ["Pesanan", "bag", "/dashboard/pesanan"],
            ["Laporan", "chart", "/dashboard/laporan"],
          ].map(([label, icon, href]) => (
            <Link key={label} href={href} className={`dc-dash__nav-item${label === "Pencatatan" ? " dc-dash__nav-item--active" : ""}`} aria-current={label === "Pencatatan" ? "page" : undefined}>
              <Icon name={icon} /><span>{label}</span>
            </Link>
          ))}
        </nav>
        <nav className="dc-dash__nav dc-dash__nav--secondary" aria-label="Menu lainnya">
          <p className="dc-dash__nav-group">Lainnya</p>
          {[ ["Settings", "gear", "/dashboard/settings"], ["Bantuan", "help", "/dashboard/bantuan"] ].map(([label, icon, href]) => <Link key={label} href={href} className="dc-dash__nav-item"><Icon name={icon} /><span>{label}</span></Link>)}
        </nav>
        <LogoutButton><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span><span className="dc-record__account"><strong>Eka Cia</strong><small>Keluar</small></span></LogoutButton>
      </aside>

      <main className="dc-dash__main dc-record">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting"><h1>Halo, Eka Cia!</h1><p>Selamat datang di Dapoer Cia</p></div>
          <div className="dc-dash__actions"><button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><Icon name="bell" size={18} /></button><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span><span className="dc-record__owner"><strong>Eka Cia</strong><small>Pemilik</small></span></div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head">
          <div><h2>Pencatatan</h2><p>{activeTab === "estimate" ? "Rencanakan produksi atau periksa catatan belanja sebelum dikonfirmasi." : "Tulis atau unggah suara. Periksa hasilnya dulu, baru konfirmasi."}</p></div>
        </div>

        <section className="dc-record__workspace">
          <div className="dc-record__tabs" role="tablist" aria-label="Jenis pencatatan">
            <button type="button" role="tab" aria-selected={activeTab === "estimate"} className={activeTab === "estimate" ? "is-active" : ""} onClick={() => { setActiveTab("estimate"); setNotice(""); }}>Estimasi produksi</button>
            <button type="button" role="tab" aria-selected={activeTab === "shopping"} className={activeTab === "shopping" ? "is-active" : ""} onClick={() => { setActiveTab("shopping"); setNotice(""); }}>Catat belanja</button>
          </div>

          {activeTab === "estimate" ? (
            <div className="dc-record__content" role="tabpanel">
              <section className="dc-record__panel dc-record__estimator">
                <div className="dc-record__panel-intro"><h3>Mau buat berapa pouch?</h3></div>
                <form className="dc-record__estimate-form" onSubmit={(event) => { event.preventDefault(); const parsed = Math.max(1, Number(pouchCount) || 1); setEstimatedCount(parsed); setPouchCount(String(parsed)); setNotice(""); }}>
                  <label><input className="dc-record__quantity" type="number" min="1" value={pouchCount} onChange={(event) => setPouchCount(event.target.value)} /><span>pouch / bungkus</span></label>
                  <button type="submit" className="dc-dash__btn dc-dash__btn--red">Hitung estimasi</button>
                </form>
                <aside className="dc-record__example"><strong>Contoh hasil perhitungan</strong><span>Takaran dan harga hanya ilustrasi.<br />Belum menggunakan hasil AI nyata.</span></aside>
              </section>
              <div className="dc-record__summary">
                <article className="dc-record__summary-card"><span>Total biaya produksi</span><strong>{rupiah(totalCost)}</strong><small>Bahan + kemasan + operasional</small></article>
                <article className="dc-record__summary-card"><span>HPP per pouch</span><strong>{rupiah(costPerPouch)}</strong><small>Biaya produksi ÷ jumlah pouch</small></article>
                <article className="dc-record__summary-card dc-record__summary-card--green"><span>Hemat minyak</span><strong>{rupiah(18000 * scale)} / 20%</strong><small>{(4.5 * scale).toLocaleString("id-ID")} L → {(3.6 * scale).toLocaleString("id-ID")} L · hemat {(0.9 * scale).toLocaleString("id-ID")} L</small></article>
              </div>

              <section className="dc-record__panel dc-record__ingredients">
                <header className="dc-record__section-head"><div><h3>Kebutuhan 10 bahan untuk {estimatedCount} pouch</h3><p>Contoh takaran dan harga acuan, bukan resep final Ibu.</p></div></header>
                <div className="dc-record__table-scroll"><table className="dc-record__table"><thead><tr><th>Nama bahan</th><th>Kebutuhan</th><th>Harga acuan</th><th>Satuan harga</th><th className="is-number">Biaya</th></tr></thead><tbody>
                  {baseIngredients.map(([name, quantity, unit, price]) => {
                    const scaledQuantity = quantity * scale;
                    const quantityLabel = unit === "kg" && scaledQuantity < 0.1
                      ? `${Math.round(scaledQuantity * 1000)} gram`
                      : `${Number(scaledQuantity.toFixed(2)).toLocaleString("id-ID")} ${unit}`;
                    return <tr key={name}><td>{name}</td><td>{quantityLabel}</td><td>{rupiah(price)}</td><td>per {unit}</td><td className="is-number">{rupiah(scaledQuantity * price)}</td></tr>;
                  })}
                </tbody><tfoot><tr><td colSpan="4">Bahan Rp 275.000 + kemasan Rp 30.000 + operasional Rp 25.000</td><td className="is-number">{rupiah(totalCost)}</td></tr></tfoot></table></div>
              </section>
            </div>
          ) : (
            <div className="dc-record__content" role="tabpanel">
              <section className="dc-record__capture-grid">
                <article className="dc-record__panel dc-record__capture-card">
                  <h3>Ketik catatan belanja</h3>
                  <textarea aria-label="Catatan belanja" defaultValue="Beli terigu 5 kg @12.000, wijen 1 kg @75.000, dan minyak goreng 2 liter @20.000." />
                  <div className="dc-record__capture-actions"><button type="button" className="dc-dash__btn dc-dash__btn--red" onClick={() => setNotice("Hasil contoh sudah disiapkan. Periksa draft sebelum konfirmasi.")}>Proses catatan</button><span>Contoh input teks</span></div>
                </article>
                <article className="dc-record__panel dc-record__capture-card dc-record__photo-card">
                  <h3>Atau unggah voice note</h3>
                  <div className="dc-record__voice-copy"><span className="dc-record__voice-icon"><Icon name="upload" size={22} /></span><div><strong>Pilih rekaman suara belanja Ibu.</strong><span>Sebutkan bahan, jumlah, satuan, dan harga.</span></div></div>
                  <label className="dc-record__upload"><input type="file" accept="audio/*" onChange={(event) => setNotice(event.target.files?.[0] ? `Rekaman “${event.target.files[0].name}” siap diperiksa.` : "")} /><strong>Pilih voice note</strong></label>
                  <small>Gunakan teks atau suara, tidak perlu keduanya.</small>
                </article>
              </section>
              {notice && <p className="dc-record__notice" role="status">{notice}</p>}

              <div className="dc-record__steps"><span>1. Masukkan catatan</span><span className="is-current">2. Periksa draft</span><span>3. Konfirmasi</span></div>
              <section className="dc-record__panel dc-record__draft-panel">
                <header className="dc-record__section-head"><div><h3>Draft belanja · Perlu dicek</h3><p>Hasil contoh dari teks di atas. Klik isian untuk memperbaiki bahan, jumlah, satuan, atau harga.</p></div></header>
                <div className="dc-record__table-scroll"><table className="dc-record__table dc-record__draft-table"><thead><tr><th>Nama bahan</th><th>Jumlah</th><th>Satuan</th><th>Harga / satuan</th><th>Subtotal</th><th>Pemeriksaan harga</th></tr></thead><tbody>
                  {draft.map((item, index) => {
                    const difference = Math.round(((Number(item.price || 0) - item.reference) / item.reference) * 100);
                    const flagged = difference > 15;
                    return <tr key={`${item.name}-${index}`} className={flagged ? "is-flagged" : ""}><td><input aria-label={`Nama bahan ${index + 1}`} value={item.name} onChange={(event) => updateDraft(index, "name", event.target.value)} /></td><td><input aria-label={`Jumlah ${index + 1}`} type="number" min="0" value={item.qty} onChange={(event) => updateDraft(index, "qty", event.target.value)} /></td><td><select aria-label={`Satuan ${index + 1}`} value={item.unit} onChange={(event) => updateDraft(index, "unit", event.target.value)}><option>kg</option><option>liter</option><option>butir</option><option>pcs</option></select></td><td><input aria-label={`Harga satuan ${index + 1}`} type="number" min="0" value={item.price} onChange={(event) => updateDraft(index, "price", event.target.value)} /><small>Acuan {rupiah(item.reference)} / {item.unit}</small></td><td className="dc-record__subtotal">{rupiah(Number(item.qty || 0) * Number(item.price || 0))}</td><td><strong className={flagged ? "dc-record__price-check is-high" : "dc-record__price-check"}>{flagged ? `+${difference}% · Periksa harga` : "Sesuai acuan"}</strong><small>{flagged ? "Melebihi batas ±15%" : "Selisih 0%"}</small></td></tr>;
                  })}
                </tbody><tfoot><tr><td colSpan="5">Total draft belanja</td><td className="dc-record__total">{rupiah(draftTotal)}</td></tr></tfoot></table></div>
              </section>
              <section className="dc-record__panel dc-record__confirm-panel">
                <label className="dc-record__consent"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span><strong>Saya sudah memeriksa semua item dan selisih harganya.</strong><small>Centang setelah harga yang ditandai sudah diperiksa atau diperbaiki.</small></span></label>
                <button type="button" className="dc-dash__btn dc-dash__btn--red" disabled={!confirmed} onClick={() => setNotice("Draft belanja sudah dikonfirmasi. Penyimpanan transaksi belum terhubung.")}>Konfirmasi draft</button>
              </section>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
