import crypto from "node:crypto";
import pool from "../../../config/database.js";
import { evaluatePurchasePrice } from "./purchasePriceCheck.service.js";

const UNIT_ALIASES = Object.freeze({
  kilo: "kg",
  kilogram: "kg",
  kgs: "kg",
  gr: "gram",
  g: "gram",
  gram: "gram",
  ons: "ons",
  ltr: "liter",
  l: "liter",
  liter: "liter",
  mililiter: "ml",
  ml: "ml",
  cc: "ml",
  btr: "butir",
  butir: "butir",
  pcs: "pcs",
  buah: "pcs",
  biji: "pcs",
  unit: "pcs",
  bks: "bungkus",
  bungkus: "bungkus",
  pak: "pack",
  pack: "pack",
  btl: "botol",
  botol: "botol",
  sct: "sachet",
  sachet: "sachet",
  dus: "dus",
  karton: "karton",
  kaleng: "kaleng",
  kantong: "kantong",
  pouch: "pouch",
  sak: "sak",
  karung: "karung",
  renteng: "renteng",
  box: "box",
  toples: "toples",
  ikat: "ikat",
  sdt: "sendok teh",
  sdm: "sendok makan",
});

const PACKAGING_UNITS = new Set([
  "bungkus",
  "pack",
  "botol",
  "sachet",
  "dus",
  "karton",
  "kaleng",
  "kantong",
  "pouch",
  "sak",
  "karung",
  "renteng",
  "box",
  "toples",
  "ikat",
  "ball",
  "bal",
  "renceng",
]);

const MEASURABLE_STANDARD_UNITS = Object.freeze({
  gram: { satuan_dasar: "gram", simbol_dasar: "g", faktor_ke_dasar: 1, dimensi: "mass" },
  kg: { satuan_dasar: "gram", simbol_dasar: "g", faktor_ke_dasar: 1000, dimensi: "mass" },
  ons: { satuan_dasar: "gram", simbol_dasar: "g", faktor_ke_dasar: 100, dimensi: "mass" },
  ml: { satuan_dasar: "ml", simbol_dasar: "ml", faktor_ke_dasar: 1, dimensi: "volume" },
  liter: { satuan_dasar: "ml", simbol_dasar: "ml", faktor_ke_dasar: 1000, dimensi: "volume" },
  butir: { satuan_dasar: "butir", simbol_dasar: "btr", faktor_ke_dasar: 1, dimensi: "count" },
  pcs: { satuan_dasar: "pcs", simbol_dasar: "pcs", faktor_ke_dasar: 1, dimensi: "count" },
});

const AMBIGUOUS_GENERIC_NAMES = new Set([
  "bahan",
  "bahan baku",
  "barang",
  "bumbu",
  "lainnya",
  "lain-lain",
  "belanja",
  "item",
  "produk",
  "kemasan",
  "plastik",
]);

export function normalizeText(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function normalizeSafeVariation(value) {
  return normalizeText(value)
    .replace(/^(beli|pembelian|tambah)\s+/i, "")
    .replace(/[.,;:/_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeUnitToken(unit) {
  const cleaned = normalizeText(unit);
  return UNIT_ALIASES[cleaned] || cleaned;
}

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

function toTitleCase(text) {
  return String(text ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Normalize packaging expressions such as:
 * - "12 bungkus x 250 gram"
 * - "5 botol x 1 liter"
 * - "3 pack x 500 gram"
 * either embedded in satuan, nama_bahan, or explicit isi_per_kemasan + satuan_isi fields.
 */
export function parsePackagingNormalization(rawItem) {
  const rawQty = Number(rawItem.jumlah);
  const rawPrice = Number(rawItem.harga_satuan ?? 0);
  const rawUnitStr = String(rawItem.satuan ?? "").trim();
  const rawNameStr = String(rawItem.nama_bahan ?? "").trim();

  // Case 1: explicit structured packaging fields
  if (
    rawItem.isi_per_kemasan !== undefined &&
    Number(rawItem.isi_per_kemasan) > 0 &&
    rawItem.satuan_isi
  ) {
    const jumlahKemasan = roundTo(rawQty, 4);
    const isiPerKemasan = roundTo(Number(rawItem.isi_per_kemasan), 4);
    const satuanIsi = normalizeUnitToken(rawItem.satuan_isi);
    const std = MEASURABLE_STANDARD_UNITS[satuanIsi];
    const subtotal = roundTo(jumlahKemasan * rawPrice, 2);

    if (std) {
      const totalIsi = roundTo(jumlahKemasan * isiPerKemasan, 4);
      const totalKuantitasDasar = roundTo(totalIsi * std.faktor_ke_dasar, 4);
      return {
        normalized: true,
        cleaned_nama_bahan: rawNameStr,
        jumlah_kemasan: jumlahKemasan,
        satuan_kemasan: normalizeUnitToken(rawUnitStr) || "kemasan",
        isi_per_kemasan: isiPerKemasan,
        satuan_isi: satuanIsi,
        total_isi: totalIsi,
        total_kuantitas_dasar: totalKuantitasDasar,
        satuan_dasar_hasil: std.satuan_dasar,
        subtotal_harga: subtotal,
      };
    }
  }

  // Case 2: pattern inside satuan string, e.g. "bungkus x 250 gram", "botol x 1 liter", "pack @ 500 g"
  const unitPackRegex =
    /^([a-zA-Z]+)\s*(?:x|×|@|\*)\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)$/i;
  const unitMatch = rawUnitStr.match(unitPackRegex);
  if (unitMatch) {
    const satuanKemasan = normalizeUnitToken(unitMatch[1]);
    const isiPerKemasan = Number(unitMatch[2].replace(",", "."));
    const satuanIsi = normalizeUnitToken(unitMatch[3]);
    const std = MEASURABLE_STANDARD_UNITS[satuanIsi];

    if (PACKAGING_UNITS.has(satuanKemasan) && isiPerKemasan > 0 && std) {
      const jumlahKemasan = roundTo(rawQty, 4);
      const totalIsi = roundTo(jumlahKemasan * isiPerKemasan, 4);
      const totalKuantitasDasar = roundTo(totalIsi * std.faktor_ke_dasar, 4);
      const subtotal = roundTo(jumlahKemasan * rawPrice, 2);

      return {
        normalized: true,
        cleaned_nama_bahan: rawNameStr,
        jumlah_kemasan: jumlahKemasan,
        satuan_kemasan: satuanKemasan,
        isi_per_kemasan: roundTo(isiPerKemasan, 4),
        satuan_isi: satuanIsi,
        total_isi: totalIsi,
        total_kuantitas_dasar: totalKuantitasDasar,
        satuan_dasar_hasil: std.satuan_dasar,
        subtotal_harga: subtotal,
      };
    }
  }

  // Case 3: pattern inside nama_bahan, e.g. "Margarin Blue Band 12 bungkus x 250 gram" or "Minyak 5 botol x 1 liter"
  const namePackRegex =
    /(.*?)\b(\d+(?:[.,]\d+)?)?\s*(bungkus|bks|pack|pak|botol|btl|sachet|sct|dus|karton|kaleng|kantong|pouch|sak|karung|box|toples)\s*(?:x|×|@|\*)\s*(\d+(?:[.,]\d+)?)\s*(kg|kilogram|kilo|gram|gr|g|ons|liter|ltr|l|ml|mililiter|cc|butir|btr|pcs)\b(.*)$/i;
  const nameMatch = rawNameStr.match(namePackRegex);
  if (nameMatch) {
    const prefixName = `${nameMatch[1] || ""} ${nameMatch[6] || ""}`
      .replace(/\s+/g, " ")
      .trim();
    const embeddedPackCount = nameMatch[2]
      ? Number(nameMatch[2].replace(",", "."))
      : rawQty;
    const satuanKemasan = normalizeUnitToken(nameMatch[3]);
    const isiPerKemasan = Number(nameMatch[4].replace(",", "."));
    const satuanIsi = normalizeUnitToken(nameMatch[5]);
    const std = MEASURABLE_STANDARD_UNITS[satuanIsi];

    if (embeddedPackCount > 0 && isiPerKemasan > 0 && std) {
      const jumlahKemasan = roundTo(embeddedPackCount, 4);
      const totalIsi = roundTo(jumlahKemasan * isiPerKemasan, 4);
      const totalKuantitasDasar = roundTo(totalIsi * std.faktor_ke_dasar, 4);
      const subtotal = roundTo(jumlahKemasan * rawPrice, 2);

      return {
        normalized: true,
        cleaned_nama_bahan: prefixName || rawNameStr,
        jumlah_kemasan: jumlahKemasan,
        satuan_kemasan: satuanKemasan,
        isi_per_kemasan: roundTo(isiPerKemasan, 4),
        satuan_isi: satuanIsi,
        total_isi: totalIsi,
        total_kuantitas_dasar: totalKuantitasDasar,
        satuan_dasar_hasil: std.satuan_dasar,
        subtotal_harga: subtotal,
      };
    }
  }

  // Case 4: packaging suffix with size directly in nama_bahan when satuan is packaging (e.g. "Margarin 250 gram", satuan="bungkus")
  const satuanNorm = normalizeUnitToken(rawUnitStr);
  if (PACKAGING_UNITS.has(satuanNorm)) {
    const sizeInNameRegex =
      /(.*?)\b(\d+(?:[.,]\d+)?)\s*(kg|kilogram|kilo|gram|gr|g|ons|liter|ltr|l|ml|mililiter|cc|butir|btr|pcs)\b(.*)$/i;
    const sizeMatch = rawNameStr.match(sizeInNameRegex);
    if (sizeMatch) {
      const cleanedName = `${sizeMatch[1] || ""} ${sizeMatch[4] || ""}`
        .replace(/\s+/g, " ")
        .trim();
      const isiPerKemasan = Number(sizeMatch[2].replace(",", "."));
      const satuanIsi = normalizeUnitToken(sizeMatch[3]);
      const std = MEASURABLE_STANDARD_UNITS[satuanIsi];

      if (isiPerKemasan > 0 && std) {
        const jumlahKemasan = roundTo(rawQty, 4);
        const totalIsi = roundTo(jumlahKemasan * isiPerKemasan, 4);
        const totalKuantitasDasar = roundTo(totalIsi * std.faktor_ke_dasar, 4);
        const subtotal = roundTo(jumlahKemasan * rawPrice, 2);

        return {
          normalized: true,
          cleaned_nama_bahan: cleanedName || rawNameStr,
          jumlah_kemasan: jumlahKemasan,
          satuan_kemasan: satuanNorm,
          isi_per_kemasan: roundTo(isiPerKemasan, 4),
          satuan_isi: satuanIsi,
          total_isi: totalIsi,
          total_kuantitas_dasar: totalKuantitasDasar,
          satuan_dasar_hasil: std.satuan_dasar,
          subtotal_harga: subtotal,
        };
      }
    }
  }

  return { normalized: false };
}

async function loadActiveMasterCatalog(db = pool) {
  const bahanRes = await db.query(
    `SELECT id, nama_bahan, satuan_dasar, harga_referensi, aktif
     FROM bahan_baku
     WHERE aktif IS TRUE
     ORDER BY nama_bahan ASC;`
  );
  const satuanRes = await db.query(
    `SELECT sb.id, sb.bahan_baku_id, sb.nama_satuan, sb.simbol, sb.faktor_konversi, sb.adalah_default, sb.konversi_tervalidasi
     FROM satuan_bahan sb
     JOIN bahan_baku bb ON bb.id = sb.bahan_baku_id
     WHERE bb.aktif IS TRUE
     ORDER BY sb.adalah_default DESC, sb.faktor_konversi ASC;`
  );
  const aliasRes = await db.query(
    `SELECT a.id, a.bahan_baku_id, a.nama_alias, a.nama_alias_normal
     FROM alias_bahan_baku a
     JOIN bahan_baku bb ON bb.id = a.bahan_baku_id
     WHERE bb.aktif IS TRUE;`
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
  const bahanBySafeVar = new Map();
  const safeVarCollisions = new Set();

  for (const row of bahanRes.rows) {
    const entry = {
      ...row,
      harga_referensi: Number(row.harga_referensi),
      units: unitsByBahanId.get(row.id) || [],
    };
    bahanById.set(row.id, entry);
    bahanByNormName.set(normalizeText(row.nama_bahan), entry);

    const safeVar = normalizeSafeVariation(row.nama_bahan);
    if (safeVar) {
      if (bahanBySafeVar.has(safeVar) && bahanBySafeVar.get(safeVar).id !== entry.id) {
        safeVarCollisions.add(safeVar);
      } else {
        bahanBySafeVar.set(safeVar, entry);
      }
    }
  }

  const bahanByAliasNorm = new Map();
  for (const aliasRow of aliasRes.rows) {
    const target = bahanById.get(aliasRow.bahan_baku_id);
    if (!target) continue;
    bahanByAliasNorm.set(aliasRow.nama_alias_normal, {
      bahan: target,
      alias: aliasRow,
    });

    const safeAliasVar = normalizeSafeVariation(aliasRow.nama_alias);
    if (safeAliasVar && !bahanBySafeVar.has(safeAliasVar)) {
      bahanBySafeVar.set(safeAliasVar, target);
    }
  }

  for (const col of safeVarCollisions) {
    bahanBySafeVar.delete(col);
  }

  return {
    allBahan: Array.from(bahanById.values()),
    bahanById,
    bahanByNormName,
    bahanByAliasNorm,
    bahanBySafeVar,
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

function evaluateAutoCreatePlan({
  namaBahanInput,
  satuanToken,
  jumlah,
  hargaSatuan,
  subtotal,
  packagingInfo,
  candidates,
}) {
  const normName = normalizeText(namaBahanInput);

  // Reject blank, too short, numeric-only, or generic ambiguous names
  if (
    !normName ||
    normName.length < 3 ||
    /^\d+$/.test(normName) ||
    AMBIGUOUS_GENERIC_NAMES.has(normName)
  ) {
    return {
      eligible: false,
      reason:
        "Nama bahan terlalu umum atau belum spesifik. Periksa dan pilih atau buat master bahan baku secara manual.",
    };
  }

  // If there are similar existing master candidates, require manual review to avoid duplicate masters
  if (candidates.length > 0) {
    return {
      eligible: false,
      reason:
        "Terdapat bahan baku serupa di master. Periksa apakah bahan ini sama dengan master yang ada atau buat master baru.",
    };
  }

  // Packaging normalized (e.g. "12 bungkus x 250 gram") -> measurable base unit known!
  if (packagingInfo.normalized) {
    const std = MEASURABLE_STANDARD_UNITS[packagingInfo.satuan_isi];
    if (!std) {
      return {
        eligible: false,
        reason: "Satuan isi kemasan tidak dapat dinormalisasi ke satuan dasar.",
      };
    }

    const hargaPerSatuanDasar =
      packagingInfo.total_kuantitas_dasar > 0
        ? roundTo(subtotal / packagingInfo.total_kuantitas_dasar, 4)
        : 0;

    return {
      eligible: true,
      plan: {
        nama_bahan: toTitleCase(packagingInfo.cleaned_nama_bahan || namaBahanInput),
        satuan_dasar: std.satuan_dasar,
        simbol_satuan_dasar: std.simbol_dasar,
        satuan_input: std.satuan_dasar,
        faktor_konversi: 1,
        jumlah_dasar: packagingInfo.total_kuantitas_dasar,
        harga_per_satuan_dasar: hargaPerSatuanDasar,
        harga_referensi_awal: hargaPerSatuanDasar,
      },
    };
  }

  // Packaging unit without measurable content -> NEVER treat packaging as base unit!
  if (PACKAGING_UNITS.has(satuanToken)) {
    return {
      eligible: false,
      reason: `Satuan kemasan "${satuanToken}" tidak dapat dijadikan satuan dasar otomatis tanpa ukuran isi (contoh: 12 bungkus x 250 gram).`,
    };
  }

  // Must be a known measurable standard unit
  const stdUnit = MEASURABLE_STANDARD_UNITS[satuanToken];
  if (!stdUnit) {
    return {
      eligible: false,
      reason: `Satuan "${satuanToken}" bukan satuan dasar terstandar. Lakukan review untuk menentukan satuan dasar dan konversi.`,
    };
  }

  const jumlahDasar = roundTo(jumlah * stdUnit.faktor_ke_dasar, 4);
  const hargaPerSatuanDasar =
    jumlahDasar > 0 ? roundTo(subtotal / jumlahDasar, 4) : 0;

  return {
    eligible: true,
    plan: {
      nama_bahan: toTitleCase(namaBahanInput),
      satuan_dasar: stdUnit.satuan_dasar,
      simbol_satuan_dasar: stdUnit.simbol_dasar,
      satuan_input: satuanToken,
      faktor_konversi: stdUnit.faktor_ke_dasar,
      jumlah_dasar: jumlahDasar,
      harga_per_satuan_dasar: hargaPerSatuanDasar,
      harga_referensi_awal: hargaPerSatuanDasar,
    },
  };
}

export async function matchAndEvaluatePurchaseItems(rawItems, db = pool) {
  const catalog = await loadActiveMasterCatalog(db);
  const evaluatedItems = [];

  for (const rawItem of rawItems) {
    const packagingInfo = parsePackagingNormalization(rawItem);
    const effectiveRawName = packagingInfo.normalized
      ? packagingInfo.cleaned_nama_bahan
      : rawItem.nama_bahan;
    const jumlah = packagingInfo.normalized
      ? packagingInfo.total_kuantitas_dasar
      : roundTo(Number(rawItem.jumlah), 4);
    const subtotal = packagingInfo.normalized
      ? packagingInfo.subtotal_harga
      : roundTo(Number(rawItem.jumlah) * Number(rawItem.harga_satuan), 2);
    const hargaSatuan = packagingInfo.normalized
      ? jumlah > 0
        ? roundTo(subtotal / jumlah, 4)
        : 0
      : roundTo(Number(rawItem.harga_satuan), 4);
    const effectiveRawSatuan = packagingInfo.normalized
      ? packagingInfo.satuan_dasar_hasil
      : rawItem.satuan;

    let matchedBahan = null;
    let matchSource = null;

    if (rawItem.bahan_baku_id) {
      matchedBahan = catalog.bahanById.get(rawItem.bahan_baku_id) || null;
      if (matchedBahan) matchSource = "explicit_id";
    } else if (effectiveRawName) {
      const normQuery = normalizeText(effectiveRawName);
      // 1. Exact match nama master
      if (catalog.bahanByNormName.has(normQuery)) {
        matchedBahan = catalog.bahanByNormName.get(normQuery);
        matchSource = "exact_master";
      }
      // 2. Explicit alias match
      else if (catalog.bahanByAliasNorm.has(normQuery)) {
        matchedBahan = catalog.bahanByAliasNorm.get(normQuery).bahan;
        matchSource = "explicit_alias";
      }
      // 3. Safe normalized variation match (only unambiguous exact variation)
      else {
        const safeVar = normalizeSafeVariation(effectiveRawName);
        if (safeVar && catalog.bahanBySafeVar.has(safeVar)) {
          matchedBahan = catalog.bahanBySafeVar.get(safeVar);
          matchSource = "normalized_exact";
        }
      }
    }

    const namaBahanInput =
      String(effectiveRawName || "").trim() || matchedBahan?.nama_bahan || "";
    const satuanInput =
      String(effectiveRawSatuan || "").trim() || "";
    const satuanToken = normalizeUnitToken(satuanInput);

    const fieldBelumLengkap = [];
    const catatanPemeriksaan = [];

    let matchStatus = "needs_review";
    let autoCreatePlan = null;
    let candidates = [];

    if (matchedBahan) {
      matchStatus = "matched";
    } else {
      candidates = findSuggestedCandidates(namaBahanInput, catalog.allBahan);
      const autoEval = evaluateAutoCreatePlan({
        namaBahanInput,
        satuanToken,
        jumlah,
        hargaSatuan,
        subtotal,
        packagingInfo,
        candidates,
      });

      if (autoEval.eligible) {
        matchStatus = "auto_create";
        matchSource = "auto_create";
        autoCreatePlan = autoEval.plan;
        catatanPemeriksaan.push(
          `Bahan baru "${autoCreatePlan.nama_bahan}" akan dibuat otomatis saat konfirmasi dengan satuan dasar "${autoCreatePlan.satuan_dasar}".`
        );
      } else {
        matchStatus = "needs_review";
        matchSource = "needs_review";
        fieldBelumLengkap.push("bahan_baku_id");
        catatanPemeriksaan.push(autoEval.reason);
      }
    }

    const matchedUnit = resolveUnitForBahan(
      matchedBahan,
      satuanInput,
      rawItem.satuan_id
    );

    if (matchedBahan && !matchedUnit) {
      fieldBelumLengkap.push("satuan_id");
      catatanPemeriksaan.push(
        `Satuan "${satuanInput}" belum terdaftar pada bahan baku "${matchedBahan.nama_bahan}".`
      );
    }

    let faktorKonversi = null;
    let jumlahDasar = null;
    let hargaPerSatuanDasar = null;
    let konversiTervalidasi = true;

    if (matchedBahan && matchedUnit) {
      faktorKonversi = Number(matchedUnit.faktor_konversi);
      konversiTervalidasi =
        matchedUnit.konversi_tervalidasi !== undefined
          ? Boolean(matchedUnit.konversi_tervalidasi)
          : true;
      jumlahDasar = roundTo(jumlah * faktorKonversi, 4);
      hargaPerSatuanDasar =
        jumlahDasar > 0 ? roundTo(subtotal / jumlahDasar, 4) : null;
      if (!konversiTervalidasi) {
        fieldBelumLengkap.push("satuan_id");
        catatanPemeriksaan.push(
          `Konversi satuan "${matchedUnit.nama_satuan}" pada "${matchedBahan.nama_bahan}" belum tervalidasi.`
        );
      }
    } else if (matchStatus === "auto_create" && autoCreatePlan) {
      faktorKonversi = autoCreatePlan.faktor_konversi;
      jumlahDasar = autoCreatePlan.jumlah_dasar;
      hargaPerSatuanDasar = autoCreatePlan.harga_per_satuan_dasar;
    }

    const priceCheck = evaluatePurchasePrice({
      hargaPerSatuanDasar,
      hargaReferensi: matchedBahan ? matchedBahan.harga_referensi : null,
    });

    if (priceCheck.status_harga === "warning") {
      catatanPemeriksaan.push(priceCheck.pesan_harga);
    }

    const unitMatched =
      matchStatus === "matched"
        ? Boolean(matchedUnit && konversiTervalidasi)
        : matchStatus === "auto_create";

    evaluatedItems.push({
      item_id: rawItem.item_id || crypto.randomUUID(),
      nama_bahan_input: namaBahanInput,
      nama_bahan: matchedBahan
        ? matchedBahan.nama_bahan
        : autoCreatePlan
        ? autoCreatePlan.nama_bahan
        : namaBahanInput,
      bahan_baku_id: matchedBahan ? matchedBahan.id : null,
      match_status: matchStatus,
      match_source: matchSource,
      auto_create_plan: autoCreatePlan,
      kandidat_master: candidates,
      kemasan_info: packagingInfo.normalized
        ? {
            jumlah_kemasan: packagingInfo.jumlah_kemasan,
            satuan_kemasan: packagingInfo.satuan_kemasan,
            isi_per_kemasan: packagingInfo.isi_per_kemasan,
            satuan_isi: packagingInfo.satuan_isi,
            total_kuantitas_dasar: packagingInfo.total_kuantitas_dasar,
            satuan_dasar_hasil: packagingInfo.satuan_dasar_hasil,
            subtotal_harga: packagingInfo.subtotal_harga,
          }
        : null,
      jumlah,
      satuan_input: satuanInput,
      satuan: matchedUnit
        ? matchedUnit.nama_satuan
        : autoCreatePlan
        ? autoCreatePlan.satuan_input
        : satuanInput,
      satuan_id: matchedUnit ? matchedUnit.id : null,
      unit_matched: unitMatched,
      konversi_tervalidasi: konversiTervalidasi,
      satuan_dasar: matchedBahan
        ? matchedBahan.satuan_dasar
        : autoCreatePlan
        ? autoCreatePlan.satuan_dasar
        : null,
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
        matchStatus === "needs_review" ||
        !unitMatched ||
        priceCheck.status_harga === "warning",
      catatan_pemeriksaan: catatanPemeriksaan,
    });
  }

  const totalEstimasi = roundTo(
    evaluatedItems.reduce((acc, item) => acc + item.subtotal, 0),
    2
  );

  const matchedCount = evaluatedItems.filter(
    (i) => i.match_status === "matched"
  ).length;
  const autoCreateCount = evaluatedItems.filter(
    (i) => i.match_status === "auto_create"
  ).length;
  const needsReviewCount = evaluatedItems.filter(
    (i) => i.match_status === "needs_review"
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
      matched_count: matchedCount,
      auto_create_count: autoCreateCount,
      needs_review_count: needsReviewCount,
      unmatched_count: needsReviewCount,
      unit_unmatched_count: unitUnmatchedCount,
      price_warning_count: priceWarningCount,
      siap_dikonfirmasi:
        evaluatedItems.length > 0 &&
        needsReviewCount === 0 &&
        unitUnmatchedCount === 0,
    },
  };
}
