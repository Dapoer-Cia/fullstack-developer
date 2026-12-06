import crypto from "node:crypto";
import pool from "../../../config/database.js";
import { evaluatePurchasePrice } from "./purchasePriceCheck.service.js";

const UNIT_ALIASES = Object.freeze({
  kilo: "kg",
  kilogram: "kg",
  gr: "gram",
  g: "gram",
  ltr: "liter",
  l: "liter",
  mililiter: "ml",
  cc: "ml",
  btr: "butir",
  bks: "bungkus",
});

function normalizeText(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function normalizeUnitToken(unit) {
  const cleaned = normalizeText(unit);
  return UNIT_ALIASES[cleaned] || cleaned;
}

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

async function loadActiveMasterCatalog(db = pool) {
  const bahanRes = await db.query(
    `SELECT id, nama_bahan, satuan_dasar, harga_referensi, aktif
     FROM bahan_baku
     WHERE aktif IS TRUE
     ORDER BY nama_bahan ASC;`
  );

  const satuanRes = await db.query(
    `SELECT sb.id, sb.bahan_baku_id, sb.nama_satuan, sb.simbol, sb.faktor_konversi, sb.adalah_default
     FROM satuan_bahan sb
     JOIN bahan_baku bb ON bb.id = sb.bahan_baku_id
     WHERE bb.aktif IS TRUE
     ORDER BY sb.adalah_default DESC, sb.faktor_konversi ASC;`
  );

  const unitsByBahanId = new Map();
  for (const unitRow of satuanRes.rows) {
    if (!unitsByBahanId.has(unitRow.bahan_baku_id)) {
      unitsByBahanId.set(unitRow.bahan_baku_id, []);
    }
    unitsByBahanId.get(unitRow.bahan_baku_id).push(unitRow);
  }

  const bahanById = new Map();
  const bahanByNormName = new Map();

  for (const row of bahanRes.rows) {
    const entry = {
      ...row,
      harga_referensi: Number(row.harga_referensi),
      units: unitsByBahanId.get(row.id) || [],
    };
    bahanById.set(row.id, entry);
    bahanByNormName.set(normalizeText(row.nama_bahan), entry);
  }

  return {
    allBahan: Array.from(bahanById.values()),
    bahanById,
    bahanByNormName,
  };
}

function findSuggestedCandidates(rawName, allBahan) {
  const queryNorm = normalizeText(rawName);
  if (!queryNorm) return [];

  const tokens = queryNorm.split(" ").filter((t) => t.length >= 2);

  return allBahan
    .filter((b) => {
      const candidateNorm = normalizeText(b.nama_bahan);
      if (
        candidateNorm.includes(queryNorm) ||
        queryNorm.includes(candidateNorm)
      ) {
        return true;
      }
      return tokens.some((token) => candidateNorm.includes(token));
    })
    .slice(0, 5)
    .map((b) => ({
      id: b.id,
      nama_bahan: b.nama_bahan,
      satuan_dasar: b.satuan_dasar,
      harga_referensi: b.harga_referensi,
    }));
}

function resolveUnitForBahan(matchedBahan, rawSatuan, explicitSatuanId) {
  if (!matchedBahan) return null;

  if (explicitSatuanId) {
    return (
      matchedBahan.units.find((u) => u.id === explicitSatuanId) || null
    );
  }

  const targetUnit = normalizeUnitToken(rawSatuan);
  if (!targetUnit) return null;

  for (const unit of matchedBahan.units) {
    const unitNameNorm = normalizeUnitToken(unit.nama_satuan);
    const unitSymbolNorm = normalizeUnitToken(unit.simbol);
    if (unitNameNorm === targetUnit || unitSymbolNorm === targetUnit) {
      return unit;
    }
  }

  return null;
}

export async function matchAndEvaluatePurchaseItems(rawItems, db = pool) {
  const catalog = await loadActiveMasterCatalog(db);
  const evaluatedItems = [];

  for (const rawItem of rawItems) {
    const jumlah = roundTo(Number(rawItem.jumlah), 4);
    const hargaSatuan = roundTo(Number(rawItem.harga_satuan), 4);
    const subtotal = roundTo(jumlah * hargaSatuan, 2);

    let matchedBahan = null;
    if (rawItem.bahan_baku_id) {
      matchedBahan = catalog.bahanById.get(rawItem.bahan_baku_id) || null;
    } else if (rawItem.nama_bahan) {
      matchedBahan =
        catalog.bahanByNormName.get(normalizeText(rawItem.nama_bahan)) || null;
    }

    const fieldBelumLengkap = [];
    const catatanPemeriksaan = [];

    if (!matchedBahan) {
      fieldBelumLengkap.push("bahan_baku_id");
      catatanPemeriksaan.push(
        "Bahan baku belum cocok dengan master aktif. Periksa nama bahan atau petakan ke master bahan baku."
      );
    }

    const matchedUnit = resolveUnitForBahan(
      matchedBahan,
      rawItem.satuan,
      rawItem.satuan_id
    );

    if (matchedBahan && !matchedUnit) {
      fieldBelumLengkap.push("satuan_id");
      catatanPemeriksaan.push(
        `Satuan "${rawItem.satuan}" belum terdaftar pada bahan baku "${matchedBahan.nama_bahan}".`
      );
    }

    let faktorKonversi = null;
    let jumlahDasar = null;
    let hargaPerSatuanDasar = null;

    if (matchedBahan && matchedUnit) {
      faktorKonversi = Number(matchedUnit.faktor_konversi);
      jumlahDasar = roundTo(jumlah * faktorKonversi, 4);
      hargaPerSatuanDasar =
        jumlahDasar > 0 ? roundTo(subtotal / jumlahDasar, 4) : null;
    }

    const priceCheck = evaluatePurchasePrice({
      hargaPerSatuanDasar,
      hargaReferensi: matchedBahan ? matchedBahan.harga_referensi : null,
    });

    if (priceCheck.status_harga === "warning") {
      catatanPemeriksaan.push(priceCheck.pesan_harga);
    }

    const namaBahanInput =
      rawItem.nama_bahan?.trim() || matchedBahan?.nama_bahan || "";
    const satuanInput =
      rawItem.satuan?.trim() || matchedUnit?.nama_satuan || "";

    evaluatedItems.push({
      item_id: rawItem.item_id || crypto.randomUUID(),
      nama_bahan_input: namaBahanInput,
      nama_bahan: matchedBahan ? matchedBahan.nama_bahan : namaBahanInput,
      bahan_baku_id: matchedBahan ? matchedBahan.id : null,
      match_status: matchedBahan ? "matched" : "unmatched",
      kandidat_master: matchedBahan
        ? []
        : findSuggestedCandidates(namaBahanInput, catalog.allBahan),
      jumlah,
      satuan_input: satuanInput,
      satuan: matchedUnit ? matchedUnit.nama_satuan : satuanInput,
      satuan_id: matchedUnit ? matchedUnit.id : null,
      unit_matched: Boolean(matchedBahan && matchedUnit),
      satuan_dasar: matchedBahan ? matchedBahan.satuan_dasar : null,
      faktor_konversi: faktorKonversi,
      jumlah_dasar: jumlahDasar,
      harga_satuan: hargaSatuan,
      subtotal,
      harga_per_satuan_dasar: priceCheck.harga_per_satuan_dasar,
      harga_referensi: priceCheck.harga_referensi,
      selisih_harga: priceCheck.selisih_harga,
      selisih_persen: priceCheck.selisih_persen,
      arah_selisih: priceCheck.arah_selisih,
      status_harga: priceCheck.status_harga,
      pesan_harga: priceCheck.pesan_harga,
      field_belum_lengkap: fieldBelumLengkap,
      perlu_periksa:
        !matchedBahan || !matchedUnit || priceCheck.status_harga === "warning",
      catatan_pemeriksaan: catatanPemeriksaan,
    });
  }

  const totalEstimasi = roundTo(
    evaluatedItems.reduce((acc, item) => acc + item.subtotal, 0),
    2
  );

  const unmatchedCount = evaluatedItems.filter(
    (i) => i.match_status === "unmatched"
  ).length;
  const unitUnmatchedCount = evaluatedItems.filter(
    (i) => i.match_status === "matched" && !i.unit_matched
  ).length;
  const priceWarningCount = evaluatedItems.filter(
    (i) => i.status_harga === "warning"
  ).length;

  return {
    items: evaluatedItems,
    total_estimasi: totalEstimasi,
    summary: {
      total_item: evaluatedItems.length,
      matched_count: evaluatedItems.length - unmatchedCount,
      unmatched_count: unmatchedCount,
      unit_unmatched_count: unitUnmatchedCount,
      price_warning_count: priceWarningCount,
      siap_dikonfirmasi:
        evaluatedItems.length > 0 &&
        unmatchedCount === 0 &&
        unitUnmatchedCount === 0,
    },
  };
}
