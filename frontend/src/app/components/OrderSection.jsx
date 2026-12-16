"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Reveal from "./Reveal";
import { formatApiError, penjualanApi } from "@/lib/api";
import { getWhatsappHref } from "@/lib/whatsapp";

const PRODUCT_NAME = "Onde Ketawa Unyil Dapoer Cia";
const PRICE_PER_POUCH = 15000;
const MIN_QUANTITY = 2;

function formatRupiah(amount) {
  return "Rp" + String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export default function OrderSection() {
  const [quantity, setQuantity] = useState(MIN_QUANTITY);
  const [pulseKey, setPulseKey] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    nama: "",
    lokasi: "",
    jumlah: String(MIN_QUANTITY),
  });
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (quantity === MIN_QUANTITY && pulseKey === 0) return undefined;
    const timer = window.setTimeout(() => setPulseKey(0), 300);
    return () => window.clearTimeout(timer);
  }, [quantity, pulseKey]);

  useEffect(() => {
    if (!formOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !submitting) setFormOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [formOpen, submitting]);

  const totalPrice = quantity * PRICE_PER_POUCH;

  const handleDecrement = () => {
    setQuantity((prev) => Math.max(MIN_QUANTITY, prev - 1));
    setPulseKey((k) => k + 1);
  };

  const handleIncrement = () => {
    setQuantity((prev) => prev + 1);
    setPulseKey((k) => k + 1);
  };

  const openForm = () => {
    setForm((prev) => ({ ...prev, jumlah: String(quantity) }));
    setFormError("");
    setFormOpen(true);
  };

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (formError) setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    const nama = form.nama.trim();
    const lokasi = form.lokasi.trim();
    const jumlah = Math.floor(Number(form.jumlah));

    if (!nama) {
      setFormError("Nama pembeli wajib diisi.");
      return;
    }
    if (!lokasi) {
      setFormError("Lokasi pembeli wajib diisi.");
      return;
    }
    if (!Number.isFinite(jumlah) || jumlah < MIN_QUANTITY) {
      setFormError(`Jumlah beli minimal ${MIN_QUANTITY} pouch.`);
      return;
    }

    setFormError("");
    setSubmitting(true);

    // Buka tab kosong secara sinkron dalam event klik agar tidak diblokir popup blocker browser
    const whatsappWindow = window.open("", "_blank");
    if (whatsappWindow) {
      whatsappWindow.opener = null;
    }

    try {
      await penjualanApi.createPublic({
        nama_pembeli: nama,
        lokasi_pembeli: lokasi,
        jumlah_beli: jumlah,
      });

      const message = [
        `Halo Bu Eka (Dapoer Cia), saya ingin memesan:`,
        `- Produk: ${PRODUCT_NAME}`,
        `- Jumlah: ${jumlah} Pouch`,
        `- Perkiraan Total: ${formatRupiah(jumlah * PRICE_PER_POUCH)}`,
        ``,
        `Nama Pembeli: ${nama}`,
        `Lokasi Pembeli: ${lokasi}`,
      ].join("\n");

      const whatsappHref = getWhatsappHref(message);
      if (whatsappWindow && !whatsappWindow.closed) {
        whatsappWindow.location.href = whatsappHref;
      } else {
        window.open(whatsappHref, "_blank", "noopener,noreferrer");
      }

      setQuantity(Math.max(MIN_QUANTITY, jumlah));
      setFormOpen(false);
    } catch (err) {
      if (whatsappWindow && !whatsappWindow.closed) {
        whatsappWindow.close();
      }
      setFormError(
        formatApiError(err, "Gagal mencatat pesanan. Silakan coba lagi.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const formTotal = Math.max(0, Math.floor(Number(form.jumlah)) || 0) * PRICE_PER_POUCH;

  return (
    <section
      id="order"
      className="dc-order"
      aria-labelledby="order-section-heading"
    >
      <div className="dc-order__ring-left" aria-hidden="true" />

      <div className="dc-order__inner">
        <Reveal className="dc-order__visual" variant="left">
          <Image
            src="/images/Dapoer Cia Onde Ketawa Unyil Packaging 1.png"
            alt="Kemasan Onde Ketawa Unyil Dapoer Cia Netto 100g"
            width={536}
            height={697}
            sizes="340px"
            className="dc-order__pack-img"
          />
        </Reveal>

        <Reveal className="dc-order__card" variant="right" delay={100}>
          <div className="dc-order__header">
            <h2 id="order-section-heading" className="dc-order__label">
              Pilih Jumlah Pouch:
            </h2>
            <p className="dc-order__min-tag">Minimal pemesanan: 2 pouch</p>
          </div>

          <div className="dc-order__controls-row">
            <div
              className="dc-stepper"
              role="group"
              aria-label="Pengatur jumlah pouch"
            >
              <button
                type="button"
                className="dc-stepper__btn"
                onClick={handleDecrement}
                disabled={quantity <= MIN_QUANTITY}
                aria-label="Kurangi jumlah pouch"
              >
                &minus;
              </button>

              <div className="dc-stepper__value-box" aria-live="polite">
                <span
                  key={`count-${pulseKey}`}
                  className={`dc-stepper__count${pulseKey ? " is-updated" : ""}`}
                >
                  {quantity}
                </span>
                <span className="dc-stepper__unit">Pouch</span>
              </div>

              <button
                type="button"
                className="dc-stepper__btn"
                onClick={handleIncrement}
                aria-label="Tambah jumlah pouch"
              >
                +
              </button>
            </div>

            <div className="dc-order__price-box" aria-live="polite">
              <span className="dc-order__price-caption">Perkiraan Total:</span>
              <span
                key={`price-${pulseKey}`}
                className={`dc-order__price-total${pulseKey ? " is-updated" : ""}`}
              >
                {formatRupiah(totalPrice)}
              </span>
            </div>
          </div>

          <div className="dc-order__cta-row">
            <button
              type="button"
              className="dc-order__wa-btn"
              onClick={openForm}
              aria-haspopup="dialog"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 7h12l1 13H5L6 7Z" />
                <path d="M9 7V5a3 3 0 0 1 6 0v2" />
              </svg>
              <span>Pesan via WhatsApp</span>
            </button>
          </div>

          <div className="dc-order__footnote">
            <svg
              className="dc-order__footnote-icon"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <p className="dc-order__footnote-text">
              Minimal pemesanan 2 pouch agar kemasan paket aman dan puas
              dinikmati bersama keluarga di rumah.
            </p>
          </div>
        </Reveal>
      </div>

      {formOpen && (
        <div
          className="dc-orderform"
          role="dialog"
          aria-modal="true"
          aria-labelledby="orderform-title"
          onClick={() => {
            if (!submitting) setFormOpen(false);
          }}
        >
          <form
            className="dc-orderform__dialog"
            onSubmit={handleSubmit}
            onClick={(event) => event.stopPropagation()}
            noValidate
          >
            <button
              type="button"
              className="dc-orderform__close"
              onClick={() => {
                if (!submitting) setFormOpen(false);
              }}
              disabled={submitting}
              aria-label="Tutup formulir pemesanan"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>

            <h3 id="orderform-title" className="dc-orderform__title">
              Isi data pemesanan
            </h3>
            <p className="dc-orderform__subtitle">
              Lengkapi data berikut, lalu kamu akan diarahkan ke WhatsApp Bu
              Eka.
            </p>

            <label className="dc-orderform__field">
              <span>Nama pembeli</span>
              <input
                type="text"
                name="nama"
                autoComplete="name"
                placeholder="Contoh: Sinta Pramesti"
                value={form.nama}
                onChange={(event) => updateField("nama", event.target.value)}
                autoFocus
              />
            </label>

            <label className="dc-orderform__field">
              <span>Lokasi pembeli</span>
              <input
                type="text"
                name="lokasi"
                autoComplete="street-address"
                placeholder="Contoh: Cipinang Melayu, Jakarta Timur"
                value={form.lokasi}
                onChange={(event) => updateField("lokasi", event.target.value)}
              />
            </label>

            <label className="dc-orderform__field">
              <span>Jumlah beli (pouch)</span>
              <input
                type="number"
                name="jumlah"
                inputMode="numeric"
                min={MIN_QUANTITY}
                step="1"
                value={form.jumlah}
                onChange={(event) => updateField("jumlah", event.target.value)}
              />
              <small>
                Minimal {MIN_QUANTITY} pouch · Perkiraan total{" "}
                <strong>{formatRupiah(formTotal)}</strong>
              </small>
            </label>

            {formError && (
              <p className="dc-orderform__error" role="alert">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="dc-orderform__submit"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting ? "Menyimpan pesanan..." : "Lanjut ke WhatsApp"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
