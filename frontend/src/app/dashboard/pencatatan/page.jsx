"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  estimasiApi,
  formatApiError,
  formatRupiah,
  formatShortIndonesianDate,
  pembelianApi,
  produkApi,
  satuanApi,
} from "@/lib/api";
import { useAdminSession } from "../AdminSessionContext";
import DashboardSidebar from "../DashboardSidebar";
import DraftPembelianSection from "./DraftPembelianSection";

function Icon({ name, size = 17 }) {
  const paths = {
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7m-7.5 12a2 2 0 0 0 3 0" /></>,
  };

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export default function PencatatanPage() {
  const admin = useAdminSession();
  const ownerName = admin?.nama || "Eka Cia";

  const [activeTab, setActiveTab] = useState("estimate");

  // --- Estimasi Produksi State ---
  const [products, setProducts] = useState([]);
  const [selectedProdukId, setSelectedProdukId] = useState("");
  const [pouchCount, setPouchCount] = useState("60");
  const [currentEstimasi, setCurrentEstimasi] = useState(null);
  const [estimateLoading, setEstimateLoading] = useState(true);
  const [estimateSubmitting, setEstimateSubmitting] = useState(false);
  const [estimateError, setEstimateError] = useState("");
  const [conversionDrafts, setConversionDrafts] = useState({});
  const [savingSatuanId, setSavingSatuanId] = useState("");
  const [conversionFeedback, setConversionFeedback] = useState(null);

  // --- Riwayat Catatan Belanja ---
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  useEffect(() => {
    let active = true;

    Promise.all([
      produkApi.list({ aktif: "true", limit: 50 }),
      estimasiApi.list({ limit: 1 }),
    ])
      .then(([prodRes, estRes]) => {
        if (!active) return;
        const prodItems = prodRes?.data?.items || [];
        const latestEst = estRes?.data?.items?.[0] || null;
        setProducts(prodItems);

        if (latestEst) {
          setCurrentEstimasi(latestEst);
          setPouchCount(String(latestEst.jumlah_target_pouch));
          setSelectedProdukId(latestEst.produk_id || prodItems[0]?.id || "");
        } else if (prodItems.length > 0) {
          setSelectedProdukId(prodItems[0].id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setEstimateError(
          formatApiError(err, "Gagal memuat data produk dan estimasi produksi.")
        );
      })
      .finally(() => {
        if (active) setEstimateLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    Promise.resolve()
      .then(() => pembelianApi.list({ limit: 30 }))
      .then((res) => {
        if (!active) return;
        setHistory(res?.data?.items || []);
        setHistoryError("");
      })
      .catch((err) => {
        if (!active) return;
        setHistoryError(
          formatApiError(err, "Gagal memuat riwayat catatan belanja.")
        );
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function reloadHistory() {
    if (historyLoading) return;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const res = await pembelianApi.list({ limit: 30 });
      setHistory(res?.data?.items || []);
    } catch (err) {
      setHistoryError(
        formatApiError(err, "Gagal memuat riwayat catatan belanja.")
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleEstimateSubmit(event) {
    event.preventDefault();
    if (estimateSubmitting) return;

    const parsed = Math.floor(Number(pouchCount));
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setEstimateError("Jumlah target produksi harus berupa bilangan bulat positif.");
      return;
    }

    const targetProdukId = selectedProdukId || products[0]?.id || "";
    if (!targetProdukId) {
      setEstimateError(
        "Belum ada master produk aktif di database. Tambahkan produk dan resep aktif terlebih dahulu."
      );
      return;
    }

    setEstimateSubmitting(true);
    setEstimateError("");
    try {
      const res = await estimasiApi.create({
        produk_id: targetProdukId,
        jumlah_target_pouch: parsed,
      });
      const created = res?.data?.estimasi || null;
      setCurrentEstimasi(created);
      if (created) {
        setPouchCount(String(created.jumlah_target_pouch));
      }
    } catch (err) {
      setEstimateError(
        formatApiError(err, "Gagal menghitung estimasi produksi di server.")
      );
    } finally {
      setEstimateSubmitting(false);
    }
  }

  function updateConversionDraft(satuanId, patch) {
    setConversionDrafts((prev) => {
      const current = prev[satuanId] || { faktor: "", verified: false };
      return {
        ...prev,
        [satuanId]: { ...current, ...patch },
      };
    });
  }

  async function handleSaveUnitConversion(item) {
    if (!item?.satuan_id || savingSatuanId) return;
    const draft = conversionDrafts[item.satuan_id] || {
      faktor: "",
      verified: false,
    };
    const faktorNum = Number(draft.faktor);

    if (!Number.isFinite(faktorNum) || faktorNum <= 0) {
      setConversionFeedback({
        type: "error",
        text: `Faktor konversi "${item.nama_bahan}" wajib berupa angka lebih besar dari 0.`,
      });
      return;
    }

    if (!draft.verified) {
      setConversionFeedback({
        type: "error",
        text: "Centang konfirmasi verifikasi pengukuran aktual sebelum menyimpan.",
      });
      return;
    }

    setSavingSatuanId(item.satuan_id);
    setConversionFeedback(null);
    setEstimateError("");

    try {
      await satuanApi.update(item.satuan_id, {
        faktor_konversi: faktorNum,
        konversi_tervalidasi: true,
      });

      const targetProdukId =
        currentEstimasi?.produk_id || selectedProdukId || products[0]?.id;
      const targetPouch =
        currentEstimasi?.jumlah_target_pouch || Math.max(1, Number(pouchCount) || 1);

      if (targetProdukId) {
        const res = await estimasiApi.create({
          produk_id: targetProdukId,
          jumlah_target_pouch: targetPouch,
        });
        if (res?.data?.estimasi) {
          setCurrentEstimasi(res.data.estimasi);
        }
      }

      setConversionFeedback({
        type: "success",
        text: `Konversi ${item.nama_bahan} (1 ${item.simbol_satuan_resep || item.nama_satuan_resep
          } = ${faktorNum} ${item.satuan_dasar}) tersimpan dan estimasi diperbarui.`,
      });
    } catch (err) {
      setConversionFeedback({
        type: "error",
        text: formatApiError(err, "Gagal menyimpan konversi satuan."),
      });
    } finally {
      setSavingSatuanId("");
    }
  }

  const hasilPrediksi = currentEstimasi?.hasil_prediksi || null;
  const ringkasanEstimasi = hasilPrediksi?.ringkasan || null;
  const kebutuhanBahan = hasilPrediksi?.kebutuhan_bahan || [];
  const totalEstimasiCost =
    ringkasanEstimasi && ringkasanEstimasi.total_biaya_bahan !== null && ringkasanEstimasi.total_biaya_bahan !== undefined
      ? Number(ringkasanEstimasi.total_biaya_bahan)
      : null;
  const hppPerPouch =
    ringkasanEstimasi && ringkasanEstimasi.biaya_bahan_per_pouch !== null && ringkasanEstimasi.biaya_bahan_per_pouch !== undefined
      ? Number(ringkasanEstimasi.biaya_bahan_per_pouch)
      : null;
  const invalidConversionItems = kebutuhanBahan.filter(
    (item) =>
      item.status_stok === "konversi_tidak_valid" ||
      item.konversi_tervalidasi === false
  );
  const missingCostItems = kebutuhanBahan.filter(
    (item) =>
      item.status_biaya === "biaya_tidak_tersedia" ||
      item.status_biaya === "harga_tidak_tersedia"
  );
  const isEstimateComplete =
    ringkasanEstimasi?.estimasi_biaya_lengkap !== undefined
      ? Boolean(ringkasanEstimasi.estimasi_biaya_lengkap)
      : invalidConversionItems.length === 0 && missingCostItems.length === 0;
  const incompleteItemsCount =
    invalidConversionItems.length + missingCostItems.length;

  return (
    <div className="dc-dash dc-dash--record">
      <DashboardSidebar active="pencatatan" />

      <main className="dc-dash__main dc-record">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting"><h1>Halo, {ownerName}!</h1><p>Selamat datang di Dapoer Cia</p></div>
          <div className="dc-dash__actions"><button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><Icon name="bell" size={18} /></button><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt={`Foto ${ownerName}`} fill sizes="40px" /></span><span className="dc-record__owner"><strong>{ownerName}</strong><small>Pemilik</small></span></div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head">
          <div>
            <h2>Pencatatan</h2>
            <p>
              {activeTab === "estimate"
                ? "Rencanakan produksi berdasarkan resep aktif di database."
                : activeTab === "drafts"
                ? "Periksa, edit, dan konfirmasi draft catatan belanja dari Telegram maupun Web."
                : "Riwayat catatan belanja yang sudah dikonfirmasi di database."}
            </p>
          </div>
        </div>

        <section className="dc-record__workspace">
          <div className="dc-record__tabs" role="tablist" aria-label="Jenis pencatatan">
            <button type="button" role="tab" aria-selected={activeTab === "estimate"} className={activeTab === "estimate" ? "is-active" : ""} onClick={() => { setActiveTab("estimate"); }}>Estimasi produksi</button>
            <button type="button" role="tab" aria-selected={activeTab === "drafts"} className={activeTab === "drafts" ? "is-active" : ""} onClick={() => { setActiveTab("drafts"); }}>Draft pembelian</button>
            <button type="button" role="tab" aria-selected={activeTab === "shopping"} className={activeTab === "shopping" ? "is-active" : ""} onClick={() => { setActiveTab("shopping"); }}>Riwayat catatan belanja</button>
          </div>

          {activeTab === "estimate" ? (
            <div className="dc-record__content" role="tabpanel">
              <section className="dc-record__panel dc-record__estimator">
                <div className="dc-record__panel-intro">
                  <h3>Mau buat berapa pouch?</h3>
                </div>
                <form className="dc-record__estimate-form" onSubmit={handleEstimateSubmit}>
                  {products.length > 1 && (
                    <label>
                      <select
                        aria-label="Pilih produk"
                        className="dc-record__quantity"
                        value={selectedProdukId}
                        onChange={(event) => setSelectedProdukId(event.target.value)}
                      >
                        {products.map((prod) => (
                          <option key={prod.id} value={prod.id}>
                            {prod.nama_produk}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    <input
                      className="dc-record__quantity"
                      type="number"
                      min="1"
                      value={pouchCount}
                      onChange={(event) => setPouchCount(event.target.value)}
                      disabled={estimateSubmitting}
                    />
                    <span>pouch / bungkus</span>
                  </label>
                  <button
                    type="submit"
                    className="dc-dash__btn dc-dash__btn--red"
                    disabled={estimateSubmitting || estimateLoading}
                  >
                    {estimateSubmitting ? "Menghitung..." : "Hitung estimasi"}
                  </button>
                </form>
                <aside className="dc-record__example">
                  <strong>
                    {estimateError
                      ? "Perhatian estimasi"
                      : currentEstimasi
                        ? currentEstimasi.nama_produk ||
                        hasilPrediksi?.produk?.nama_produk ||
                        "Estimasi tersimpan"
                        : "Perhitungan resep database"}
                  </strong>
                  <span>
                    {estimateError ? (
                      estimateError
                    ) : currentEstimasi ? (
                      <>
                        Resep v
                        {currentEstimasi.resep_versi ||
                          hasilPrediksi?.resep?.versi ||
                          1}{" "}
                        Â· Status: {currentEstimasi.status}
                        <br />
                        Tersimpan di database PostgreSQL.
                      </>
                    ) : (
                      <>
                        Kebutuhan bahan dihitung langsung dari komposisi resep
                        aktif di server.
                      </>
                    )}
                  </span>
                </aside>
              </section>

              <div className="dc-record__summary">
                <article className="dc-record__summary-card">
                  <span>Total biaya bahan</span>
                  <strong>
                    {estimateLoading
                      ? "Memuat..."
                      : totalEstimasiCost === null
                        ? "Belum tersedia"
                        : formatRupiah(totalEstimasiCost)}
                  </strong>
                  <small
                    style={
                      !isEstimateComplete && currentEstimasi
                        ? { color: "#995000" }
                        : undefined
                    }
                  >
                    {!isEstimateComplete && currentEstimasi
                      ? `Parsial Â· belum mencakup ${incompleteItemsCount} bahan belum lengkap`
                      : "Berdasarkan harga rata-rata / acuan bahan"}
                  </small>
                </article>
                <article className="dc-record__summary-card">
                  <span>HPP bahan per pouch</span>
                  <strong>
                    {estimateLoading
                      ? "Memuat..."
                      : hppPerPouch === null
                        ? "Belum tersedia"
                        : formatRupiah(hppPerPouch)}
                  </strong>
                  <small
                    style={
                      !isEstimateComplete && currentEstimasi
                        ? { color: "#995000" }
                        : undefined
                    }
                  >
                    {!isEstimateComplete && currentEstimasi
                      ? "Parsial · lengkapi konversi/biaya satuan terlebih dahulu"
                      : "Estimasi biaya bahan per pouch"}
                  </small>
                </article>
                <article className="dc-record__summary-card dc-record__summary-card--green">
                  <span>Ketersediaan stok</span>
                  <strong>
                    {estimateLoading
                      ? "Memuat..."
                      : ringkasanEstimasi
                        ? invalidConversionItems.length > 0
                          ? "Perlu konversi"
                          : ringkasanEstimasi.semua_stok_cukup
                            ? "Stok cukup"
                            : `${ringkasanEstimasi.jumlah_bahan_kurang} bahan kurang`
                        : "Belum dihitung"}
                  </strong>
                  <small>
                    {ringkasanEstimasi
                      ? invalidConversionItems.length > 0
                        ? `${invalidConversionItems.length} bahan perlu konfigurasi konversi satuan`
                        : `${ringkasanEstimasi.total_jenis_bahan} jenis bahan dalam komposisi resep`
                      : "Masukkan target pouch lalu klik Hitung estimasi"}
                  </small>
                </article>
              </div>

              {conversionFeedback && (
                <p
                  className="dc-record__notice"
                  role={conversionFeedback.type === "error" ? "alert" : "status"}
                  style={{
                    color:
                      conversionFeedback.type === "error" ? "#c94135" : "#008464",
                  }}
                >
                  {conversionFeedback.text}
                </p>
              )}

              {!estimateLoading &&
                (invalidConversionItems.length > 0 ||
                  missingCostItems.length > 0) && (
                  <p
                    className="dc-record__notice"
                    role="alert"
                    style={{ color: "#995000" }}
                  >
                    {invalidConversionItems.length > 0
                      ? `Konversi satuan belum dikonfigurasi: ${invalidConversionItems
                        .map(
                          (it) =>
                            `${it.nama_bahan} (${it.simbol_satuan_resep || it.nama_satuan_resep
                            } â†’ ${it.satuan_dasar})`
                        )
                        .join(", ")}. Atur faktor konversi yang valid agar biaya dan stok dapat dihitung akurat.`
                      : `Biaya satuan dasar belum tersedia untuk: ${missingCostItems
                        .map((it) => `${it.nama_bahan} (${it.satuan_dasar})`)
                        .join(", ")}.`}
                  </p>
                )}

              <section className="dc-record__panel dc-record__ingredients">
                <header className="dc-record__section-head">
                  <div>
                    <h3>
                      {currentEstimasi
                        ? `Kebutuhan ${kebutuhanBahan.length} bahan untuk ${currentEstimasi.jumlah_target_pouch} ${currentEstimasi.satuan_produk || "pouch"
                        }`
                        : "Rincian kebutuhan bahan baku"}
                    </h3>
                    <p>
                      {currentEstimasi
                        ? `Dihitung dari komposisi resep aktif (${currentEstimasi.nama_produk ||
                        hasilPrediksi?.produk?.nama_produk ||
                        "Produk"
                        }) dan saldo persediaan aktual.`
                        : "Belum ada estimasi produksi yang dihitung."}
                    </p>
                  </div>
                </header>
                <div className="dc-record__table-scroll">
                  <table className="dc-record__table">
                    <thead>
                      <tr>
                        <th>Nama bahan</th>
                        <th>Kebutuhan</th>
                        <th>Biaya satuan dasar</th>
                        <th>Stok tersedia</th>
                        <th className="is-number">Biaya</th>
                      </tr>
                    </thead>
                    <tbody>
                      {estimateLoading && (
                        <tr>
                          <td colSpan="5">
                            Memuat data estimasi produksi dari server...
                          </td>
                        </tr>
                      )}
                      {!estimateLoading && kebutuhanBahan.length === 0 && (
                        <tr>
                          <td colSpan="5">
                            {estimateError ||
                              "Belum ada rincian estimasi produksi. Pastikan produk dan resep aktif tersedia di database, lalu klik Hitung estimasi."}
                          </td>
                        </tr>
                      )}
                      {!estimateLoading &&
                        kebutuhanBahan.map((item) => {
                          const isInvalidConv =
                            item.status_stok === "konversi_tidak_valid" ||
                            item.konversi_tervalidasi === false;
                          const isMissingCost =
                            !isInvalidConv &&
                            (item.biaya_satuan_dasar === null ||
                              item.biaya_satuan_dasar === undefined ||
                              item.status_biaya === "biaya_tidak_tersedia" ||
                              item.status_biaya === "harga_tidak_tersedia");
                          const isShortage =
                            !isInvalidConv &&
                            (item.status_stok === "stok_tidak_cukup" ||
                              item.status_stok === "kurang");
                          const recipeUnit =
                            item.simbol_satuan_resep || item.nama_satuan_resep;
                          const showConvertedQty =
                            !isInvalidConv &&
                            item.kebutuhan_jumlah_dasar !== null &&
                            item.kebutuhan_jumlah_dasar !== undefined &&
                            String(recipeUnit || "").toLowerCase() !==
                            String(item.satuan_dasar || "").toLowerCase();

                          return (
                            <tr
                              key={item.bahan_baku_id}
                              style={
                                isInvalidConv
                                  ? { background: "#fff5e4" }
                                  : undefined
                              }
                            >
                              <td>{item.nama_bahan}</td>
                              <td>
                                {Number(
                                  item.kebutuhan_jumlah_resep
                                ).toLocaleString("id-ID")}{" "}
                                {recipeUnit}
                                {isInvalidConv && (
                                  <div
                                    style={{
                                      marginTop: "6px",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: "6px",
                                      whiteSpace: "normal",
                                      maxWidth: "280px",
                                    }}
                                  >
                                    <small style={{ color: "#995000" }}>
                                      Konversi 1 {recipeUnit} ke{" "}
                                      {item.satuan_dasar} belum dikonfigurasi
                                    </small>
                                    <div
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "6px",
                                      }}
                                    >
                                      <input
                                        type="number"
                                        min="0.000001"
                                        step="any"
                                        placeholder={`gram per 1 ${recipeUnit}`}
                                        aria-label={`Faktor konversi ${item.nama_bahan} (${recipeUnit} ke ${item.satuan_dasar})`}
                                        value={
                                          conversionDrafts[item.satuan_id]
                                            ?.faktor ?? ""
                                        }
                                        disabled={
                                          savingSatuanId === item.satuan_id
                                        }
                                        onChange={(e) =>
                                          updateConversionDraft(item.satuan_id, {
                                            faktor: e.target.value,
                                          })
                                        }
                                        style={{
                                          width: "120px",
                                          height: "30px",
                                          padding: "0 8px",
                                          border: "1px solid #d2d3d7",
                                          borderRadius: "6px",
                                          fontSize: "12px",
                                        }}
                                      />
                                      <span style={{ fontSize: "12px" }}>
                                        {item.satuan_dasar}
                                      </span>
                                    </div>
                                    <label
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "6px",
                                        fontSize: "11px",
                                        color: "#4d515a",
                                      }}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={Boolean(
                                          conversionDrafts[item.satuan_id]
                                            ?.verified
                                        )}
                                        disabled={
                                          savingSatuanId === item.satuan_id
                                        }
                                        onChange={(e) =>
                                          updateConversionDraft(item.satuan_id, {
                                            verified: e.target.checked,
                                          })
                                        }
                                      />
                                      <span>Terverifikasi pengukuran aktual</span>
                                    </label>
                                    <button
                                      type="button"
                                      className="dc-dash__btn dc-dash__btn--red"
                                      style={{
                                        height: "30px",
                                        padding: "0 10px",
                                        fontSize: "11px",
                                        alignSelf: "flex-start",
                                      }}
                                      disabled={
                                        savingSatuanId === item.satuan_id
                                      }
                                      onClick={() =>
                                        handleSaveUnitConversion(item)
                                      }
                                    >
                                      {savingSatuanId === item.satuan_id
                                        ? "Menyimpan..."
                                        : "Simpan konversi"}
                                    </button>
                                  </div>
                                )}
                                {showConvertedQty && (
                                  <small
                                    style={{
                                      display: "block",
                                      color: "#667084",
                                    }}
                                  >
                                    ={" "}
                                    {Number(
                                      item.kebutuhan_jumlah_dasar
                                    ).toLocaleString("id-ID")}{" "}
                                    {item.satuan_dasar}
                                  </small>
                                )}
                              </td>
                              <td>
                                {isInvalidConv ? (
                                  <span
                                    style={{
                                      color: "#995000",
                                      fontWeight: 600,
                                    }}
                                  >
                                    Konversi satuan belum dikonfigurasi
                                  </span>
                                ) : isMissingCost ? (
                                  <span
                                    style={{
                                      color: "#995000",
                                      fontWeight: 600,
                                    }}
                                  >
                                    Biaya tidak tersedia
                                  </span>
                                ) : (
                                  <>
                                    {formatRupiah(item.biaya_satuan_dasar)} /{" "}
                                    {item.satuan_dasar}
                                  </>
                                )}
                              </td>
                              <td>
                                {Number(item.stok_tersedia).toLocaleString(
                                  "id-ID"
                                )}{" "}
                                {item.satuan_dasar}
                                {isInvalidConv ? (
                                  <small
                                    style={{
                                      display: "block",
                                      color: "#995000",
                                      fontWeight: 600,
                                    }}
                                  >
                                    Konversi tidak valid
                                  </small>
                                ) : isShortage ? (
                                  <small
                                    style={{
                                      display: "block",
                                      color: "#c94135",
                                      fontWeight: 600,
                                    }}
                                  >
                                    Stok tidak cukup (kurang{" "}
                                    {Number(
                                      item.kekurangan_stok ?? 0
                                    ).toLocaleString("id-ID")}{" "}
                                    {item.satuan_dasar})
                                  </small>
                                ) : (
                                  <small
                                    style={{
                                      display: "block",
                                      color: "#008464",
                                    }}
                                  >
                                    Cukup
                                  </small>
                                )}
                              </td>
                              <td className="is-number">
                                {isInvalidConv ? (
                                  <span
                                    style={{
                                      color: "#995000",
                                      fontWeight: 600,
                                    }}
                                  >
                                    Belum dapat dihitung
                                  </span>
                                ) : isMissingCost ||
                                  item.total_biaya_bahan === null ? (
                                  <span
                                    style={{
                                      color: "#995000",
                                      fontWeight: 600,
                                    }}
                                  >
                                    Biaya tidak tersedia
                                  </span>
                                ) : (
                                  formatRupiah(item.total_biaya_bahan)
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan="4">
                          Total estimasi biaya bahan baku
                          {currentEstimasi
                            ? ` (${currentEstimasi.jumlah_target_pouch} ${currentEstimasi.satuan_produk || "pouch"
                            })`
                            : ""}
                          {!isEstimateComplete && currentEstimasi
                            ? " Â· Parsial (belum termasuk bahan yang konversi/biayanya belum valid)"
                            : ""}
                        </td>
                        <td className="is-number">
                          {totalEstimasiCost === null
                            ? "Belum dapat dihitung"
                            : formatRupiah(totalEstimasiCost)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            </div>
          ) : activeTab === "drafts" ? (
            <div className="dc-record__content" role="tabpanel">
              <DraftPembelianSection onConfirmed={reloadHistory} />
            </div>
          ) : (
            <div className="dc-record__content" role="tabpanel">
              <section className="dc-record__panel dc-record__draft-panel">
                <header className="dc-record__section-head">
                  <div>
                    <h3>Riwayat catatan belanja</h3>
                    <p>
                      Hasil catatan belanja yang masuk dari Telegram dan sudah
                      tersimpan di database.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="dc-dash__btn"
                    onClick={reloadHistory}
                    disabled={historyLoading}
                  >
                    {historyLoading ? "Memuat..." : "Muat ulang"}
                  </button>
                </header>

                {historyError && (
                  <p
                    className="dc-record__notice"
                    role="alert"
                    style={{ color: "#c94135" }}
                  >
                    {historyError}
                  </p>
                )}

                <ul className="dc-history">
                  {historyLoading && history.length === 0 && (
                    <li className="dc-history__empty">
                      Memuat riwayat catatan belanja dari server...
                    </li>
                  )}
                  {!historyLoading && !historyError && history.length === 0 && (
                    <li className="dc-history__empty">
                      Belum ada riwayat catatan belanja. Catatan belanja yang
                      dikirim lewat Telegram akan muncul di sini.
                    </li>
                  )}
                  {history.map((entry) => (
                    <li key={entry.id} className="dc-history__item">
                      <div className="dc-history__main">
                        <strong>
                          {entry.nama_pemasok ||
                            `Belanja ${formatShortIndonesianDate(
                              entry.tanggal_pembelian
                            )}`}
                        </strong>
                        <span className="dc-history__meta">
                          {formatShortIndonesianDate(entry.tanggal_pembelian)} Â·{" "}
                          {entry.jumlah_item} item Â·{" "}
                          {entry.metode_input === "suara"
                            ? "Voice note"
                            : "Teks"}
                        </span>
                        {entry.input_asli && (
                          <p className="dc-history__note">{entry.input_asli}</p>
                        )}
                      </div>
                      <div className="dc-history__side">
                        <strong>{formatRupiah(entry.total_pembelian)}</strong>
                        <span
                          className={`dc-history__badge${entry.status === "dikonfirmasi" ||
                            entry.status === "confirmed"
                            ? " is-ok"
                            : ""
                            }`}
                        >
                          {entry.status}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
