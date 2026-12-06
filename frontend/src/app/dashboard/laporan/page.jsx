"use client";

import Image from "next/image";
import Link from "next/link";
import LogoutButton from "../LogoutButton";
import { useState } from "react";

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
    power: <><path d="M12 3v9" /><path d="M6.5 6.6a8 8 0 1 0 11 0" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M8 3v4m8-4v4m-12.5 3h17" /></>,
    down: <path d="m7 10 5 5 5-5" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const sales = [
  { name: "Onde ketawa original", quantity: "180 bungkus", amount: 2700000 },
  { name: "Onde ketawa pandan", quantity: "105 bungkus", amount: 1275000 },
  { name: "Adonan siap goreng", quantity: "20 pak", amount: 300000 },
];

const expenses = [
  { name: "Terigu Cakra Kembar 25 kg", type: "Belanja bahan", amount: 400000 },
  { name: "Minyak goreng SunCo 12 L", type: "Belanja bahan", amount: 360000 },
  { name: "Wijen, telur, margarin & gula", type: "Belanja bahan", amount: 290000 },
  { name: "Kemasan pouch & label", type: "Kemasan", amount: 250000 },
  { name: "Gas, listrik & transportasi", type: "Operasional", amount: 150000 },
];

const rupiah = (amount) => `Rp ${amount.toLocaleString("id-ID")}`;

export default function LaporanPage() {
  const [month, setMonth] = useState("Oktober 2026");
  const months = ["Agustus 2026", "September 2026", "Oktober 2026", "November 2026"];
  const totalSales = sales.reduce((sum, item) => sum + item.amount, 0);
  const totalExpenses = expenses.reduce((sum, item) => sum + item.amount, 0);
  const netIncome = totalSales - totalExpenses;

  return (
    <div className="dc-dash dc-dash--record">
      <aside className="dc-dash__sidebar">
        <Link href="/" className="dc-dash__brand" aria-label="Dapoer Cia"><Image src="/images/logo-dapoer-cia.png" alt="Dapoer Cia" width={181} height={73} priority className="dc-dash__brand-img" /></Link>
        <nav className="dc-dash__nav" aria-label="Menu utama">
          <p className="dc-dash__nav-group">Menu</p>
          {[["Beranda", "home", "/dashboard"], ["Pencatatan", "notebook", "/dashboard/pencatatan"], ["Pesanan", "bag", "/dashboard/pesanan"], ["Laporan", "chart", "/dashboard/laporan"]].map(([label, icon, href]) => <Link key={label} href={href} className={`dc-dash__nav-item${label === "Laporan" ? " dc-dash__nav-item--active" : ""}`} aria-current={label === "Laporan" ? "page" : undefined}><Icon name={icon} /><span>{label}</span></Link>)}
        </nav>
        <nav className="dc-dash__nav dc-dash__nav--secondary" aria-label="Menu lainnya">
          <p className="dc-dash__nav-group">Lainnya</p>
          {[["Settings", "gear", "/dashboard/settings"], ["Bantuan", "help", "/dashboard/bantuan"]].map(([label, icon, href]) => <Link key={label} href={href} className="dc-dash__nav-item"><Icon name={icon} /><span>{label}</span></Link>)}
        </nav>
        <LogoutButton><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span><span className="dc-record__account"><strong>Eka Cia</strong><small>Keluar</small></span></LogoutButton>
      </aside>

      <main className="dc-dash__main dc-record dc-finance">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting"><h1>Halo, Eka Cia!</h1><p>Selamat datang di Dapoer Cia</p></div>
          <div className="dc-dash__actions"><button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><Icon name="bell" size={18} /></button><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span><span className="dc-record__owner"><strong>Eka Cia</strong><small>Pemilik</small></span></div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head dc-finance__heading">
          <div><h2>Laporan keuangan</h2><p>Ringkasan contoh · Belum mengambil transaksi dari database.</p></div>
          <label className="dc-finance__month"><Icon name="calendar" size={16} /><select aria-label="Pilih bulan laporan" value={month} onChange={(event) => setMonth(event.target.value)}>{months.map((item) => <option key={item}>{item}</option>)}</select><Icon name="down" size={14} /></label>
        </div>

        <section className="dc-finance__metrics" aria-label="Ringkasan keuangan">
          <article className="dc-finance__metric"><span>Total penjualan</span><strong>{rupiah(totalSales)}</strong><small>Uang dari penjualan</small></article>
          <article className="dc-finance__metric"><span>Total pengeluaran</span><strong>{rupiah(totalExpenses)}</strong><small>Belanja + operasional</small></article>
          <article className="dc-finance__metric"><span>Total modal dikeluarkan</span><strong>{rupiah(8200000)}</strong><small>Modal usaha, di luar penjualan</small></article>
          <article className="dc-finance__metric dc-finance__metric--green"><span>Uang bersih</span><strong>{rupiah(netIncome)}</strong><small>Penjualan − pengeluaran</small></article>
        </section>

        <section className="dc-finance__columns">
          <div className="dc-finance__left-column">
            <article className="dc-finance__panel">
              <header className="dc-finance__panel-heading"><h3>Rincian penjualan</h3><p>{month} · Data contoh</p></header>
              <ul className="dc-finance__entries">
                {sales.map((item) => <li key={item.name}><div><strong>{item.name}</strong><small>{item.quantity}</small></div><b>{rupiah(item.amount)}</b></li>)}
              </ul>
              <div className="dc-finance__total"><span>Total penjualan</span><strong>{rupiah(totalSales)}</strong></div>
            </article>
            <article className="dc-finance__net-callout"><strong>Uang bersih bulan ini</strong><p>{rupiah(totalSales)} − {rupiah(totalExpenses)} = {rupiah(netIncome)}</p></article>
          </div>

          <article className="dc-finance__panel dc-finance__expenses">
            <header className="dc-finance__panel-heading"><h3>Pembelian &amp; pengeluaran</h3><p>{month} · Data contoh</p></header>
            <ul className="dc-finance__entries">
              {expenses.map((item) => <li key={item.name}><div><strong>{item.name}</strong><small>{item.type}</small></div><b>{rupiah(item.amount)}</b></li>)}
            </ul>
            <div className="dc-finance__total dc-finance__total--expense"><span>Total pengeluaran</span><strong>{rupiah(totalExpenses)}</strong></div>
          </article>
        </section>

        <article className="dc-finance__sample">
          <div><h3>Contoh rincian penjualan</h3><p>Contoh data · Penjualan onde ketawa</p><small>Data ilustrasi laporan, bukan hasil penyimpanan layanan AI.</small></div>
          <strong>+ {rupiah(300000)}</strong>
        </article>
      </main>
    </div>
  );
}
