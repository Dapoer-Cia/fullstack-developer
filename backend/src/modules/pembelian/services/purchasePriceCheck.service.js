import env from "../../../config/env.js";

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function evaluatePurchasePrice({
  hargaPerSatuanDasar,
  hargaReferensi,
  thresholdPct = env.PRICE_WARNING_THRESHOLD_PCT,
}) {
  const refAvailable =
    hargaReferensi !== null &&
    hargaReferensi !== undefined &&
    Number.isFinite(Number(hargaReferensi)) &&
    Number(hargaReferensi) > 0;

  const actualAvailable =
    hargaPerSatuanDasar !== null &&
    hargaPerSatuanDasar !== undefined &&
    Number.isFinite(Number(hargaPerSatuanDasar)) &&
    Number(hargaPerSatuanDasar) >= 0;

  if (!refAvailable || !actualAvailable) {
    return {
      harga_referensi:
        hargaReferensi !== null &&
        hargaReferensi !== undefined &&
        Number.isFinite(Number(hargaReferensi))
          ? roundTo(hargaReferensi, 4)
          : null,
      harga_per_satuan_dasar: actualAvailable
        ? roundTo(hargaPerSatuanDasar, 4)
        : null,
      selisih_harga: null,
      selisih_persen: null,
      arah_selisih: null,
      ambang_peringatan_persen: thresholdPct,
      status_harga: "no_reference",
      pesan_harga:
        "Harga referensi belum tersedia atau satuan dasar belum terpetakan",
    };
  }

  const ref = Number(hargaReferensi);
  const actual = Number(hargaPerSatuanDasar);
  const selisihHarga = roundTo(actual - ref, 4);
  const selisihPersen = roundTo(((actual - ref) / ref) * 100, 2);
  const isWarning = Math.abs(selisihPersen) >= thresholdPct;

  let arahSelisih = "equal";
  if (selisihHarga > 0) arahSelisih = "above";
  else if (selisihHarga < 0) arahSelisih = "below";

  const signedPct =
    selisihPersen > 0 ? `+${selisihPersen}%` : `${selisihPersen}%`;

  let pesanHarga = `Harga transaksi dalam batas wajar (${signedPct} dari harga referensi)`;
  if (isWarning && arahSelisih === "above") {
    pesanHarga = `Peringatan harga: ${signedPct} di atas harga referensi`;
  } else if (isWarning && arahSelisih === "below") {
    pesanHarga = `Peringatan harga: ${signedPct} di bawah harga referensi`;
  }

  return {
    harga_referensi: roundTo(ref, 4),
    harga_per_satuan_dasar: roundTo(actual, 4),
    selisih_harga: selisihHarga,
    selisih_persen: selisihPersen,
    arah_selisih: arahSelisih,
    ambang_peringatan_persen: thresholdPct,
    status_harga: isWarning ? "warning" : "normal",
    pesan_harga: pesanHarga,
  };
}
