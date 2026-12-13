function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function calculateMaterialRequirements({
  hasilProduksiResep,
  jumlahTargetProduksi,
  komposisiItems,
  ledgerStatsByBahanId = new Map(),
  fixedCosts = {},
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
    const konversiTervalidasi =
      komp.konversi_tervalidasi !== undefined
        ? Boolean(komp.konversi_tervalidasi)
        : true;

    const kebutuhanJumlahSatuanResep = roundTo(
      jumlahPerResep * rawScaleRatio,
      4
    );

    const ledgerStat = ledgerStatsByBahanId.get(komp.bahan_baku_id);
    const stokTersedia =
      ledgerStat !== undefined ? roundTo(ledgerStat.saldo_stok, 4) : 0;

    if (!konversiTervalidasi) {
      return {
        bahan_baku_id: komp.bahan_baku_id,
        nama_bahan: komp.nama_bahan,
        satuan_id: komp.satuan_id,
        nama_satuan_resep: komp.nama_satuan,
        simbol_satuan_resep: komp.simbol_satuan,
        faktor_konversi: faktorKonversi,
        konversi_tervalidasi: false,
        satuan_dasar: komp.satuan_dasar,
        jumlah_per_resep: jumlahPerResep,
        kebutuhan_jumlah_resep: kebutuhanJumlahSatuanResep,
        kebutuhan_jumlah_dasar: null,
        stok_tersedia: stokTersedia,
        selisih_stok: null,
        kekurangan_stok: null,
        status_stok: "konversi_tidak_valid",
        biaya_satuan_dasar: null,
        sumber_biaya: null,
        status_biaya: "konversi_tidak_valid",
        harga_referensi: hargaReferensi > 0 ? roundTo(hargaReferensi, 4) : null,
        total_biaya_bahan: null,
      };
    }

    const kebutuhanJumlahDasar = roundTo(
      jumlahPerResep * faktorKonversi * rawScaleRatio,
      4
    );

    let biayaSatuanAktual = null;
    let sumberBiaya = null;
    let statusBiaya = "harga_tidak_tersedia";

    if (ledgerStat && ledgerStat.rata_biaya_masuk > 0) {
      biayaSatuanAktual = roundTo(ledgerStat.rata_biaya_masuk, 4);
      sumberBiaya = "rata_biaya_ledger";
      statusBiaya = "valid";
    } else if (hargaReferensi > 0) {
      biayaSatuanAktual = roundTo(hargaReferensi, 4);
      sumberBiaya = "harga_referensi";
      statusBiaya = "valid";
    }

    const estimasiTotalBiaya =
      biayaSatuanAktual !== null
        ? roundTo(kebutuhanJumlahDasar * biayaSatuanAktual, 2)
        : null;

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
      konversi_tervalidasi: true,
      satuan_dasar: komp.satuan_dasar,
      jumlah_per_resep: jumlahPerResep,
      kebutuhan_jumlah_resep: kebutuhanJumlahSatuanResep,
      kebutuhan_jumlah_dasar: kebutuhanJumlahDasar,
      stok_tersedia: stokTersedia,
      selisih_stok: selisihStok,
      kekurangan_stok: kekuranganStok,
      status_stok: kekuranganStok > 0 ? "kurang" : "cukup",
      biaya_satuan_dasar: biayaSatuanAktual,
      sumber_biaya: sumberBiaya,
      status_biaya: statusBiaya,
      harga_referensi: hargaReferensi > 0 ? roundTo(hargaReferensi, 4) : null,
      total_biaya_bahan: estimasiTotalBiaya,
    };
  });

  const bahanKurang = items.filter((item) => item.status_stok === "kurang");
  const konversiTidakValid = items.filter(
    (item) => item.status_stok === "konversi_tidak_valid"
  );
  const bahanTanpaHarga = items.filter(
    (item) => item.status_biaya === "harga_tidak_tersedia"
  );
  const itemsDenganBiayaValid = items.filter(
    (item) => item.total_biaya_bahan !== null
  );

  const estimasiBiayaLengkap =
    items.length > 0 &&
    konversiTidakValid.length === 0 &&
    bahanTanpaHarga.length === 0;

  let statusEstimasiBiaya = "tidak_tersedia";
  if (estimasiBiayaLengkap) {
    statusEstimasiBiaya = "lengkap";
  } else if (itemsDenganBiayaValid.length > 0) {
    statusEstimasiBiaya = "parsial";
  }

  const totalBiayaBahan =
    itemsDenganBiayaValid.length > 0
      ? roundTo(
          itemsDenganBiayaValid.reduce(
            (acc, item) => acc + item.total_biaya_bahan,
            0
          ),
          2
        )
      : null;

  const biayaBahanPerPouch =
    totalBiayaBahan !== null ? roundTo(totalBiayaBahan / targetQty, 2) : null;

  const biayaTenagaKerja = roundTo(
    Math.max(0, Number(fixedCosts.tenaga_kerja ?? 0)),
    2
  );
  const biayaTransportasi = roundTo(
    Math.max(0, Number(fixedCosts.transportasi ?? 0)),
    2
  );
  const totalBiayaTetap = roundTo(biayaTenagaKerja + biayaTransportasi, 2);

  const totalBiayaProduksi =
    totalBiayaBahan !== null
      ? roundTo(totalBiayaBahan + totalBiayaTetap, 2)
      : null;
  const hppPerPouch =
    totalBiayaProduksi !== null
      ? roundTo(totalBiayaProduksi / targetQty, 2)
      : null;

  return {
    hasil_produksi_resep: baseYield,
    jumlah_produksi_dihitung: targetQty,
    rasio_skala: scaleRatioRounded,
    items,
    ringkasan: {
      total_jenis_bahan: items.length,
      jumlah_bahan_kurang: bahanKurang.length,
      jumlah_konversi_tidak_valid: konversiTidakValid.length,
      jumlah_bahan_tanpa_harga: bahanTanpaHarga.length,
      semua_stok_cukup:
        bahanKurang.length === 0 && konversiTidakValid.length === 0,
      estimasi_biaya_lengkap: estimasiBiayaLengkap,
      status_estimasi_biaya: statusEstimasiBiaya,
      total_biaya_bahan: totalBiayaBahan,
      biaya_bahan_per_pouch: biayaBahanPerPouch,
      biaya_tetap: {
        tenaga_kerja: biayaTenagaKerja,
        transportasi: biayaTransportasi,
        total_biaya_tetap: totalBiayaTetap,
      },
      total_biaya_produksi: totalBiayaProduksi,
      hpp_per_pouch: hppPerPouch,
    },
  };
}
