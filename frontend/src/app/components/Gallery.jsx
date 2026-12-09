import Image from "next/image";
import Reveal from "./Reveal";

const PHOTOS = [
  {
    src: "/images/bu-eka-berjualan.jpg",
    alt: "Bu Eka di gerai Dapoer Cia",
    title: "Bu Eka menyapa pelanggan",
    className: "dc-gallery__item--featured",
    position: "62% center",
  },
  {
    src: "/images/onde-ketawa-bowl.png",
    alt: "Onde Ketawa Unyil dalam kemasan dan mangkuk sajian",
    title: "Kriuk wijen di setiap gigitan",
    className: "dc-gallery__item--product",
    position: "center center",
  },
  {
    src: "/images/onde-ketawa-pouch.png",
    alt: "Kemasan Onde Ketawa Unyil Dapoer Cia",
    title: "Dibuat untuk berbagi",
    className: "dc-gallery__item--product",
    position: "center center",
  },
  {
    src: "/images/bu-eka-bertemu-pelanggan.jpg",
    alt: "Bu Eka bersama pelanggan sambil menunjukkan produk Dapoer Cia",
    title: "Berbagi cerita dan Onde Ketawa",
    className: "dc-gallery__item--wide",
    position: "center 48%",
  },
];

export default function Gallery() {
  return (
    <section className="dc-gallery" aria-labelledby="gallery-heading">
      <div className="dc-gallery__inner">
        <Reveal className="dc-gallery__header" variant="up">
          <span className="dc-gallery__eyebrow">Dari dapur Bu Eka</span>
          <h2 id="gallery-heading">Cerita kecil, camilan kesukaan</h2>
          <p>Mengenal Bu Eka dan Onde Ketawa Unyil dari dekat.</p>
        </Reveal>

        <div className="dc-gallery__grid">
          {PHOTOS.map((photo, index) => (
            <Reveal
              as="figure"
              key={photo.src}
              className={`dc-gallery__item${photo.className ? ` ${photo.className}` : ""}`}
              variant="up"
              delay={index * 70}
            >
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                sizes="(max-width: 700px) 100vw, (max-width: 1000px) 50vw, 380px"
                style={{ objectPosition: photo.position }}
              />
              <figcaption>{photo.title}</figcaption>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
