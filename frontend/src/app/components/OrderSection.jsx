"use client";

import { useState } from "react";
import Image from "next/image";

const PRODUCT_NAME = "Onde Ketawa Unyil Dapoer Cia";
const PRICE_PER_POUCH = 15000;
const MIN_QUANTITY = 2;

/*
 * Configurable WhatsApp destination (set NEXT_PUBLIC_WHATSAPP_NUMBER in .env.local
 * using international digits, e.g. "6282312677711", once verified).
 * Defaults to empty string so WhatsApp opens with the pre-filled message without
 * hardcoding an unverified phone destination.
 */
const WHATSAPP_CONTACT_NUMBER =
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "") || "";

function formatRupiah(amount) {
  return "Rp" + String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export default function OrderSection() {
  const [quantity, setQuantity] = useState(MIN_QUANTITY);

  const totalPrice = quantity * PRICE_PER_POUCH;

  const handleDecrement = () => {
    setQuantity((prev) => Math.max(MIN_QUANTITY, prev - 1));
  };

  const handleIncrement = () => {
    setQuantity((prev) => prev + 1);
  };

  const orderMessage = [
    `Halo Bu Eka (Dapoer Cia), saya ingin memesan:`,
    `- Produk: ${PRODUCT_NAME}`,
    `- Jumlah: ${quantity} Pouch`,
    `- Perkiraan Total: ${formatRupiah(totalPrice)}`,
    ``,
    `Nama Penerima: `,
    `Alamat Lengkap: `,
  ].join("\n");

  const whatsappHref = WHATSAPP_CONTACT_NUMBER
    ? `https://wa.me/${WHATSAPP_CONTACT_NUMBER}?text=${encodeURIComponent(
        orderMessage
      )}`
    : `https://wa.me/?text=${encodeURIComponent(orderMessage)}`;

  return (
    <section
      id="order"
      className="dc-order"
      aria-labelledby="order-section-heading"
    >
      <div className="dc-order__ring-left" aria-hidden="true" />

      <div className="dc-order__inner">
        <div className="dc-order__visual">
          <Image
            src="/images/Dapoer Cia Onde Ketawa Unyil Packaging 1.png"
            alt="Kemasan Onde Ketawa Unyil Dapoer Cia Netto 100g"
            width={536}
            height={697}
            className="dc-order__pack-img"
          />
        </div>

        <div className="dc-order__card">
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
                <span className="dc-stepper__count">{quantity}</span>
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
              <span className="dc-order__price-total">
                {formatRupiah(totalPrice)}
              </span>
            </div>
          </div>

          <div className="dc-order__cta-row">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="dc-order__wa-btn"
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
            </a>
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
        </div>
      </div>
    </section>
  );
}
