import Reveal from "./Reveal";
import { getWhatsappHref } from "@/lib/whatsapp";

const HELP_MESSAGE =
  "Halo Bu Eka (Dapoer Cia), saya membutuhkan bantuan untuk pemesanan Onde Ketawa Unyil.";

const HELP_WHATSAPP_HREF = getWhatsappHref(HELP_MESSAGE);

const STEPS = [
  {
    number: "1",
    title: "Tentukan Jumlah Pouch",
    description:
      "Pilih berapa bungkus onde unyil yang ingin dipesan (minimal 2 pouch). Mau dinikmati sendiri atau kirim ke kerabat keluarga.",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 7h12l1 13H5L6 7Z" />
        <path d="M9 7V5a3 3 0 0 1 6 0v2" />
        <path d="m9.5 13 1.8 1.8 3.4-3.4" />
      </svg>
    ),
  },
  {
    number: "2",
    title: "Kirim via WhatsApp",
    description:
      "Tekan tombol pesan WhatsApp. Teks pesanan otomatis tertulis rapi, Ibu/Bapak cukup mengisi nama dan alamat penerima.",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect x="6" y="2.5" width="12" height="19" rx="2.4" fill="currentColor" />
        <circle cx="12" cy="11" r="2.2" fill="#FFFFFF" />
        <line
          x1="10"
          y1="18.2"
          x2="14"
          y2="18.2"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    number: "3",
    title: "Konfirmasi dari Bu Eka",
    description:
      "Bu Eka akan membalas rincian total biaya, nomor rekening resmi Dapoer Cia, serta mengonfirmasi jadwal pengiriman paket.",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9.5" />
        <path d="m8.8 12.2 2.2 2.2 4.4-4.4" />
      </svg>
    ),
  },
];

export default function OrderingGuide() {
  return (
    <section
      id="ordering-guide"
      className="dc-guide"
      aria-labelledby="ordering-guide-heading"
    >
      <div className="dc-guide__ring-right" aria-hidden="true" />

      <div className="dc-guide__panel">
        <Reveal className="dc-guide__header" variant="up">
          <span className="dc-guide__eyebrow">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            PETUNJUK PEMESANAN
          </span>

          <h2 id="ordering-guide-heading" className="dc-guide__title">
            3 Langkah Mudah Pesan Tanpa Ribet
          </h2>

          <p className="dc-guide__subtitle">
            Ibu dan Bapak tidak perlu install aplikasi tambahan. Cukup gunakan
            WhatsApp yang sudah biasa dipakai setiap hari.
          </p>
        </Reveal>

        <div className="dc-guide__grid">
          {STEPS.map((step, index) => (
            <Reveal
              as="article"
              key={step.number}
              className="dc-step-card"
              variant="up"
              delay={index * 90}
            >
              <div className="dc-step-card__top">
                <span className="dc-step-card__num">{step.number}</span>
                <span className="dc-step-card__icon">{step.icon}</span>
              </div>

              <h3 className="dc-step-card__title">{step.title}</h3>
              <p className="dc-step-card__desc">{step.description}</p>
            </Reveal>
          ))}
        </div>

        <Reveal className="dc-guide__assist" variant="up" delay={120}>
          <div className="dc-guide__assist-left">
            <svg
              className="dc-guide__assist-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
              <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3ZM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3Z" />
            </svg>
            <p className="dc-guide__assist-text">
              <strong>Keluarga lansia bingung mengetik?</strong> Langsung
              telepon atau kirim pesan suara (*voice note*) ke WhatsApp Bu Eka.
            </p>
          </div>

          <a
            href={HELP_WHATSAPP_HREF}
            target="_blank"
            rel="noopener noreferrer"
            className="dc-guide__assist-link"
          >
            <span>Hubungi Bantuan Bu Eka</span>
            <span aria-hidden="true">&rsaquo;</span>
          </a>
        </Reveal>
      </div>
    </section>
  );
}
