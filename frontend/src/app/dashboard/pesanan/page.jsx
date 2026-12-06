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
    power: <><path d="M12 3v9" /><path d="M6.5 6.6a8 8 0 1 0 11 0" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M8 3v4m8-4v4m-12.5 3h17" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    check: <path d="m5 12 4 4L19 6" />,
  };

  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const initialOrders = [
  { id: "DC_121", customer: "Iqbal A", location: "Bogor", quantity: 20, status: "pending", date: "31 Okt", phone: "0812-••••-1021" },
  { id: "DC_122", customer: "Faqih Ikhtibar", location: "Bogor", quantity: 20, status: "pending", date: "31 Okt", phone: "0813-••••-2032" },
  { id: "DC_123", customer: "Ilham M", location: "Bogor", quantity: 20, status: "done", date: "31 Okt", phone: "0812-••••-3093" },
  { id: "DC_124", customer: "Iqbal A", location: "Bogor", quantity: 20, status: "pending", date: "31 Okt", phone: "0812-••••-1021" },
  { id: "DC_125", customer: "Faqih Ikhtibar", location: "Bogor", quantity: 20, status: "pending", date: "31 Okt", phone: "0813-••••-2032" },
  { id: "DC_126", customer: "Ilham M", location: "Bogor", quantity: 20, status: "done", date: "31 Okt", phone: "0812-••••-3093" },
].map((order) => ({ ...order, total: order.quantity * 15000 }));

const rupiah = (value) => `Rp ${value.toLocaleString("id-ID")}`;

export default function PesananPage() {
  const [orders, setOrders] = useState(initialOrders);
  const [filter, setFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const pendingCount = orders.filter((order) => order.status === "pending").length;
  const doneCount = orders.length - pendingCount;
  const visibleOrders = useMemo(
    () => filter === "all" ? orders : orders.filter((order) => order.status === filter),
    [filter, orders],
  );

  function markComplete(orderId) {
    setOrders((current) => current.map((order) => order.id === orderId ? { ...order, status: "done" } : order));
  }

  return (
    <div className="dc-dash dc-dash--record">
      <aside className="dc-dash__sidebar">
        <Link href="/" className="dc-dash__brand" aria-label="Dapoer Cia"><Image src="/images/logo-dapoer-cia.png" alt="Dapoer Cia" width={181} height={73} priority className="dc-dash__brand-img" /></Link>
        <nav className="dc-dash__nav" aria-label="Menu utama">
          <p className="dc-dash__nav-group">Menu</p>
          {[["Beranda", "home", "/dashboard"], ["Pencatatan", "notebook", "/dashboard/pencatatan"], ["Pesanan", "bag", "/dashboard/pesanan"], ["Laporan", "chart", "/dashboard/laporan"]].map(([label, icon, href]) => <Link key={label} href={href} className={`dc-dash__nav-item${label === "Pesanan" ? " dc-dash__nav-item--active" : ""}`} aria-current={label === "Pesanan" ? "page" : undefined}><Icon name={icon} /><span>{label}</span></Link>)}
        </nav>
        <nav className="dc-dash__nav dc-dash__nav--secondary" aria-label="Menu lainnya">
          <p className="dc-dash__nav-group">Lainnya</p>
          {[["Settings", "gear", "/dashboard/settings"], ["Bantuan", "help", "/dashboard/bantuan"]].map(([label, icon, href]) => <Link key={label} href={href} className="dc-dash__nav-item"><Icon name={icon} /><span>{label}</span></Link>)}
        </nav>
        <LogoutButton><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span><span className="dc-record__account"><strong>Eka Cia</strong><small>Keluar</small></span></LogoutButton>
      </aside>

      <main className="dc-dash__main dc-record dc-orders">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting"><h1>Halo, Eka Cia!</h1><p>Selamat datang di Dapoer Cia</p></div>
          <div className="dc-dash__actions"><button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><Icon name="bell" size={18} /></button><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span><span className="dc-record__owner"><strong>Eka Cia</strong><small>Pemilik</small></span></div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head dc-orders__heading">
          <div><h2>Daftar pesanan onde ketawa</h2><p>Pesanan masuk dari WhatsApp. Tandai selesai setelah pesanan diserahkan.</p></div>
          <button type="button" className="dc-dash__month"><Icon name="calendar" size={16} /><span>Oktober 2026</span></button>
        </div>

        <section className="dc-orders__summary" aria-label="Ringkasan pesanan">
          <article className="dc-orders__summary-card dc-orders__summary-card--pending"><span>Belum diproses</span><div><strong>{pendingCount}</strong><p>Pesanan yang masih perlu disiapkan</p></div></article>
          <article className="dc-orders__summary-card dc-orders__summary-card--done"><span>Selesai</span><div><strong>{doneCount}</strong><p>Pesanan sudah diambil atau dikirim</p></div></article>
        </section>

        <section className="dc-orders__list">
          <h3>Semua pesanan</h3>
          <div className="dc-orders__filters" role="tablist" aria-label="Filter pesanan">
            {[["all", `Semua (${orders.length})`], ["pending", `Belum diproses (${pendingCount})`], ["done", `Selesai (${doneCount})`]].map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key} className={filter === key ? "is-active" : ""} onClick={() => setFilter(key)}>{label}</button>)}
          </div>
          <div className="dc-orders__table-wrap"><table className="dc-orders__table"><thead><tr><th>Pelanggan / No. pesanan</th><th>Lokasi</th><th>Jumlah</th><th>Status</th><th>Total</th><th>Aksi</th></tr></thead><tbody>
            {visibleOrders.map((order) => <tr key={order.id}><td><strong>{order.customer}</strong><small>#{order.id} · {order.date}</small></td><td>{order.location}</td><td>{order.quantity} bungkus</td><td><span className={`dc-orders__status dc-orders__status--${order.status}`}>{order.status === "pending" ? "Belum diproses" : "Selesai"}</span></td><td className="dc-orders__total">{rupiah(order.total)}</td><td>{order.status === "pending" ? <button type="button" className="dc-orders__action dc-orders__action--primary" onClick={() => markComplete(order.id)}>Selesaikan</button> : <button type="button" className="dc-orders__action" onClick={() => setSelectedOrder(order)}>Rincian</button>}</td></tr>)}
            {visibleOrders.length === 0 && <tr><td colSpan="6" className="dc-orders__empty">Tidak ada pesanan pada status ini.</td></tr>}
          </tbody></table></div>
          <p className="dc-orders__footnote">Menampilkan {visibleOrders.length} dari {orders.length} pesanan · Harga contoh Rp 15.000 per bungkus</p>
        </section>
      </main>

      {selectedOrder && <div className="dc-orders__overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedOrder(null); }}><section className="dc-orders__dialog" role="dialog" aria-modal="true" aria-labelledby="dc-order-title"><button type="button" className="dc-orders__close" aria-label="Tutup rincian" onClick={() => setSelectedOrder(null)}><Icon name="close" /></button><span className="dc-orders__dialog-label">Rincian pesanan</span><h2 id="dc-order-title">#{selectedOrder.id}</h2><dl><div><dt>Pelanggan</dt><dd>{selectedOrder.customer}</dd></div><div><dt>Nomor WhatsApp</dt><dd>{selectedOrder.phone}</dd></div><div><dt>Lokasi</dt><dd>{selectedOrder.location}</dd></div><div><dt>Jumlah</dt><dd>{selectedOrder.quantity} bungkus</dd></div><div><dt>Status</dt><dd>Selesai</dd></div><div><dt>Total</dt><dd>{rupiah(selectedOrder.total)}</dd></div></dl><button type="button" className="dc-orders__action dc-orders__action--primary" onClick={() => setSelectedOrder(null)}>Tutup</button></section></div>}
    </div>
  );
}
