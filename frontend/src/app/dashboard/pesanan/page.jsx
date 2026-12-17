"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  batchApi,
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
import DashboardSidebar from "../DashboardSidebar";

function Icon({ name, size = 17 }) {
  const paths = {
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7m-7.5 12a2 2 0 0 0 3 0" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M8 3v4m8-4v4m-12.5 3h17" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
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
  const [statusBusyId, setStatusBusyId] = useState("");
  const [statusFeedback, setStatusFeedback] = useState("");
  const [detailError, setDetailError] = useState("");
  const [completionTarget, setCompletionTarget] = useState(null);
  const [batchOptions, setBatchOptions] = useState([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [hargaSatuanInput, setHargaSatuanInput] = useState("15000");
  const [completionError, setCompletionError] = useState("");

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

  const pendingCount = useMemo(
    () => orders.filter((order) => order.status === "menunggu_konfirmasi").length,
    [orders]
  );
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
    if (filter === "pending") {
      return orders.filter((order) => order.status === "menunggu_konfirmasi");
    }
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

  async function openCompletionDialog(order) {
    setCompletionTarget(order);
    setCompletionError("");
    setStatusFeedback("");
    setSelectedBatchId(order.batch_produksi_id || "");
    setHargaSatuanInput(
      Number(order.harga_satuan) > 0 ? String(order.harga_satuan) : "15000"
    );
    setBatchOptions([]);
    setBatchLoading(true);

    try {
      const res = await batchApi.list({
        status: "selesai",
        produk_id: order.produk_id,
        limit: 100,
      });
      const items = res?.data?.items || [];
      setBatchOptions(items);
      if (!order.batch_produksi_id && items.length > 0) {
        setSelectedBatchId(items[0].id);
      }
    } catch (err) {
      setCompletionError(
        formatApiError(err, "Gagal memuat daftar batch produksi selesai.")
      );
    } finally {
      setBatchLoading(false);
    }
  }

  function handleStatusSelectChange(order, nextStatus) {
    if (statusBusyId || order.status !== "menunggu_konfirmasi") return;
    if (nextStatus === "selesai") {
      openCompletionDialog(order);
    }
  }

  async function handleCompleteOrder(event) {
    event.preventDefault();
    if (!completionTarget || statusBusyId) return;

    const hargaSatuan = Number(hargaSatuanInput);
    if (!Number.isFinite(hargaSatuan) || hargaSatuan <= 0) {
      setCompletionError("Harga satuan harus berupa angka lebih besar dari 0.");
      return;
    }

    setCompletionError("");
    setStatusBusyId(completionTarget.id);

    try {
      const res = await penjualanApi.updateStatus(completionTarget.id, {
        status: "selesai",
        batch_produksi_id: selectedBatchId || null,
        harga_satuan: hargaSatuan,
      });
      const updated = res?.data?.penjualan;
      if (updated) {
        setOrders((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
        setSelectedOrder((prev) =>
          prev && prev.id === updated.id ? updated : prev
        );
      } else {
        await fetchOrders();
      }
      setStatusFeedback(
        `Pesanan #${completionTarget.kode_transaksi} berhasil diselesaikan.`
      );
      setCompletionTarget(null);
    } catch (err) {
      setCompletionError(
        formatApiError(err, "Gagal menyelesaikan pesanan.")
      );
    } finally {
      setStatusBusyId("");
    }
  }

  const monthLabel = formatYearMonthLabel(selectedMonth);

  return (
    <div className="dc-dash dc-dash--record">
      <DashboardSidebar active="pesanan" />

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
            <span>Belum diproses</span>
            <div>
              <strong>{loading ? "-" : pendingCount}</strong>
              <p>Pesanan masuk yang menunggu konfirmasi admin</p>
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
          {statusFeedback && (
            <p className="dc-orders__feedback" role="status">
              {statusFeedback}
            </p>
          )}
          <div className="dc-orders__filters" role="tablist" aria-label="Filter pesanan">
            {[
              ["all", `Semua (${orders.length})`],
              ["pending", `Belum diproses (${pendingCount})`],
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
                    const isPending = order.status === "menunggu_konfirmasi";
                    const statusLabel = isDone
                      ? "Selesai"
                      : isPending
                      ? "Belum diproses"
                      : "Dibatalkan";
                    const channelOrLocation = order.lokasi_pembeli
                      ? `${order.lokasi_pembeli} (${order.kanal_penjualan || "public_web"})`
                      : order.kanal_penjualan || "-";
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
                        <td>{channelOrLocation}</td>
                        <td>
                          {order.jumlah_terjual}{" "}
                          {order.satuan_produk || "bungkus"}
                        </td>
                        <td>
                          {order.status === "dibatalkan" ? (
                            <span className="dc-orders__status dc-orders__status--pending">
                              {statusLabel}
                            </span>
                          ) : (
                            <select
                              aria-label={`Ubah status pesanan ${order.kode_transaksi}`}
                              className={`dc-orders__status dc-orders__status--${
                                isDone ? "done" : "pending"
                              } dc-orders__status-select`}
                              value={order.status}
                              disabled={
                                isDone || statusBusyId === order.id
                              }
                              onChange={(event) =>
                                handleStatusSelectChange(
                                  order,
                                  event.target.value
                                )
                              }
                            >
                              <option value="menunggu_konfirmasi">
                                {statusBusyId === order.id
                                  ? "Memproses..."
                                  : "Belum diproses"}
                              </option>
                              <option value="selesai">Selesai</option>
                            </select>
                          )}
                        </td>
                        <td className="dc-orders__total">
                          {isPending ? "Menunggu harga" : formatRupiah(order.total_penjualan)}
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

      {completionTarget && (
        <div
          className="dc-orders__overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !statusBusyId) {
              setCompletionTarget(null);
            }
          }}
        >
          <section
            className="dc-orders__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dc-complete-order-title"
          >
            <button
              type="button"
              className="dc-orders__close"
              aria-label="Tutup konfirmasi penyelesaian"
              disabled={Boolean(statusBusyId)}
              onClick={() => {
                if (!statusBusyId) setCompletionTarget(null);
              }}
            >
              <Icon name="close" />
            </button>
            <span className="dc-orders__dialog-label">Konfirmasi penyelesaian</span>
            <h2 id="dc-complete-order-title">
              Selesaikan #{completionTarget.kode_transaksi}
            </h2>
            <dl>
              <div>
                <dt>Pelanggan</dt>
                <dd>{completionTarget.nama_pelanggan || "Pelanggan Umum"}</dd>
              </div>
              {completionTarget.lokasi_pembeli && (
                <div>
                  <dt>Lokasi</dt>
                  <dd>{completionTarget.lokasi_pembeli}</dd>
                </div>
              )}
              <div>
                <dt>Jumlah</dt>
                <dd>
                  {completionTarget.jumlah_terjual}{" "}
                  {completionTarget.satuan_produk || "pouch"}
                </dd>
              </div>
            </dl>
            <form className="dc-orders__complete-form" onSubmit={handleCompleteOrder}>
              <label className="dc-orders__complete-field">
                <span>Batch Produksi (Opsional untuk pesanan online)</span>
                <select
                  value={selectedBatchId}
                  onChange={(event) => setSelectedBatchId(event.target.value)}
                  disabled={batchLoading || Boolean(statusBusyId)}
                >
                  {batchLoading && <option value="">Memuat batch selesai...</option>}
                  {!batchLoading && (
                    <option value="">
                      {batchOptions.length === 0
                        ? "Tanpa batch produksi (belum ada batch selesai)"
                        : "Tanpa batch produksi"}
                    </option>
                  )}
                  {!batchLoading &&
                    batchOptions.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.kode_batch} · {batch.jumlah_produksi}{" "}
                        {completionTarget.satuan_produk || "pouch"} (
                        {formatShortIndonesianDate(batch.tanggal_produksi)})
                      </option>
                    ))}
                </select>
                {!batchLoading && batchOptions.length === 0 && (
                  <small style={{ color: "#667084", fontWeight: 400 }}>
                    Belum ada batch berstatus selesai. Pesanan online tetap dapat
                    diselesaikan tanpa batch produksi.
                  </small>
                )}
              </label>
              <label className="dc-orders__complete-field">
                <span>Harga Satuan (Rp)</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={hargaSatuanInput}
                  onChange={(event) => setHargaSatuanInput(event.target.value)}
                  disabled={Boolean(statusBusyId)}
                />
              </label>
              <p className="dc-orders__footnote" style={{ margin: 0 }}>
                Perkiraan total:{" "}
                <strong>
                  {formatRupiah(
                    (Number(completionTarget.jumlah_terjual) || 0) *
                      (Number(hargaSatuanInput) > 0 ? Number(hargaSatuanInput) : 0)
                  )}
                </strong>
              </p>
              {completionError && (
                <p className="dc-auth__logout-error" role="alert">
                  {completionError}
                </p>
              )}
              <div className="dc-orders__complete-actions">
                <button
                  type="button"
                  className="dc-orders__action"
                  disabled={Boolean(statusBusyId)}
                  onClick={() => setCompletionTarget(null)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="dc-orders__action dc-orders__action--primary"
                  disabled={batchLoading || Boolean(statusBusyId)}
                >
                  {statusBusyId === completionTarget.id
                    ? "Menyimpan..."
                    : "Simpan & Selesaikan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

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
              {selectedOrder.lokasi_pembeli && (
                <div>
                  <dt>Lokasi pembeli</dt>
                  <dd>{selectedOrder.lokasi_pembeli}</dd>
                </div>
              )}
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
                  {selectedOrder.status === "selesai"
                    ? "Selesai"
                    : selectedOrder.status === "menunggu_konfirmasi"
                    ? "Belum diproses"
                    : "Dibatalkan"}
                </dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>
                  {selectedOrder.status === "menunggu_konfirmasi"
                    ? "Menunggu konfirmasi admin"
                    : formatRupiah(selectedOrder.total_penjualan)}
                </dd>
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
            {(selectedOrder.status === "selesai" ||
              selectedOrder.status === "menunggu_konfirmasi") && (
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
