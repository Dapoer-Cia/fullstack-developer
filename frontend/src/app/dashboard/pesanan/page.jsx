"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  formatApiError,
  formatRupiah,
  formatShortIndonesianDate,
  formatYearMonthLabel,
  getCurrentYearMonth,
  getRecentMonthOptions,
  penjualanApi,
  yearMonthToDateRange,
} from "@/lib/api";
import { useAdminSession } from "../AdminSessionContext";
import LogoutButton from "../LogoutButton";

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

export default function PesananPage() {
  const admin = useAdminSession();
  const ownerName = admin?.nama || "Eka Cia";

  const monthOptions = useMemo(() => getRecentMonthOptions(12), []);
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentYearMonth());
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionBusyId, setActionBusyId] = useState("");
  const [detailError, setDetailError] = useState("");

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const dateRange = yearMonthToDateRange(selectedMonth);
      const res = await penjualanApi.list({
        ...dateRange,
        limit: 100,
      });
      setOrders(res?.data?.items || []);
    } catch (err) {
      setError(formatApiError(err, "Gagal memuat data pesanan/penjualan dari server."));
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        fetchOrders();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchOrders]);

  const doneCount = useMemo(
    () => orders.filter((order) => order.status === "selesai").length,
    [orders]
  );
  const cancelledCount = useMemo(
    () => orders.filter((order) => order.status === "dibatalkan").length,
    [orders]
  );

  const visibleOrders = useMemo(() => {
    if (filter === "all") return orders;
    if (filter === "done") {
      return orders.filter((order) => order.status === "selesai");
    }
    if (filter === "cancelled") {
      return orders.filter((order) => order.status === "dibatalkan");
    }
    return orders;
  }, [filter, orders]);

  async function openOrderDetail(order) {
    setDetailError("");
    setSelectedOrder(order);
    try {
      const detailRes = await penjualanApi.detail(order.id);
      if (detailRes?.data?.penjualan) {
        setSelectedOrder(detailRes.data.penjualan);
      }
    } catch (err) {
      setDetailError(formatApiError(err, "Gagal memuat rincian terbaru."));
    }
  }

  async function handleCancelOrder(orderId) {
    if (actionBusyId) return;
    setActionBusyId(orderId);
    setDetailError("");
    try {
      const res = await penjualanApi.cancel(orderId, {
        alasan_pembatalan: "Dibatalkan oleh admin melalui halaman Pesanan",
      });
      const updated = res?.data?.penjualan;
      if (updated) {
        setSelectedOrder(updated);
      }
      await fetchOrders();
    } catch (err) {
      setDetailError(formatApiError(err, "Gagal membatalkan transaksi penjualan."));
    } finally {
      setActionBusyId("");
    }
  }

  const monthLabel = formatYearMonthLabel(selectedMonth);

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
        <LogoutButton><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt={`Foto ${ownerName}`} fill sizes="40px" /></span><span className="dc-record__account"><strong>{ownerName}</strong><small>Keluar</small></span></LogoutButton>
      </aside>

      <main className="dc-dash__main dc-record dc-orders">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting"><h1>Halo, {ownerName}!</h1><p>Selamat datang di Dapoer Cia</p></div>
          <div className="dc-dash__actions"><button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><Icon name="bell" size={18} /></button><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt={`Foto ${ownerName}`} fill sizes="40px" /></span><span className="dc-record__owner"><strong>{ownerName}</strong><small>Pemilik</small></span></div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head dc-orders__heading">
          <div>
            <h2>Daftar pesanan onde ketawa</h2>
            <p role={error ? "alert" : undefined}>
              {loading
                ? "Memuat daftar transaksi penjualan dari database..."
                : error
                ? error
                : `Transaksi penjualan tercatat di database (${monthLabel}).`}
            </p>
          </div>
          <label className="dc-dash__month">
            <Icon name="calendar" size={16} />
            <select
              aria-label="Pilih periode pesanan"
              value={selectedMonth}
              onChange={(event) => setSelectedMonth(event.target.value)}
              style={{
                border: 0,
                outline: 0,
                appearance: "none",
                background: "transparent",
                color: "inherit",
                font: "inherit",
                cursor: "pointer",
              }}
            >
              <option value="all">Semua periode</option>
              {monthOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <section className="dc-orders__summary" aria-label="Ringkasan pesanan">
          <article className="dc-orders__summary-card dc-orders__summary-card--pending">
            <span>Dibatalkan</span>
            <div>
              <strong>{loading ? "-" : cancelledCount}</strong>
              <p>Transaksi penjualan yang dibatalkan</p>
            </div>
          </article>
          <article className="dc-orders__summary-card dc-orders__summary-card--done">
            <span>Selesai</span>
            <div>
              <strong>{loading ? "-" : doneCount}</strong>
              <p>Pesanan terjual dan tercatat di database</p>
            </div>
          </article>
        </section>

        <section className="dc-orders__list">
          <h3>Semua pesanan</h3>
          <div className="dc-orders__filters" role="tablist" aria-label="Filter pesanan">
            {[
              ["all", `Semua (${orders.length})`],
              ["done", `Selesai (${doneCount})`],
              ["cancelled", `Dibatalkan (${cancelledCount})`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={filter === key ? "is-active" : ""}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="dc-orders__table-wrap">
            <table className="dc-orders__table">
              <thead>
                <tr>
                  <th>Pelanggan / No. pesanan</th>
                  <th>Kanal</th>
                  <th>Jumlah</th>
                  <th>Status</th>
                  <th>Total</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan="6" className="dc-orders__empty">
                      Memuat daftar pesanan dari database...
                    </td>
                  </tr>
                )}
                {!loading && error && (
                  <tr>
                    <td colSpan="6" className="dc-orders__empty">
                      {error}
                    </td>
                  </tr>
                )}
                {!loading &&
                  !error &&
                  visibleOrders.map((order) => {
                    const isDone = order.status === "selesai";
                    return (
                      <tr key={order.id}>
                        <td>
                          <strong>
                            {order.nama_pelanggan ||
                              order.nama_produk ||
                              "Pelanggan Umum"}
                          </strong>
                          <small>
                            #{order.kode_transaksi} ·{" "}
                            {formatShortIndonesianDate(order.tanggal_penjualan)}
                          </small>
                        </td>
                        <td>{order.kanal_penjualan || "-"}</td>
                        <td>
                          {order.jumlah_terjual}{" "}
                          {order.satuan_produk || "bungkus"}
                        </td>
                        <td>
                          <span
                            className={`dc-orders__status dc-orders__status--${
                              isDone ? "done" : "pending"
                            }`}
                          >
                            {isDone ? "Selesai" : "Dibatalkan"}
                          </span>
                        </td>
                        <td className="dc-orders__total">
                          {formatRupiah(order.total_penjualan)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="dc-orders__action"
                            onClick={() => openOrderDetail(order)}
                          >
                            Rincian
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                {!loading && !error && visibleOrders.length === 0 && (
                  <tr>
                    <td colSpan="6" className="dc-orders__empty">
                      Tidak ada pesanan tercatat pada periode dan status ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="dc-orders__footnote">
            Menampilkan {visibleOrders.length} dari {orders.length} transaksi
            penjualan ({monthLabel})
          </p>
        </section>
      </main>

      {selectedOrder && (
        <div
          className="dc-orders__overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedOrder(null);
          }}
        >
          <section
            className="dc-orders__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dc-order-title"
          >
            <button
              type="button"
              className="dc-orders__close"
              aria-label="Tutup rincian"
              onClick={() => setSelectedOrder(null)}
            >
              <Icon name="close" />
            </button>
            <span className="dc-orders__dialog-label">Rincian pesanan</span>
            <h2 id="dc-order-title">#{selectedOrder.kode_transaksi}</h2>
            <dl>
              <div>
                <dt>Pelanggan</dt>
                <dd>{selectedOrder.nama_pelanggan || "Pelanggan Umum"}</dd>
              </div>
              <div>
                <dt>Produk</dt>
                <dd>{selectedOrder.nama_produk || "-"}</dd>
              </div>
              <div>
                <dt>Kanal penjualan</dt>
                <dd>{selectedOrder.kanal_penjualan || "-"}</dd>
              </div>
              <div>
                <dt>Metode pembayaran</dt>
                <dd>{selectedOrder.metode_pembayaran || "-"}</dd>
              </div>
              <div>
                <dt>Tanggal</dt>
                <dd>
                  {formatShortIndonesianDate(selectedOrder.tanggal_penjualan)}
                </dd>
              </div>
              <div>
                <dt>Jumlah</dt>
                <dd>
                  {selectedOrder.jumlah_terjual}{" "}
                  {selectedOrder.satuan_produk || "bungkus"} ×{" "}
                  {formatRupiah(selectedOrder.harga_satuan)}
                </dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  {selectedOrder.status === "selesai" ? "Selesai" : "Dibatalkan"}
                </dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{formatRupiah(selectedOrder.total_penjualan)}</dd>
              </div>
              {selectedOrder.catatan && (
                <div>
                  <dt>Catatan</dt>
                  <dd>{selectedOrder.catatan}</dd>
                </div>
              )}
            </dl>
            {detailError && (
              <p className="dc-auth__logout-error" role="alert">
                {detailError}
              </p>
            )}
            {selectedOrder.status === "selesai" && (
              <button
                type="button"
                className="dc-orders__action"
                disabled={actionBusyId === selectedOrder.id}
                onClick={() => handleCancelOrder(selectedOrder.id)}
                style={{ marginBottom: "10px" }}
              >
                {actionBusyId === selectedOrder.id
                  ? "Membatalkan..."
                  : "Batalkan transaksi"}
              </button>
            )}
            <button
              type="button"
              className="dc-orders__action dc-orders__action--primary"
              onClick={() => setSelectedOrder(null)}
            >
              Tutup
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
