"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Reveal from "./Reveal";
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

  useEffect(() => {
    if (quantity === MIN_QUANTITY && pulseKey === 0) return undefined;
    const timer = window.setTimeout(() => setPulseKey(0), 300);
    return () => window.clearTimeout(timer);
  }, [quantity, pulseKey]);

  const totalPrice = quantity * PRICE_PER_POUCH;

  const handleDecrement = () => {
    setQuantity((prev) => Math.max(MIN_QUANTITY, prev - 1));
    setPulseKey((k) => k + 1);
  };

  const handleIncrement = () => {
    setQuantity((prev) => prev + 1);
    setPulseKey((k) => k + 1);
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

  const whatsappHref = getWhatsappHref(orderMessage);

  return (
    <section
      id="order"
      className="dc-order"
      aria-labelledby="order-section-heading"
      style={{ overflow: "hidden" }}
    >
      <div className="dc-order__ring-left" aria-hidden="true" />

      <div className="dc-order__inner">
        <Reveal className="dc-order__visual" variant="left">
          <Image
            src="/images/Dapoer Cia Onde Ketawa Unyil Packaging 1.png"
            alt="Kemasan Onde Ketawa Unyil Dapoer Cia Netto 100g"
            width={536}
            height={697}
            sizes="(max-width: 960px) 340px, 340px"
            className="dc-order__pack-img"
            style={{
              position: "relative",
              width: "340px",
              maxWidth: "100%",
              height: "auto",
            }}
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
        </Reveal>
      </div>
    </section>
  );
}
