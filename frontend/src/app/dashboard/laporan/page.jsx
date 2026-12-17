"use client";

import { useEffect, useMemo, useState } from "react";
import {
  formatApiError,
  formatRupiah,
  formatShortIndonesianDate,
  formatYearMonthLabel,
  getCurrentYearMonth,
  getRecentMonthOptions,
  laporanApi,
} from "@/lib/api";
import { useAdminSession } from "../AdminSessionContext";
import DashboardSidebar from "../DashboardSidebar";
import ProfileAvatar from "../ProfileAvatar";

function Icon({ name, size = 17 }) {
  const paths = {
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7m-7.5 12a2 2 0 0 0 3 0" />
      </>
    ),
    calendar: (
      <>
        <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
        <path d="M8 3v4m8-4v4m-12.5 3h17" />
      </>
    ),
    down: <path d="m7 10 5 5 5-5" />,
    download: (
      <>
        <path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5" />
        <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
      </>
    ),
    printer: (
      <>
        <path d="M6 9V4h12v5" />
        <rect x="4" y="9" width="16" height="8" rx="2" />
        <path d="M6 14h12v6H6z" />
      </>
    ),
  };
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
    >
      {paths[name]}
    </svg>
  );
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function LaporanPage() {
  const admin = useAdminSession();
  const ownerName = admin?.nama || "Eka Cia";

  const monthOptions = useMemo(() => getRecentMonthOptions(12), []);
  const [selectedMonth, setSelectedMonth] = useState(() =>
    getCurrentYearMonth()
  );
  const [labaRugi, setLabaRugi] = useState(null);
  const [productSales, setProductSales] = useState([]);
  const [expenseItems, setExpenseItems] = useState([]);
  const [latestSale, setLatestSale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const periodQuery = selectedMonth === "all" ? {} : { bulan: selectedMonth };

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        setError("");
        return Promise.all([
          laporanApi.labaRugi(periodQuery),
          laporanApi.produkTerjual({ ...periodQuery, limit: 100 }),
          laporanApi.pengeluaran({ ...periodQuery, limit: 100 }),
          laporanApi.penjualan({ ...periodQuery, limit: 1 }),
        ]);
      })
      .then((results) => {
        if (!active || !results) return;
        const [lrRes, prodRes, expRes, saleRes] = results;
        setLabaRugi(lrRes?.data?.ringkasan || null);
        setProductSales(prodRes?.data?.items || []);
        setExpenseItems(expRes?.data?.items || []);
        setLatestSale(saleRes?.data?.items?.[0] || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          formatApiError(err, "Gagal memuat laporan keuangan dari server.")
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedMonth]);

  const monthLabel = formatYearMonthLabel(selectedMonth);
  const totalSales = Number(labaRugi?.total_penjualan ?? 0);
  const totalExpenses = Number(labaRugi?.total_pengeluaran ?? 0);
  const totalRawMaterialPurchases = Number(
    labaRugi?.total_pembelian_bahan_baku ?? 0
  );
  const totalOperationalExpenses = Number(
    labaRugi?.total_biaya_operasional ?? 0
  );
  const netIncome = Number(labaRugi?.laba_rugi_operasional ?? 0);

  const flowBase = Math.max(1, totalSales + totalExpenses);
  const salesShare = Math.round((totalSales / flowBase) * 100);
  const expenseShare = 100 - salesShare;

  function handleDownloadExcel() {
    const rows = [
      ["Laporan Keuangan Dapoer Cia", monthLabel],
      ["Pemilik", ownerName],
      [],
      ["RINGKASAN KEUANGAN", "Nominal (Rp)"],
      ["Total Pemasukan (Penjualan)", totalSales],
      ["Total Pengeluaran", totalExpenses],
      ["- Belanja Bahan Baku", totalRawMaterialPurchases],
      ["- Biaya Operasional", totalOperationalExpenses],
      ["Uang Bersih (Laba / Rugi)", netIncome],
      [],
      ["RINCIAN PENJUALAN", "Jumlah Terjual", "Satuan", "Jumlah Transaksi", "Total (Rp)"],
      ...(productSales.length > 0
        ? productSales.map((item) => [
            item.nama_produk,
            item.total_pouch_terjual,
            item.satuan_produk || "bungkus",
            item.jumlah_transaksi,
            Number(item.total_penjualan ?? 0),
          ])
        : [["Belum ada penjualan tercatat", 0, "-", 0, 0]]),
      [],
      ["RINCIAN PENGELUARAN", "Kategori", "Tanggal", "Nominal (Rp)"],
      ...(expenseItems.length > 0
        ? expenseItems.map((item) => [
            item.keterangan,
            item.label_kategori,
            item.tanggal || "-",
            Number(item.nominal ?? 0),
          ])
        : [["Belum ada pengeluaran tercatat", "-", "-", 0]]),
    ];

    const csvBody = rows
      .map((line) => line.map(escapeCsvCell).join(","))
      .join("\r\n");
    const blob = new Blob(["\uFEFF" + csvBody], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `laporan-keuangan-dapoer-cia-${selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleDownloadPdf() {
    window.print();
  }

  return (
    <div className="dc-dash dc-dash--record">
      <DashboardSidebar active="laporan" />

      <main className="dc-dash__main dc-record dc-finance">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting">
            <h1>Halo, {ownerName}!</h1>
            <p>Selamat datang di Dapoer Cia</p>
          </div>
          <div className="dc-dash__actions">
            <button
              type="button"
              className="dc-dash__icon-btn"
              aria-label="Notifikasi"
            >
              <Icon name="bell" size={18} />
            </button>
            <ProfileAvatar ownerName={ownerName} />
            <span className="dc-record__owner">
              <strong>{ownerName}</strong>
              <small>Pemilik</small>
            </span>
          </div>
        </header>

        <div className="dc-finance__print-head">
          <h2>Laporan Keuangan Dapoer Cia</h2>
          <p>
            Periode: {monthLabel} · Pemilik: {ownerName}
          </p>
        </div>

        <div className="dc-dash__page-head dc-record__page-head dc-finance__heading">
          <div>
            <h2>Laporan keuangan</h2>
            <p role={error ? "alert" : undefined}>
              {loading
                ? "Memuat laporan transaksi dari database..."
                : error
                ? error
                : `Ringkasan pemasukan & pengeluaran · ${monthLabel}`}
            </p>
          </div>

          <div className="dc-finance__toolbar">
            <label className="dc-finance__month">
              <Icon name="calendar" size={16} />
              <select
                aria-label="Pilih bulan laporan"
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(event.target.value)}
              >
                <option value="all">Semua periode</option>
                {monthOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <Icon name="down" size={14} />
            </label>

            <button
              type="button"
              className="dc-finance__export-btn"
              onClick={handleDownloadExcel}
              disabled={loading}
            >
              <Icon name="download" size={16} />
              <span>Excel (.csv)</span>
            </button>

            <button
              type="button"
              className="dc-finance__export-btn dc-finance__export-btn--primary"
              onClick={handleDownloadPdf}
              disabled={loading}
            >
              <Icon name="printer" size={16} />
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        <section
          className="dc-finance__metrics dc-finance__metrics--simple"
          aria-label="Ringkasan keuangan"
        >
          <article className="dc-finance__metric">
            <span>Uang masuk (Penjualan)</span>
            <strong>{loading ? "Memuat..." : formatRupiah(totalSales)}</strong>
            <small>Total dari pesanan selesai</small>
          </article>
          <article className="dc-finance__metric">
            <span>Uang keluar (Pengeluaran)</span>
            <strong>
              {loading ? "Memuat..." : formatRupiah(totalExpenses)}
            </strong>
            <small>
              Bahan {formatRupiah(totalRawMaterialPurchases)} · Operasional{" "}
              {formatRupiah(totalOperationalExpenses)}
            </small>
          </article>
          <article
            className={`dc-finance__metric ${
              netIncome >= 0
                ? "dc-finance__metric--green"
                : "dc-finance__metric--loss"
            }`}
          >
            <span>{netIncome >= 0 ? "Untung bersih" : "Selisih bersih"}</span>
            <strong>{loading ? "Memuat..." : formatRupiah(netIncome)}</strong>
            <small>Uang masuk − uang keluar</small>
          </article>
        </section>

        <section
          className="dc-finance__overview"
          aria-label="Perbandingan pemasukan dan pengeluaran"
        >
          <div className="dc-finance__overview-head">
            <div>
              <h3>Ringkasan arus kas · {monthLabel}</h3>
              <p>
                {netIncome >= 0
                  ? `Pemasukan lebih besar ${formatRupiah(netIncome)} dibanding pengeluaran.`
                  : `Pengeluaran lebih besar ${formatRupiah(Math.abs(netIncome))} dibanding pemasukan.`}
              </p>
            </div>
            <span
              className={`dc-finance__status-pill${
                netIncome >= 0 ? " is-profit" : " is-loss"
              }`}
            >
              {netIncome >= 0 ? "Surplus" : "Defisit"}
            </span>
          </div>
          <div className="dc-finance__bar" aria-hidden="true">
            <div
              className="dc-finance__bar-in"
              style={{ width: `${salesShare}%` }}
            />
            <div
              className="dc-finance__bar-out"
              style={{ width: `${expenseShare}%` }}
            />
          </div>
          <div className="dc-finance__bar-legend">
            <span>
              <i className="is-in" /> Pemasukan ({salesShare}%)
            </span>
            <span>
              <i className="is-out" /> Pengeluaran ({expenseShare}%)
            </span>
          </div>
        </section>

        <section className="dc-finance__columns">
          <article className="dc-finance__panel">
              <header className="dc-finance__panel-heading">
                <h3>Rincian uang masuk</h3>
                <p>Penjualan produk pada {monthLabel}</p>
              </header>
              <ul className="dc-finance__entries">
                {loading && (
                  <li>
                    <div>
                      <strong>Memuat rincian penjualan...</strong>
                      <small>Mengambil data produk terjual</small>
                    </div>
                  </li>
                )}
                {!loading && error && (
                  <li>
                    <div>
                      <strong>Gagal memuat rincian penjualan</strong>
                      <small>{error}</small>
                    </div>
                  </li>
                )}
                {!loading && !error && productSales.length === 0 && (
                  <li>
                    <div>
                      <strong>Belum ada penjualan tercatat</strong>
                      <small>Tidak ada produk terjual pada {monthLabel}</small>
                    </div>
                    <b>{formatRupiah(0)}</b>
                  </li>
                )}
                {!loading &&
                  !error &&
                  productSales.map((item) => (
                    <li key={item.produk_id}>
                      <div>
                        <strong>{item.nama_produk}</strong>
                        <small>
                          {item.total_pouch_terjual}{" "}
                          {item.satuan_produk || "bungkus"} ·{" "}
                          {item.jumlah_transaksi} transaksi
                        </small>
                      </div>
                      <b className="is-in">
                        + {formatRupiah(item.total_penjualan)}
                      </b>
                    </li>
                  ))}
              </ul>
              <div className="dc-finance__total">
                <span>Total uang masuk</span>
                <strong>{formatRupiah(totalSales)}</strong>
              </div>
            </article>

          <article className="dc-finance__panel dc-finance__expenses">
            <header className="dc-finance__panel-heading">
              <h3>Rincian uang keluar</h3>
              <p>Belanja bahan baku &amp; operasional pada {monthLabel}</p>
            </header>
            <ul className="dc-finance__entries">
              {loading && (
                <li>
                  <div>
                    <strong>Memuat rincian pengeluaran...</strong>
                    <small>Mengambil data pembelian dan operasional</small>
                  </div>
                </li>
              )}
              {!loading && error && (
                <li>
                  <div>
                    <strong>Gagal memuat pengeluaran</strong>
                    <small>{error}</small>
                  </div>
                </li>
              )}
              {!loading && !error && expenseItems.length === 0 && (
                <li>
                  <div>
                    <strong>Belum ada pengeluaran tercatat</strong>
                    <small>
                      Tidak ada belanja bahan atau biaya operasional pada{" "}
                      {monthLabel}
                    </small>
                  </div>
                  <b>{formatRupiah(0)}</b>
                </li>
              )}
              {!loading &&
                !error &&
                expenseItems.map((item) => (
                  <li key={`${item.jenis_pengeluaran}-${item.id}`}>
                    <div>
                      <strong>{item.keterangan}</strong>
                      <small>
                        {item.label_kategori} ·{" "}
                        {formatShortIndonesianDate(item.tanggal)}
                      </small>
                    </div>
                    <b className="is-out">- {formatRupiah(item.nominal)}</b>
                  </li>
                ))}
            </ul>
            <div className="dc-finance__total dc-finance__total--expense">
              <span>Total uang keluar</span>
              <strong>{formatRupiah(totalExpenses)}</strong>
            </div>
          </article>
        </section>

        {latestSale && (
          <article className="dc-finance__sample">
            <div>
              <h3>Transaksi penjualan terbaru</h3>
              <p>
                {latestSale.nama_produk} ({latestSale.jumlah_terjual}{" "}
                {latestSale.satuan_produk || "bungkus"}) ·{" "}
                {latestSale.nama_pelanggan || latestSale.kanal_penjualan}
              </p>
              <small>
                #{latestSale.kode_transaksi} ·{" "}
                {formatShortIndonesianDate(latestSale.tanggal_penjualan)} ·
                Kanal {latestSale.kanal_penjualan}
              </small>
            </div>
            <strong>+ {formatRupiah(latestSale.total_penjualan)}</strong>
          </article>
        )}
      </main>
    </div>
  );
}
