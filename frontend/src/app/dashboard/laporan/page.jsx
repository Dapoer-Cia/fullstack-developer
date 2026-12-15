"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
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

function Icon({ name, size = 17 }) {
  const paths = {
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7m-7.5 12a2 2 0 0 0 3 0" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M8 3v4m8-4v4m-12.5 3h17" /></>,
    down: <path d="m7 10 5 5 5-5" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export default function LaporanPage() {
  const admin = useAdminSession();
  const ownerName = admin?.nama || "Eka Cia";

  const monthOptions = useMemo(() => getRecentMonthOptions(12), []);
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentYearMonth());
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
          laporanApi.produkTerjual({ ...periodQuery, limit: 20 }),
          laporanApi.pengeluaran({ ...periodQuery, limit: 20 }),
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
        setError(formatApiError(err, "Gagal memuat laporan keuangan dari server."));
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

  return (
    <div className="dc-dash dc-dash--record">
      <DashboardSidebar active="laporan" />

      <main className="dc-dash__main dc-record dc-finance">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting"><h1>Halo, {ownerName}!</h1><p>Selamat datang di Dapoer Cia</p></div>
          <div className="dc-dash__actions"><button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><Icon name="bell" size={18} /></button><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt={`Foto ${ownerName}`} fill sizes="40px" /></span><span className="dc-record__owner"><strong>{ownerName}</strong><small>Pemilik</small></span></div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head dc-finance__heading">
          <div>
            <h2>Laporan keuangan</h2>
            <p role={error ? "alert" : undefined}>
              {loading
                ? "Memuat laporan transaksi dari database..."
                : error
                ? error
                : `Ringkasan transaksi aktual · ${monthLabel}`}
            </p>
          </div>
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
        </div>

        <section className="dc-finance__metrics" aria-label="Ringkasan keuangan">
          <article className="dc-finance__metric">
            <span>Total penjualan</span>
            <strong>{loading ? "Memuat..." : formatRupiah(totalSales)}</strong>
            <small>Uang dari penjualan selesai</small>
          </article>
          <article className="dc-finance__metric">
            <span>Total pengeluaran</span>
            <strong>{loading ? "Memuat..." : formatRupiah(totalExpenses)}</strong>
            <small>Belanja bahan + operasional</small>
          </article>
          <article className="dc-finance__metric">
            <span>Belanja bahan baku</span>
            <strong>
              {loading ? "Memuat..." : formatRupiah(totalRawMaterialPurchases)}
            </strong>
            <small>
              Biaya operasional: {formatRupiah(totalOperationalExpenses)}
            </small>
          </article>
          <article className="dc-finance__metric dc-finance__metric--green">
            <span>Uang bersih</span>
            <strong>{loading ? "Memuat..." : formatRupiah(netIncome)}</strong>
            <small>Penjualan − pengeluaran</small>
          </article>
        </section>

        <section className="dc-finance__columns">
          <div className="dc-finance__left-column">
            <article className="dc-finance__panel">
              <header className="dc-finance__panel-heading">
                <h3>Rincian penjualan</h3>
                <p>{monthLabel} · Berdasarkan produk terjual</p>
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
                      <b>{formatRupiah(item.total_penjualan)}</b>
                    </li>
                  ))}
              </ul>
              <div className="dc-finance__total">
                <span>Total penjualan</span>
                <strong>{formatRupiah(totalSales)}</strong>
              </div>
            </article>
            <article className="dc-finance__net-callout">
              <strong>Uang bersih periode ini</strong>
              <p>
                {formatRupiah(totalSales)} − {formatRupiah(totalExpenses)} ={" "}
                {formatRupiah(netIncome)}
              </p>
            </article>
          </div>

          <article className="dc-finance__panel dc-finance__expenses">
            <header className="dc-finance__panel-heading">
              <h3>Pembelian &amp; pengeluaran</h3>
              <p>{monthLabel} · Belanja bahan baku &amp; operasional</p>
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
                    <b>{formatRupiah(item.nominal)}</b>
                  </li>
                ))}
            </ul>
            <div className="dc-finance__total dc-finance__total--expense">
              <span>Total pengeluaran</span>
              <strong>{formatRupiah(totalExpenses)}</strong>
            </div>
          </article>
        </section>

        <article className="dc-finance__sample">
          {latestSale ? (
            <>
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
            </>
          ) : (
            <>
              <div>
                <h3>Transaksi penjualan terbaru</h3>
                <p>
                  {loading
                    ? "Memuat transaksi terbaru..."
                    : `Belum ada transaksi penjualan pada ${monthLabel}`}
                </p>
                <small>
                  Transaksi penjualan yang tercatat di database akan tampil di
                  sini.
                </small>
              </div>
              <strong>{formatRupiah(0)}</strong>
            </>
          )}
        </article>
      </main>
    </div>
  );
}
