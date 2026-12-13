"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  dashboardApi,
  estimasiApi,
  formatApiError,
  formatRupiah,
  formatShortIndonesianDate,
  formatYearMonthLabel,
  getCurrentYearMonth,
  getRecentMonthOptions,
} from "@/lib/api";
import { useAdminSession } from "./AdminSessionContext";
import LogoutButton from "./LogoutButton";

function IconBase({ children, size = 18 }) {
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
      {children}
    </svg>
  );
}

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
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7" />
      <path d="M10.5 20a2 2 0 0 0 3 0" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  sparkle: (
    <>
      <path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9 12 3.5Z" />
      <path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" />
    </>
  ),
  trendUp: (
    <>
      <path d="M4 16 10 10l3 3 7-7" />
      <path d="M14 6h6v6" />
    </>
  ),
  trendDown: (
    <>
      <path d="M4 8 10 14l3-3 7 7" />
      <path d="M14 18h6v-6" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 9h18" />
      <path d="M16 13.5h2" />
    </>
  ),
  arrowRight: (
    <>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </>
  ),
  arrowDown: <path d="M12 5v14M6 13l6 6 6-6" />,
  arrowUp: <path d="M12 19V5M6 11l6-6 6 6" />,
};

const PRIMARY_NAV = [
  { label: "Beranda", icon: "home", href: "/dashboard", active: true },
  { label: "Pencatatan", icon: "notebook", href: "/dashboard/pencatatan" },
  { label: "Pesanan", icon: "bag", href: "/dashboard/pesanan" },
  { label: "Laporan", icon: "chart", href: "/dashboard/laporan" },
];

const SECONDARY_NAV = [
  { label: "Settings", icon: "gear", href: "/dashboard/settings" },
  { label: "Bantuan", icon: "help", href: "/dashboard/bantuan" },
];

const JENIS_TRANSAKSI_LABELS = {
  penjualan: "Penjualan",
  pembelian_bahan_baku: "Belanja bahan baku",
  biaya_operasional: "Biaya operasional",
};

export default function DashboardHomeClient() {
  const admin = useAdminSession();
  const ownerName = admin?.nama || "Eka Cia";

  const monthOptions = useMemo(() => getRecentMonthOptions(12), []);
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentYearMonth());
  const [summary, setSummary] = useState(null);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [latestEstimasi, setLatestEstimasi] = useState(null);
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
          dashboardApi.summary(periodQuery),
          dashboardApi.recentTransactions({ ...periodQuery, limit: 5 }),
          estimasiApi.list({ limit: 1 }),
        ]);
      })
      .then((results) => {
        if (!active || !results) return;
        const [summaryPayload, recentPayload, estimasiPayload] = results;
        setSummary(summaryPayload?.data || null);
        setRecentTransactions(recentPayload?.data?.items || []);
        setLatestEstimasi(estimasiPayload?.data?.items?.[0] || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(formatApiError(err, "Gagal memuat ringkasan dashboard."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedMonth]);

  const monthLabel = formatYearMonthLabel(selectedMonth);
  const keuangan = summary?.keuangan || {
    total_penjualan: 0,
    total_pembelian_bahan_baku: 0,
    total_biaya_operasional: 0,
    total_pengeluaran: 0,
    laba_rugi_operasional: 0,
  };
  const transaksi = summary?.transaksi || {
    jumlah_transaksi_penjualan: 0,
    jumlah_transaksi_penjualan_dibatalkan: 0,
    jumlah_pembelian_terkonfirmasi: 0,
    jumlah_biaya_operasional_aktif: 0,
    total_pouch_terjual: 0,
  };
  const produksi = summary?.produksi || {
    total_pouch_diproduksi: 0,
    stok_produk_jadi_tersedia_saat_ini: 0,
  };

  const totalActiveTransactions =
    Number(transaksi.jumlah_transaksi_penjualan || 0) +
    Number(transaksi.jumlah_pembelian_terkonfirmasi || 0) +
    Number(transaksi.jumlah_biaya_operasional_aktif || 0);

  return (
    <div className="dc-dash dc-dash--record">
      <aside className="dc-dash__sidebar">
        <Link href="/" className="dc-dash__brand" aria-label="Dapoer Cia">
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
          {PRIMARY_NAV.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`dc-dash__nav-item${
                item.active ? " dc-dash__nav-item--active" : ""
              }`}
              aria-current={item.active ? "page" : undefined}
            >
              <IconBase size={17}>{ICONS[item.icon]}</IconBase>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <nav
          className="dc-dash__nav dc-dash__nav--secondary"
          aria-label="Menu lainnya"
        >
          <p className="dc-dash__nav-group">Lainnya</p>
          {SECONDARY_NAV.map((item) => (
            <Link key={item.label} href={item.href} className="dc-dash__nav-item">
              <IconBase size={17}>{ICONS[item.icon]}</IconBase>
              <span>{item.label}</span>
            </Link>
          ))}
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

      <main className="dc-dash__main dc-record">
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
              <IconBase size={18}>{ICONS.bell}</IconBase>
            </button>
            <span className="dc-record__avatar">
              <Image
                src="/images/ibu-eka-card.png"
                alt={`Foto ${ownerName}`}
                fill
                sizes="40px"
              />
            </span>
            <span className="dc-record__owner">
              <strong>{ownerName}</strong>
              <small>Pemilik</small>
            </span>
          </div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head">
          <div>
            <h2>Beranda</h2>
            <p>
              {loading
                ? "Memuat ringkasan usaha dari database..."
                : error
                ? "Gagal mengambil ringkasan usaha dari server."
                : `Ringkasan usaha · Data transaksi aktual (${monthLabel}).`}
            </p>
          </div>
          <label className="dc-dash__month">
            <IconBase size={16}>{ICONS.calendar}</IconBase>
            <select
              aria-label="Pilih bulan ringkasan beranda"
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
            <IconBase size={14}>{ICONS.chevron}</IconBase>
          </label>
        </div>

        <section className="dc-dash__banner" aria-label="Status data">
          <span className="dc-dash__banner-icon">
            <IconBase size={20}>{ICONS.sparkle}</IconBase>
          </span>
          <div className="dc-dash__banner-body">
            <div className="dc-dash__badges">
              <span className="dc-dash__badge">
                {error
                  ? "Gangguan koneksi"
                  : loading
                  ? "Memuat data"
                  : "Data aktual"}
              </span>
              <span className="dc-dash__badge dc-dash__badge--muted">
                {error
                  ? "Periksa koneksi backend"
                  : "Terhubung ke PostgreSQL"}
              </span>
            </div>
            <p role={error ? "alert" : "status"}>
              {error
                ? error
                : loading
                ? "Mengambil ringkasan keuangan, produksi, dan riwayat transaksi..."
                : totalActiveTransactions > 0
                ? `${totalActiveTransactions} transaksi aktif tercatat pada ${monthLabel}. Draft belanja baru memengaruhi laporan setelah dikonfirmasi.`
                : `Belum ada transaksi tercatat pada ${monthLabel}. Mulai catat belanja bahan atau produksi hari ini.`}
            </p>
          </div>
          <Link
            href="/dashboard/pencatatan"
            className="dc-dash__btn dc-dash__btn--red"
          >
            Catat belanja
          </Link>
        </section>

        <section className="dc-dash__stats" aria-label="Ringkasan angka">
          <article className="dc-dash__stat">
            <span className="dc-dash__stat-icon">
              <IconBase size={16}>{ICONS.trendUp}</IconBase>
            </span>
            <p className="dc-dash__stat-label">Total penjualan</p>
            <p className="dc-dash__stat-value">
              {loading ? "Memuat..." : formatRupiah(keuangan.total_penjualan)}
            </p>
            <p className="dc-dash__stat-note">
              {selectedMonth === "all"
                ? "Seluruh periode"
                : `Bulan ${monthLabel}`}
            </p>
          </article>

          <article className="dc-dash__stat">
            <span className="dc-dash__stat-icon">
              <IconBase size={16}>{ICONS.trendDown}</IconBase>
            </span>
            <p className="dc-dash__stat-label">Total pengeluaran</p>
            <p className="dc-dash__stat-value">
              {loading ? "Memuat..." : formatRupiah(keuangan.total_pengeluaran)}
            </p>
            <p className="dc-dash__stat-note">
              Belanja {formatRupiah(keuangan.total_pembelian_bahan_baku)} ·
              Operasional {formatRupiah(keuangan.total_biaya_operasional)}
            </p>
          </article>

          <article className="dc-dash__stat dc-dash__stat--green">
            <span className="dc-dash__stat-icon">
              <IconBase size={16}>{ICONS.wallet}</IconBase>
            </span>
            <p className="dc-dash__stat-label">Uang bersih</p>
            <p className="dc-dash__stat-value">
              {loading
                ? "Memuat..."
                : formatRupiah(keuangan.laba_rugi_operasional)}
            </p>
            <p className="dc-dash__stat-note">Penjualan − pengeluaran</p>
          </article>
        </section>

        <section className="dc-dash__row" aria-label="Produksi dan pesanan">
          <article className="dc-dash__card">
            <header className="dc-dash__card-head">
              <h3>Estimasi produksi</h3>
              <span className="dc-dash__chip">
                {latestEstimasi
                  ? latestEstimasi.hasil_prediksi?.menggunakan_ai
                    ? "AI"
                    : "Resep"
                  : "Kosong"}
              </span>
            </header>
            {latestEstimasi ? (
              <>
                <p className="dc-dash__card-value">
                  {latestEstimasi.jumlah_target_pouch}{" "}
                  <span>
                    {latestEstimasi.satuan_produk || "pouch"}{" "}
                    {(latestEstimasi.nama_produk || "").toLowerCase()}
                  </span>
                </p>
                <div className="dc-dash__meta-row">
                  <span className="dc-dash__meta">
                    {latestEstimasi.nama_produk || "Produk"} (Resep v
                    {latestEstimasi.resep_versi || 1})
                  </span>
                  <span className="dc-dash__meta dc-dash__meta--gray">
                    Status: {latestEstimasi.status}
                  </span>
                </div>
                <p className="dc-dash__card-text">
                  Biaya bahan{" "}
                  <strong>
                    {formatRupiah(
                      latestEstimasi.hasil_prediksi?.ringkasan
                        ?.total_biaya_bahan ?? 0
                    )}
                  </strong>{" "}
                  · HPP{" "}
                  <strong>
                    {formatRupiah(
                      latestEstimasi.hasil_prediksi?.ringkasan
                        ?.biaya_bahan_per_pouch ?? 0
                    )}
                  </strong>
                </p>
              </>
            ) : (
              <>
                <p className="dc-dash__card-value">
                  0 <span>estimasi tersimpan</span>
                </p>
                <div className="dc-dash__meta-row">
                  <span className="dc-dash__meta dc-dash__meta--gray">
                    {loading
                      ? "Memuat estimasi..."
                      : "Belum ada estimasi produksi di database"}
                  </span>
                </div>
                <p className="dc-dash__card-text">
                  Biaya <strong>Rp 0</strong> · HPP <strong>Rp 0</strong>
                </p>
              </>
            )}
            <Link href="/dashboard/pencatatan" className="dc-dash__link">
              Lihat estimasi
              <IconBase size={15}>{ICONS.arrowRight}</IconBase>
            </Link>
          </article>

          <article className="dc-dash__card">
            <header className="dc-dash__card-head">
              <h3>Pesanan</h3>
            </header>
            <div className="dc-dash__order-stats">
              <div className="dc-dash__order-stat">
                <p className="dc-dash__order-num">
                  {loading
                    ? "-"
                    : transaksi.jumlah_transaksi_penjualan_dibatalkan}
                </p>
                <p className="dc-dash__order-lbl">Dibatalkan</p>
              </div>
              <div className="dc-dash__order-stat">
                <p className="dc-dash__order-num">
                  {loading ? "-" : transaksi.jumlah_transaksi_penjualan}
                </p>
                <p className="dc-dash__order-lbl">Selesai</p>
              </div>
            </div>
            <Link href="/dashboard/pesanan" className="dc-dash__link">
              Lihat pesanan
              <IconBase size={15}>{ICONS.arrowRight}</IconBase>
            </Link>
          </article>
        </section>

        <section className="dc-dash__card dc-dash__history">
          <header className="dc-dash__history-head">
            <div>
              <h3>Riwayat transaksi</h3>
              <p className="dc-dash__muted">
                Penjualan, belanja bahan &amp; operasional ({monthLabel})
              </p>
            </div>
            <Link href="/dashboard/laporan" className="dc-dash__link">
              Lihat laporan
              <IconBase size={15}>{ICONS.arrowRight}</IconBase>
            </Link>
          </header>

          <ul className="dc-dash__tx-list">
            {loading && (
              <li className="dc-dash__tx">
                <div className="dc-dash__tx-body">
                  <p>Memuat riwayat transaksi...</p>
                  <span>Mengambil data terbaru dari server</span>
                </div>
              </li>
            )}

            {!loading && error && (
              <li className="dc-dash__tx">
                <div className="dc-dash__tx-body">
                  <p>Riwayat transaksi tidak dapat dimuat</p>
                  <span>{error}</span>
                </div>
              </li>
            )}

            {!loading && !error && recentTransactions.length === 0 && (
              <li className="dc-dash__tx">
                <div className="dc-dash__tx-body">
                  <p>Belum ada riwayat transaksi</p>
                  <span>Tidak ada transaksi tercatat pada {monthLabel}</span>
                </div>
                <span className="dc-dash__status">Kosong</span>
              </li>
            )}

            {!loading &&
              !error &&
              recentTransactions.map((tx) => {
                const tone = tx.arah_kas === "masuk" ? "in" : "out";
                const jenisLabel =
                  JENIS_TRANSAKSI_LABELS[tx.jenis_transaksi] ||
                  tx.jenis_transaksi;
                const isCancelled = tx.status === "dibatalkan";
                return (
                  <li
                    key={`${tx.jenis_transaksi}-${tx.id}`}
                    className="dc-dash__tx"
                  >
                    <span
                      className={`dc-dash__tx-icon dc-dash__tx-icon--${tone}`}
                    >
                      <IconBase size={16}>
                        {tone === "in" ? ICONS.arrowDown : ICONS.arrowUp}
                      </IconBase>
                    </span>
                    <div className="dc-dash__tx-body">
                      <p>{tx.deskripsi}</p>
                      <span>
                        {jenisLabel} · {formatShortIndonesianDate(tx.tanggal)} ·{" "}
                        {tx.status}
                      </span>
                    </div>
                    {isCancelled ? (
                      <span className="dc-dash__status">Dibatalkan</span>
                    ) : (
                      <span
                        className={`dc-dash__amount dc-dash__amount--${tone}`}
                      >
                        {tone === "in" ? "+" : "-"} {formatRupiah(tx.nominal)}
                      </span>
                    )}
                  </li>
                );
              })}
          </ul>

          <p className="dc-dash__footnote">
            Stok produk jadi tersedia:{" "}
            {produksi.stok_produk_jadi_tersedia_saat_ini} pouch · Total produksi
            selesai ({monthLabel}): {produksi.total_pouch_diproduksi} pouch ·
            Terjual: {transaksi.total_pouch_terjual} pouch.
          </p>
        </section>
      </main>
    </div>
  );
}
