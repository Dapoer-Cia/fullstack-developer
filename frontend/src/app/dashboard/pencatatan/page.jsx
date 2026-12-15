"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  bahanBakuApi,
  estimasiApi,
  formatApiError,
  formatRupiah,
  pembelianApi,
  produkApi,
  satuanApi,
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

const DEFAULT_UNITS = ["kg", "gram", "liter", "ml", "butir", "pcs", "bungkus"];

function mapBackendDraftToRows(draft) {
  if (!draft || !Array.isArray(draft.items)) return [];
  return draft.items.map((item) => ({
    item_id: item.item_id,
    bahan_baku_id: item.bahan_baku_id || null,
    name: item.nama_bahan || item.nama_bahan_input || "",
    match_status: item.match_status || "unmatched",
    qty: String(item.jumlah ?? ""),
    satuan_id: item.satuan_id || null,
    unit: item.satuan || item.satuan_input || "kg",
    unit_matched: Boolean(item.unit_matched),
    satuan_dasar: item.satuan_dasar || null,
    faktor_konversi: item.faktor_konversi || null,
    price: String(item.harga_satuan ?? 0),
    subtotal: Number(item.subtotal ?? 0),
    reference:
      item.harga_referensi !== null && item.harga_referensi !== undefined
        ? Number(item.harga_referensi)
        : null,
    selisih_persen:
      item.selisih_persen !== null && item.selisih_persen !== undefined
        ? Number(item.selisih_persen)
        : null,
    status_harga: item.status_harga || "no_reference",
    pesan_harga: item.pesan_harga || "",
    perlu_periksa: Boolean(item.perlu_periksa),
    catatan_pemeriksaan: item.catatan_pemeriksaan || [],
  }));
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

  // --- Master Catalog for Draft Matching ---
  const [masterBahan, setMasterBahan] = useState([]);
  const [masterSatuan, setMasterSatuan] = useState([]);

  // --- Pencatatan Pembelian + AI Draft State ---
  const [noteText, setNoteText] = useState("");
  const [activeDraft, setActiveDraft] = useState(null);
  const [draftRows, setDraftRows] = useState([]);
  const [draftDirty, setDraftDirty] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [isProcessingNote, setIsProcessingNote] = useState(false);
  const [isSyncingDraft, setIsSyncingDraft] = useState(false);
  const [isConfirmingDraft, setIsConfirmingDraft] = useState(false);
  const [notice, setNotice] = useState("");
  const [isErrorNotice, setIsErrorNotice] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.all([
      produkApi.list({ aktif: "true", limit: 50 }),
      estimasiApi.list({ limit: 1 }),
      bahanBakuApi.list({ aktif: "true", limit: 100 }),
      satuanApi.list({ limit: 100 }),
    ])
      .then(([prodRes, estRes, bahanRes, satuanRes]) => {
        if (!active) return;
        const prodItems = prodRes?.data?.items || [];
        const latestEst = estRes?.data?.items?.[0] || null;
        setProducts(prodItems);
        setMasterBahan(bahanRes?.data?.items || []);
        setMasterSatuan(satuanRes?.data?.items || []);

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

      const unitRes = await satuanApi.list({ limit: 100 });
      setMasterSatuan(unitRes?.data?.items || []);

      setConversionFeedback({
        type: "success",
        text: `Konversi ${item.nama_bahan} (1 ${
          item.simbol_satuan_resep || item.nama_satuan_resep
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

  const unitOptions = useMemo(() => {
    const set = new Set(DEFAULT_UNITS);
    for (const s of masterSatuan) {
      if (s.nama_satuan) set.add(s.nama_satuan);
      if (s.simbol) set.add(s.simbol);
    }
    for (const r of draftRows) {
      if (r.unit) set.add(r.unit);
    }
    return Array.from(set);
  }, [masterSatuan, draftRows]);

  const draftTotal = useMemo(() => {
    if (draftRows.length === 0) return 0;
    if (!draftDirty && activeDraft && Number.isFinite(activeDraft.total_estimasi)) {
      return activeDraft.total_estimasi;
    }
    return draftRows.reduce(
      (sum, item) => sum + Number(item.qty || 0) * Number(item.price || 0),
      0
    );
  }, [draftRows, draftDirty, activeDraft]);

  function buildPatchItemsPayload(rows) {
    return rows.map((row) => {
      const trimmedName = String(row.name || "").trim();
      const matchedMaster = masterBahan.find(
        (b) => b.nama_bahan.trim().toLowerCase() === trimmedName.toLowerCase()
      );
      const resolvedBahanId = matchedMaster ? matchedMaster.id : null;

      let resolvedSatuanId = null;
      if (resolvedBahanId) {
        const unitLower = String(row.unit || "").trim().toLowerCase();
        const matchedUnit = masterSatuan.find(
          (u) =>
            u.bahan_baku_id === resolvedBahanId &&
            (String(u.nama_satuan || "").trim().toLowerCase() === unitLower ||
              String(u.simbol || "").trim().toLowerCase() === unitLower)
        );
        if (matchedUnit) {
          resolvedSatuanId = matchedUnit.id;
        }
      }

      const itemPayload = {
        nama_bahan: trimmedName || "Bahan",
        jumlah: Number(row.qty) > 0 ? Number(row.qty) : 1,
        satuan: String(row.unit || "kg").trim() || "kg",
        harga_satuan:
          Number(row.price) >= 0 && Number.isFinite(Number(row.price))
            ? Number(row.price)
            : 0,
      };

      if (row.item_id) itemPayload.item_id = row.item_id;
      if (resolvedBahanId) itemPayload.bahan_baku_id = resolvedBahanId;
      if (resolvedSatuanId) itemPayload.satuan_id = resolvedSatuanId;

      return itemPayload;
    });
  }

  const syncDraftToBackend = useCallback(
    async (rowsToSync) => {
      if (!activeDraft || activeDraft.status !== "draft") return null;
      if (!Array.isArray(rowsToSync) || rowsToSync.length === 0) return null;

      setIsSyncingDraft(true);
      try {
        const res = await pembelianApi.updateDraft(activeDraft.id, {
          items: buildPatchItemsPayload(rowsToSync),
        });
        const updatedDraft = res?.data?.draft || null;
        if (updatedDraft) {
          setActiveDraft(updatedDraft);
          setDraftRows(mapBackendDraftToRows(updatedDraft));
          setDraftDirty(false);
        }
        return updatedDraft;
      } catch (err) {
        setIsErrorNotice(true);
        setNotice(
          formatApiError(err, "Gagal memperbarui item pada draft pembelian.")
        );
        throw err;
      } finally {
        setIsSyncingDraft(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeDraft, masterBahan, masterSatuan]
  );

  function updateDraftRow(index, key, value) {
    setConfirmed(false);
    setDraftDirty(true);
    setDraftRows((rows) =>
      rows.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [key]: value } : row
      )
    );
  }

  async function handleProcessNote() {
    if (isProcessingNote) return;
    const trimmed = noteText.trim();
    if (!trimmed) {
      setIsErrorNotice(true);
      setNotice("Masukkan teks catatan belanja terlebih dahulu.");
      return;
    }

    setIsProcessingNote(true);
    setConfirmed(false);
    setIsErrorNotice(false);
    setNotice("Memproses catatan belanja melalui layanan AI...");

    try {
      const res = await pembelianApi.createDraft({
        metode_input: "teks",
        input_asli: trimmed,
      });
      const createdDraft = res?.data?.draft || null;
      setActiveDraft(createdDraft);
      setDraftRows(mapBackendDraftToRows(createdDraft));
      setDraftDirty(false);
      setIsErrorNotice(false);
      setNotice(
        "Draft belanja berhasil dibuat dari catatan teks. Periksa item dan selisih harga sebelum konfirmasi."
      );
    } catch (err) {
      setIsErrorNotice(true);
      setNotice(
        formatApiError(err, "Gagal mengekstraksi catatan belanja dari server.")
      );
    } finally {
      setIsProcessingNote(false);
    }
  }

  async function handleVoiceUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || isProcessingNote) return;

    setIsProcessingNote(true);
    setConfirmed(false);
    setIsErrorNotice(false);
    setNotice(`Mengirim rekaman "${file.name}" ke server untuk transkripsi...`);

    try {
      const res = await pembelianApi.createDraft({
        metode_input: "suara",
        input_asli: `[Voice Note] ${file.name}`,
        referensi_audio: file.name,
      });
      const createdDraft = res?.data?.draft || null;
      setActiveDraft(createdDraft);
      setDraftRows(mapBackendDraftToRows(createdDraft));
      setDraftDirty(false);
      if (createdDraft?.transkrip) {
        setNoteText(createdDraft.transkrip);
      }
      setIsErrorNotice(false);
      setNotice(
        "Rekaman suara berhasil ditranskripsi menjadi draft belanja. Periksa hasilnya sebelum konfirmasi."
      );
    } catch (err) {
      setIsErrorNotice(true);
      setNotice(
        formatApiError(
          err,
          `Gagal memproses file suara "${file.name}" melalui endpoint backend.`
        )
      );
    } finally {
      setIsProcessingNote(false);
    }
  }

  async function handleConfirmDraft() {
    if (
      !activeDraft ||
      activeDraft.status !== "draft" ||
      !confirmed ||
      isConfirmingDraft ||
      isSyncingDraft
    ) {
      return;
    }

    setIsConfirmingDraft(true);
    setIsErrorNotice(false);
    setNotice("Menyimpan konfirmasi pembelian ke database...");

    try {
      if (draftDirty) {
        await syncDraftToBackend(draftRows);
      }
      const res = await pembelianApi.confirmDraft(activeDraft.id);
      const savedPembelian = res?.data?.pembelian;
      setActiveDraft((prev) =>
        prev ? { ...prev, status: "confirmed" } : prev
      );
      setConfirmed(false);
      setDraftDirty(false);
      setIsErrorNotice(false);
      setNotice(
        savedPembelian
          ? `Pembelian sebesar ${formatRupiah(
              savedPembelian.total_pembelian
            )} berhasil dikonfirmasi dan stok persediaan telah diperbarui.`
          : "Draft belanja berhasil dikonfirmasi dan disimpan ke database."
      );
    } catch (err) {
      setIsErrorNotice(true);
      setNotice(
        formatApiError(
          err,
          "Konfirmasi draft gagal. Pastikan seluruh bahan dan satuan sudah cocok dengan master aktif."
        )
      );
    } finally {
      setIsConfirmingDraft(false);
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

  const currentStep =
    activeDraft?.status === "confirmed" ? 3 : activeDraft ? 2 : 1;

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
        <LogoutButton><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt={`Foto ${ownerName}`} fill sizes="40px" /></span><span className="dc-record__account"><strong>{ownerName}</strong><small>Keluar</small></span></LogoutButton>
      </aside>

      <main className="dc-dash__main dc-record">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting"><h1>Halo, {ownerName}!</h1><p>Selamat datang di Dapoer Cia</p></div>
          <div className="dc-dash__actions"><button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><Icon name="bell" size={18} /></button><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt={`Foto ${ownerName}`} fill sizes="40px" /></span><span className="dc-record__owner"><strong>{ownerName}</strong><small>Pemilik</small></span></div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head">
          <div><h2>Pencatatan</h2><p>{activeTab === "estimate" ? "Rencanakan produksi berdasarkan resep aktif di database." : "Tulis atau unggah suara. Periksa hasilnya dulu, baru konfirmasi."}</p></div>
        </div>

        <section className="dc-record__workspace">
          <div className="dc-record__tabs" role="tablist" aria-label="Jenis pencatatan">
            <button type="button" role="tab" aria-selected={activeTab === "estimate"} className={activeTab === "estimate" ? "is-active" : ""} onClick={() => { setActiveTab("estimate"); }}>Estimasi produksi</button>
            <button type="button" role="tab" aria-selected={activeTab === "shopping"} className={activeTab === "shopping" ? "is-active" : ""} onClick={() => { setActiveTab("shopping"); }}>Catat belanja</button>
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
                        · Status: {currentEstimasi.status}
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
                      ? `Parsial · belum mencakup ${incompleteItemsCount} bahan belum lengkap`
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
                      : "Biaya bahan ÷ jumlah target pouch"}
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
                              `${it.nama_bahan} (${
                                it.simbol_satuan_resep || it.nama_satuan_resep
                              } → ${it.satuan_dasar})`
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
                        ? `Kebutuhan ${kebutuhanBahan.length} bahan untuk ${currentEstimasi.jumlah_target_pouch} ${
                            currentEstimasi.satuan_produk || "pouch"
                          }`
                        : "Rincian kebutuhan bahan baku"}
                    </h3>
                    <p>
                      {currentEstimasi
                        ? `Dihitung dari komposisi resep aktif (${
                            currentEstimasi.nama_produk ||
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
                            ? ` (${currentEstimasi.jumlah_target_pouch} ${
                                currentEstimasi.satuan_produk || "pouch"
                              })`
                            : ""}
                          {!isEstimateComplete && currentEstimasi
                            ? " · Parsial (belum termasuk bahan yang konversi/biayanya belum valid)"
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
          ) : (
            <div className="dc-record__content" role="tabpanel">
              <datalist id="dc-bahan-master-options">
                {masterBahan.map((b) => (
                  <option key={b.id} value={b.nama_bahan} />
                ))}
              </datalist>

              <section className="dc-record__capture-grid">
                <article className="dc-record__panel dc-record__capture-card">
                  <h3>Ketik catatan belanja</h3>
                  <textarea
                    aria-label="Catatan belanja"
                    value={noteText}
                    onChange={(event) => setNoteText(event.target.value)}
                    placeholder="Contoh: Beli terigu 5 kg @12.000, wijen 1 kg @75.000, dan minyak goreng 2 liter @20.000."
                    disabled={isProcessingNote}
                  />
                  <div className="dc-record__capture-actions">
                    <button
                      type="button"
                      className="dc-dash__btn dc-dash__btn--red"
                      onClick={handleProcessNote}
                      disabled={isProcessingNote}
                    >
                      {isProcessingNote ? "Memproses..." : "Proses catatan"}
                    </button>
                    <span>Diproses melalui AI Service backend</span>
                  </div>
                </article>
                <article className="dc-record__panel dc-record__capture-card dc-record__photo-card">
                  <h3>Atau unggah voice note</h3>
                  <div className="dc-record__voice-copy">
                    <span className="dc-record__voice-icon">
                      <Icon name="upload" size={22} />
                    </span>
                    <div>
                      <strong>Pilih rekaman suara belanja Ibu.</strong>
                      <span>Sebutkan bahan, jumlah, satuan, dan harga.</span>
                    </div>
                  </div>
                  <label className="dc-record__upload">
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleVoiceUpload}
                      disabled={isProcessingNote}
                    />
                    <strong>
                      {isProcessingNote ? "Memproses..." : "Pilih voice note"}
                    </strong>
                  </label>
                  <small>Gunakan teks atau suara, tidak perlu keduanya.</small>
                </article>
              </section>

              {notice && (
                <p
                  className="dc-record__notice"
                  role={isErrorNotice ? "alert" : "status"}
                  style={isErrorNotice ? { color: "#c94135" } : undefined}
                >
                  {notice}
                </p>
              )}

              <div className="dc-record__steps">
                <span className={currentStep === 1 ? "is-current" : "is-done"}>
                  1. Masukkan catatan
                </span>
                <span
                  className={
                    currentStep === 2
                      ? "is-current"
                      : currentStep > 2
                      ? "is-done"
                      : ""
                  }
                >
                  2. Periksa draft
                </span>
                <span className={currentStep === 3 ? "is-current" : ""}>
                  3. Konfirmasi
                </span>
              </div>

              <section className="dc-record__panel dc-record__draft-panel">
                <header className="dc-record__section-head">
                  <div>
                    <h3>
                      {activeDraft?.status === "confirmed"
                        ? "Draft belanja · Sudah dikonfirmasi"
                        : activeDraft
                        ? "Draft belanja · Perlu dicek"
                        : "Draft belanja · Belum ada draft aktif"}
                    </h3>
                    <p>
                      {activeDraft
                        ? "Klik isian untuk memperbaiki bahan, jumlah, satuan, atau harga sebelum konfirmasi ke database."
                        : "Masukkan catatan belanja di atas lalu klik Proses catatan untuk membuat draft dari AI."}
                    </p>
                  </div>
                </header>
                <div className="dc-record__table-scroll">
                  <table className="dc-record__table dc-record__draft-table">
                    <thead>
                      <tr>
                        <th>Nama bahan</th>
                        <th>Jumlah</th>
                        <th>Satuan</th>
                        <th>Harga / satuan</th>
                        <th>Subtotal</th>
                        <th>Pemeriksaan harga</th>
                      </tr>
                    </thead>
                    <tbody>
                      {draftRows.length === 0 && (
                        <tr>
                          <td colSpan="6">
                            {isProcessingNote
                              ? "Sedang mengekstraksi catatan belanja menjadi draft..."
                              : "Belum ada item draft belanja. Ketik catatan belanja di atas lalu klik Proses catatan."}
                          </td>
                        </tr>
                      )}
                      {draftRows.map((item, index) => {
                        const isReadOnly =
                          !activeDraft || activeDraft.status !== "draft";
                        const isUnmatched = item.match_status !== "matched";
                        const isUnitUnmatched = !isUnmatched && !item.unit_matched;
                        const isPriceWarning = item.status_harga === "warning";
                        const flagged =
                          isUnmatched || isUnitUnmatched || isPriceWarning;

                        let statusTitle = "Sesuai acuan";
                        let statusNote =
                          item.selisih_persen !== null
                            ? `Selisih ${
                                item.selisih_persen > 0
                                  ? `+${item.selisih_persen}`
                                  : item.selisih_persen
                              }%`
                            : "Harga acuan belum tersedia";

                        if (isUnmatched) {
                          statusTitle = "Bahan belum cocok master";
                          statusNote = "Sesuaikan nama dengan master bahan baku";
                        } else if (isUnitUnmatched) {
                          statusTitle = "Satuan belum terdaftar";
                          statusNote = `Gunakan satuan terdaftar (${
                            item.satuan_dasar || "-"
                          })`;
                        } else if (isPriceWarning) {
                          const pctText =
                            item.selisih_persen !== null
                              ? `${
                                  item.selisih_persen > 0
                                    ? `+${item.selisih_persen}`
                                    : item.selisih_persen
                                }% · `
                              : "";
                          statusTitle = `${pctText}Periksa harga`;
                          statusNote = "Melebihi batas ±15%";
                        }

                        const rowSubtotal =
                          Number(item.qty || 0) * Number(item.price || 0);

                        return (
                          <tr
                            key={item.item_id || `${item.name}-${index}`}
                            className={flagged ? "is-flagged" : ""}
                          >
                            <td>
                              <input
                                list="dc-bahan-master-options"
                                aria-label={`Nama bahan ${index + 1}`}
                                value={item.name}
                                disabled={isReadOnly}
                                onChange={(event) =>
                                  updateDraftRow(
                                    index,
                                    "name",
                                    event.target.value
                                  )
                                }
                                onBlur={() => {
                                  if (draftDirty) {
                                    syncDraftToBackend(draftRows).catch(
                                      () => {}
                                    );
                                  }
                                }}
                              />
                            </td>
                            <td>
                              <input
                                aria-label={`Jumlah ${index + 1}`}
                                type="number"
                                min="0.0001"
                                step="any"
                                value={item.qty}
                                disabled={isReadOnly}
                                onChange={(event) =>
                                  updateDraftRow(
                                    index,
                                    "qty",
                                    event.target.value
                                  )
                                }
                                onBlur={() => {
                                  if (draftDirty) {
                                    syncDraftToBackend(draftRows).catch(
                                      () => {}
                                    );
                                  }
                                }}
                              />
                            </td>
                            <td>
                              <select
                                aria-label={`Satuan ${index + 1}`}
                                value={item.unit}
                                disabled={isReadOnly}
                                onChange={(event) => {
                                  const nextVal = event.target.value;
                                  const nextRows = draftRows.map((r, rIdx) =>
                                    rIdx === index ? { ...r, unit: nextVal } : r
                                  );
                                  setConfirmed(false);
                                  setDraftDirty(true);
                                  setDraftRows(nextRows);
                                  syncDraftToBackend(nextRows).catch(() => {});
                                }}
                              >
                                {unitOptions.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <input
                                aria-label={`Harga satuan ${index + 1}`}
                                type="number"
                                min="0"
                                step="any"
                                value={item.price}
                                disabled={isReadOnly}
                                onChange={(event) =>
                                  updateDraftRow(
                                    index,
                                    "price",
                                    event.target.value
                                  )
                                }
                                onBlur={() => {
                                  if (draftDirty) {
                                    syncDraftToBackend(draftRows).catch(
                                      () => {}
                                    );
                                  }
                                }}
                              />
                              <small>
                                {item.reference !== null && item.reference > 0
                                  ? `Acuan ${formatRupiah(item.reference)} / ${
                                      item.satuan_dasar || item.unit
                                    }`
                                  : "Acuan belum tersedia"}
                              </small>
                            </td>
                            <td className="dc-record__subtotal">
                              {formatRupiah(rowSubtotal)}
                            </td>
                            <td>
                              <strong
                                className={
                                  flagged
                                    ? "dc-record__price-check is-high"
                                    : "dc-record__price-check"
                                }
                              >
                                {statusTitle}
                              </strong>
                              <small>{statusNote}</small>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan="5">Total draft belanja</td>
                        <td className="dc-record__total">
                          {formatRupiah(draftTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              <section className="dc-record__panel dc-record__confirm-panel">
                <label className="dc-record__consent">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={
                      !activeDraft ||
                      activeDraft.status !== "draft" ||
                      draftRows.length === 0 ||
                      isConfirmingDraft
                    }
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                  <span>
                    <strong>
                      Saya sudah memeriksa semua item dan selisih harganya.
                    </strong>
                    <small>
                      Centang setelah seluruh bahan, satuan, dan harga yang
                      ditandai sudah diperiksa atau diperbaiki.
                    </small>
                  </span>
                </label>
                <button
                  type="button"
                  className="dc-dash__btn dc-dash__btn--red"
                  disabled={
                    !activeDraft ||
                    activeDraft.status !== "draft" ||
                    !confirmed ||
                    isConfirmingDraft ||
                    isSyncingDraft
                  }
                  onClick={handleConfirmDraft}
                >
                  {isConfirmingDraft
                    ? "Menyimpan..."
                    : activeDraft?.status === "confirmed"
                    ? "Terkonfirmasi"
                    : "Konfirmasi draft"}
                </button>
              </section>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
