import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateMaterialRequirements } from "../src/modules/produksi/services/materialRequirementCalculator.js";

function makeItem(overrides = {}) {
  return {
    bahan_baku_id: "11111111-1111-4111-8111-111111111111",
    nama_bahan: "Terigu Segitiga Biru",
    satuan_id: "22222222-2222-4222-8222-222222222221",
    nama_satuan: "kg",
    simbol_satuan: "kg",
    faktor_konversi: 1000,
    konversi_tervalidasi: true,
    satuan_dasar: "gram",
    jumlah: 1,
    harga_referensi: 12,
    ...overrides,
  };
}

describe("Production Cost Estimation — Unit Conversion, Cost & Stock Validation", () => {
  it("1. Valid mass-to-mass conversion (kg -> gram) calculates converted quantity and cost accurately", () => {
    const item = makeItem({
      nama_bahan: "Terigu",
      nama_satuan: "kg",
      simbol_satuan: "kg",
      satuan_dasar: "gram",
      faktor_konversi: 1000,
      jumlah: 2.5,
      harga_referensi: 12,
    });

    const ledger = new Map([[item.bahan_baku_id, { saldo_stok: 10000, rata_biaya_masuk: 14 }]]);
    const res = calculateMaterialRequirements({
      hasilProduksiResep: 25,
      jumlahTargetProduksi: 50,
      komposisiItems: [item],
      ledgerStatsByBahanId: ledger,
    });

    const row = res.items[0];
    assert.equal(row.kebutuhan_jumlah_resep, 5);
    assert.equal(row.kebutuhan_jumlah_dasar, 5000);
    assert.equal(row.biaya_satuan_dasar, 14);
    assert.equal(row.total_biaya_bahan, 70000);
    assert.equal(row.status_stok, "cukup");
    assert.equal(row.status_validasi, "cukup");
    assert.equal(res.ringkasan.estimasi_biaya_lengkap, true);
  });

  it("2. Valid volume-to-volume conversion (liter -> ml) calculates converted quantity and cost accurately", () => {
    const item = makeItem({
      bahan_baku_id: "11111111-1111-4111-8111-111111111112",
      nama_bahan: "Minyak Goreng",
      nama_satuan: "liter",
      simbol_satuan: "L",
      satuan_dasar: "ml",
      faktor_konversi: 1000,
      jumlah: 0.5,
      harga_referensi: 20,
    });

    const ledger = new Map([[item.bahan_baku_id, { saldo_stok: 5000, rata_biaya_masuk: 24 }]]);
    const res = calculateMaterialRequirements({
      hasilProduksiResep: 10,
      jumlahTargetProduksi: 20,
      komposisiItems: [item],
      ledgerStatsByBahanId: ledger,
    });

    const row = res.items[0];
    assert.equal(row.kebutuhan_jumlah_resep, 1);
    assert.equal(row.kebutuhan_jumlah_dasar, 1000);
    assert.equal(row.biaya_satuan_dasar, 24);
    assert.equal(row.total_biaya_bahan, 24000);
    assert.equal(row.status_stok, "cukup");
  });

  it("3. Configured Garam sdt -> gram conversion computes converted requirement and cost accurately", () => {
    // Explicitly configured test factor (example: 6 gram/sdt once verified by business)
    const garam = makeItem({
      bahan_baku_id: "30dadb3b-f6a9-49a1-8c52-6e7ee1839b1d",
      nama_bahan: "Garam",
      nama_satuan: "sdt",
      simbol_satuan: "sdt",
      satuan_dasar: "gram",
      faktor_konversi: 6,
      konversi_tervalidasi: true,
      jumlah: 0.5,
      harga_referensi: 23,
    });

    const ledger = new Map([[garam.bahan_baku_id, { saldo_stok: 1000, rata_biaya_masuk: 23 }]]);
    const res = calculateMaterialRequirements({
      hasilProduksiResep: 10,
      jumlahTargetProduksi: 20,
      komposisiItems: [garam],
      ledgerStatsByBahanId: ledger,
    });

    const row = res.items[0];
    assert.equal(row.kebutuhan_jumlah_resep, 1);
    assert.equal(row.kebutuhan_jumlah_dasar, 6);
    assert.equal(row.biaya_satuan_dasar, 23);
    assert.equal(row.total_biaya_bahan, 138);
    assert.equal(row.status_stok, "cukup");
    assert.equal(row.status_validasi, "cukup");
    assert.equal(res.ringkasan.total_biaya_bahan, 138);
  });

  it("4. Missing conversion factor (null / undefined) is rejected as konversi_tidak_valid without Rp 0 cost", () => {
    for (const missingVal of [null, undefined, ""]) {
      const item = makeItem({
        nama_bahan: "Garam",
        nama_satuan: "sdt",
        simbol_satuan: "sdt",
        faktor_konversi: missingVal,
        konversi_tervalidasi: true,
      });

      const res = calculateMaterialRequirements({
        hasilProduksiResep: 10,
        jumlahTargetProduksi: 20,
        komposisiItems: [item],
        ledgerStatsByBahanId: new Map([[item.bahan_baku_id, { saldo_stok: 1000, rata_biaya_masuk: 23 }]]),
      });

      const row = res.items[0];
      assert.equal(row.konversi_tervalidasi, false);
      assert.equal(row.status_stok, "konversi_tidak_valid");
      assert.equal(row.status_validasi, "konversi_tidak_valid");
      assert.equal(row.kebutuhan_jumlah_dasar, null);
      assert.equal(row.biaya_satuan_dasar, null);
      assert.equal(row.total_biaya_bahan, null);
      assert.equal(res.ringkasan.semua_stok_cukup, false);
      assert.equal(res.ringkasan.total_biaya_bahan, null);
    }
  });

  it("5. Zero conversion factor is rejected as konversi_tidak_valid and never produces Rp 0", () => {
    const item = makeItem({
      nama_bahan: "Garam",
      nama_satuan: "sdt",
      simbol_satuan: "sdt",
      faktor_konversi: 0,
      konversi_tervalidasi: true,
    });

    const res = calculateMaterialRequirements({
      hasilProduksiResep: 10,
      jumlahTargetProduksi: 20,
      komposisiItems: [item],
      ledgerStatsByBahanId: new Map([[item.bahan_baku_id, { saldo_stok: 1000, rata_biaya_masuk: 23 }]]),
    });

    assert.equal(res.items[0].status_stok, "konversi_tidak_valid");
    assert.equal(res.items[0].total_biaya_bahan, null);
    assert.equal(res.ringkasan.semua_stok_cukup, false);
  });

  it("6. Negative conversion factor is rejected as konversi_tidak_valid and never produces negative or Rp 0 cost", () => {
    const item = makeItem({
      nama_bahan: "Garam",
      nama_satuan: "sdt",
      simbol_satuan: "sdt",
      faktor_konversi: -5,
      konversi_tervalidasi: true,
    });

    const res = calculateMaterialRequirements({
      hasilProduksiResep: 10,
      jumlahTargetProduksi: 20,
      komposisiItems: [item],
      ledgerStatsByBahanId: new Map([[item.bahan_baku_id, { saldo_stok: 1000, rata_biaya_masuk: 23 }]]),
    });

    assert.equal(res.items[0].status_stok, "konversi_tidak_valid");
    assert.equal(res.items[0].kebutuhan_jumlah_dasar, null);
    assert.equal(res.items[0].total_biaya_bahan, null);
  });

  it("7. Missing base-unit cost returns biaya_tidak_tersedia and null cost (never Rp 0)", () => {
    const item = makeItem({
      nama_bahan: "Vanili",
      nama_satuan: "gram",
      simbol_satuan: "g",
      satuan_dasar: "gram",
      faktor_konversi: 1,
      konversi_tervalidasi: true,
      jumlah: 10,
      harga_referensi: 0,
    });

    const res = calculateMaterialRequirements({
      hasilProduksiResep: 10,
      jumlahTargetProduksi: 10,
      komposisiItems: [item],
      ledgerStatsByBahanId: new Map([[item.bahan_baku_id, { saldo_stok: 500, rata_biaya_masuk: 0 }]]),
    });

    const row = res.items[0];
    assert.equal(row.status_stok, "cukup");
    assert.equal(row.status_biaya, "biaya_tidak_tersedia");
    assert.equal(row.status_validasi, "biaya_tidak_tersedia");
    assert.equal(row.biaya_satuan_dasar, null);
    assert.equal(row.total_biaya_bahan, null);
    assert.equal(res.ringkasan.estimasi_biaya_lengkap, false);
    assert.equal(res.ringkasan.total_biaya_bahan, null);
  });

  it("8. Insufficient stock returns stok_tidak_cukup with exact shortage in base unit", () => {
    const item = makeItem({
      nama_bahan: "Wijen",
      nama_satuan: "kg",
      simbol_satuan: "kg",
      satuan_dasar: "gram",
      faktor_konversi: 1000,
      jumlah: 1,
      harga_referensi: 57,
    });

    const res = calculateMaterialRequirements({
      hasilProduksiResep: 10,
      jumlahTargetProduksi: 20,
      komposisiItems: [item],
      ledgerStatsByBahanId: new Map([[item.bahan_baku_id, { saldo_stok: 1200, rata_biaya_masuk: 57 }]]),
    });

    const row = res.items[0];
    assert.equal(row.kebutuhan_jumlah_dasar, 2000);
    assert.equal(row.status_stok, "stok_tidak_cukup");
    assert.equal(row.status_validasi, "stok_tidak_cukup");
    assert.equal(row.kekurangan_stok, 800);
    assert.equal(res.ringkasan.semua_stok_cukup, false);
    assert.equal(res.ringkasan.jumlah_bahan_kurang, 1);
  });

  it("9 & 10. Mixed recipe with valid item + unvalidated Garam sdt marks summary partial and never treats invalid conversion as Rp 0 or sufficient", () => {
    const validTerigu = makeItem({
      bahan_baku_id: "11111111-1111-4111-8111-111111111111",
      nama_bahan: "Terigu",
      nama_satuan: "kg",
      simbol_satuan: "kg",
      satuan_dasar: "gram",
      faktor_konversi: 1000,
      konversi_tervalidasi: true,
      jumlah: 1,
      harga_referensi: 12,
    });
    const invalidGaram = makeItem({
      bahan_baku_id: "30dadb3b-f6a9-49a1-8c52-6e7ee1839b1d",
      nama_bahan: "Garam",
      nama_satuan: "sdt",
      simbol_satuan: "sdt",
      satuan_dasar: "gram",
      faktor_konversi: 1,
      konversi_tervalidasi: false,
      jumlah: 0.5,
      harga_referensi: 23,
    });

    const ledger = new Map([
      [validTerigu.bahan_baku_id, { saldo_stok: 5000, rata_biaya_masuk: 12 }],
      [invalidGaram.bahan_baku_id, { saldo_stok: 1000, rata_biaya_masuk: 23 }],
    ]);

    const res = calculateMaterialRequirements({
      hasilProduksiResep: 10,
      jumlahTargetProduksi: 20,
      komposisiItems: [validTerigu, invalidGaram],
      ledgerStatsByBahanId: ledger,
    });

    assert.equal(res.items[0].total_biaya_bahan, 24000);
    assert.equal(res.items[0].status_stok, "cukup");

    assert.equal(res.items[1].status_stok, "konversi_tidak_valid");
    assert.equal(res.items[1].status_biaya, "konversi_tidak_valid");
    assert.equal(res.items[1].biaya_satuan_dasar, null);
    assert.equal(res.items[1].total_biaya_bahan, null);
    assert.ok(res.items[1].pesan_validasi.includes("Garam"));

    assert.equal(res.ringkasan.semua_stok_cukup, false);
    assert.equal(res.ringkasan.estimasi_biaya_lengkap, false);
    assert.equal(res.ringkasan.status_estimasi_biaya, "parsial");
    assert.equal(res.ringkasan.jumlah_konversi_tidak_valid, 1);
    assert.equal(res.ringkasan.bahan_perlu_konfigurasi.length, 1);
    assert.equal(res.ringkasan.bahan_perlu_konfigurasi[0].nama_bahan, "Garam");
  });
});
