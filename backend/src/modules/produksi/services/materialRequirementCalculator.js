function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function calculateMaterialRequirements({
  hasilProduksiResep,
  jumlahTargetProduksi,
  komposisiItems,
  ledgerStatsByBahanId = new Map(),
}) {
  const baseYield = Number(hasilProduksiResep);
  const targetQty = Number(jumlahTargetProduksi);

  if (!Number.isFinite(baseYield) || baseYield <= 0) {
    throw new Error("Hasil produksi resep harus lebih besar dari 0");
  }

  if (!Number.isFinite(targetQty) || targetQty <= 0) {
    throw new Error("Jumlah produksi target/aktual harus lebih besar dari 0");
  }

  const rawScaleRatio = targetQty / baseYield;
  const scaleRatioRounded = roundTo(rawScaleRatio, 6);

  const items = komposisiItems.map((komp) => {
    const jumlahPerResep = Number(komp.jumlah);
    const faktorKonversi = Number(komp.faktor_konversi);
    const hargaReferensi = Number(komp.harga_referensi ?? 0);

    const kebutuhanJumlahSatuanResep = roundTo(
      jumlahPerResep * rawScaleRatio,
      4
    );
    const kebutuhanJumlahDasar = roundTo(
      jumlahPerResep * faktorKonversi * rawScaleRatio,
      4
    );

    const ledgerStat = ledgerStatsByBahanId.get(komp.bahan_baku_id);
    const stokTersedia =
      ledgerStat !== undefined ? roundTo(ledgerStat.saldo_stok, 4) : 0;

    const biayaSatuanAktual =
      ledgerStat && ledgerStat.rata_biaya_masuk > 0
        ? roundTo(ledgerStat.rata_biaya_masuk, 4)
        : roundTo(hargaReferensi, 4);

    const estimasiTotalBiaya = roundTo(
      kebutuhanJumlahDasar * biayaSatuanAktual,
      2
    );

    const selisihStok = roundTo(stokTersedia - kebutuhanJumlahDasar, 4);
    const kekuranganStok =
      kebutuhanJumlahDasar > stokTersedia
        ? roundTo(kebutuhanJumlahDasar - stokTersedia, 4)
        : 0;

    return {
      bahan_baku_id: komp.bahan_baku_id,
      nama_bahan: komp.nama_bahan,
      satuan_id: komp.satuan_id,
      nama_satuan_resep: komp.nama_satuan,
      simbol_satuan_resep: komp.simbol_satuan,
      faktor_konversi: faktorKonversi,
      satuan_dasar: komp.satuan_dasar,
      jumlah_per_resep: jumlahPerResep,
      kebutuhan_jumlah_resep: kebutuhanJumlahSatuanResep,
      kebutuhan_jumlah_dasar: kebutuhanJumlahDasar,
      stok_tersedia: stokTersedia,
      selisih_stok: selisihStok,
      kekurangan_stok: kekuranganStok,
      status_stok: kekuranganStok > 0 ? "kurang" : "cukup",
      biaya_satuan_dasar: biayaSatuanAktual,
      harga_referensi: roundTo(hargaReferensi, 4),
      total_biaya_bahan: estimasiTotalBiaya,
    };
  });

  const totalBiayaBahan = roundTo(
    items.reduce((acc, item) => acc + item.total_biaya_bahan, 0),
    2
  );
  const biayaBahanPerPouch = roundTo(totalBiayaBahan / targetQty, 2);
  const bahanKurang = items.filter((item) => item.status_stok === "kurang");

  return {
    hasil_produksi_resep: baseYield,
    jumlah_produksi_dihitung: targetQty,
    rasio_skala: scaleRatioRounded,
    items,
    ringkasan: {
      total_jenis_bahan: items.length,
      jumlah_bahan_kurang: bahanKurang.length,
      semua_stok_cukup: bahanKurang.length === 0,
      total_biaya_bahan: totalBiayaBahan,
      biaya_bahan_per_pouch: biayaBahanPerPouch,
    },
  };
}
