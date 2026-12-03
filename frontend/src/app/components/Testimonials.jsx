import Image from "next/image";

const TESTIMONIAL_ITEMS = [
  {
    id: "testimonial-1",
    quote:
      "Onde-nya masih anget waktu nyampe, garingnya pas dan manisnya nggak berlebihan. Anak-anak di rumah langsung habis satu pouch!",
    author: "Sinta Pramesti",
    handle: "@sintapramesti",
  },
  {
    id: "testimonial-2",
    quote:
      "Pesan 5 pouch buat arisan, semua pada nanya beli di mana. Packing rapi dan rasanya konsisten dari pertama kali coba.",
    author: "Rina Wijaya",
    handle: "@rinawijaya",
  },
  {
    id: "testimonial-3",
    quote:
      "Buat oleh-oleh ke luar kota, onde unyil ini juara. Teksturnya tetap renyah walau sudah beberapa jam di perjalanan.",
    author: "Bagas Saputra",
    handle: "@bagassptr",
  },
  {
    id: "testimonial-4",
    quote:
      "Suka banget karena nggak terlalu manis dan nggak berminyak. Pesan via WhatsApp juga gampang, dibalas cepat sama Bu Eka.",
    author: "Dewi Lestari",
    handle: "@dewilestari",
  },
  {
    id: "testimonial-5",
    quote:
      "Sudah langganan tiap bulan. Harga ramah, rasa premium. Bikin nagih, cocok banget buat teman ngeteh sore.",
    author: "Andi Pratama",
    handle: "@andipratama",
  },
];

function TestimonialCard({ item, duplicate = false }) {
  return (
    <article
      className="dc-testi-card"
      aria-hidden={duplicate || undefined}
    >
      <svg
        className="dc-testi-card__quote-icon"
        viewBox="0 0 24 20"
        fill="currentColor"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path d="M9.6 0C4.2 2.4 0.8 7.1 0.8 13c0 3.9 2.5 6.6 5.7 6.6 3 0 5.2-2.2 5.2-5.1 0-2.8-2-4.8-4.6-4.8-.5 0-1 .1-1.4.2.7-2.9 2.8-5.5 5.8-7.1L9.6 0Zm12.4 0c-5.4 2.4-8.8 7.1-8.8 13 0 3.9 2.5 6.6 5.7 6.6 3 0 5.2-2.2 5.2-5.1 0-2.8-2-4.8-4.6-4.8-.5 0-1 .1-1.4.2.7-2.9 2.8-5.5 5.8-7.1L22 0Z" />
      </svg>

      <div className="dc-testi-card__body">
        <p className="dc-testi-card__text">{item.quote}</p>
        <p className="dc-testi-card__author">{item.author}</p>
        <p className="dc-testi-card__handle">{item.handle}</p>
      </div>
    </article>
  );
}

export default function Testimonials() {
  return (
    <section
      id="testimonials"
      className="dc-testimonials"
      aria-labelledby="testimonials-heading"
    >
      <Image
        src="/images/Dapoer Cia Onde Ketawa Unyil Packaging 1.png"
        alt=""
        width={536}
        height={697}
        aria-hidden="true"
        className="dc-testimonials__watermark"
      />

      <h2 id="testimonials-heading" className="dc-testimonials__title">
        Apa Kata Pelanggan Dapoer Cia
      </h2>

      <div className="dc-testimonials__viewport">
        <div className="dc-testimonials__track">
          {TESTIMONIAL_ITEMS.map((item) => (
            <TestimonialCard key={item.id} item={item} />
          ))}
          {TESTIMONIAL_ITEMS.map((item) => (
            <TestimonialCard key={`dup-${item.id}`} item={item} duplicate />
          ))}
        </div>
      </div>
    </section>
  );
}
