"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Reveal from "./Reveal";

const GALLERY_SLOTS = [
  {
    id: "slot-featured",
    className: "dc-gallery__item--featured",
    photos: [
      {
        src: "/images/bu-eka-berjualan.jpg",
        alt: "Bu Eka di gerai Dapoer Cia",
        title: "Bu Eka menyapa pelanggan",
        position: "62% center",
      },
      {
        src: "/images/gallery/bu-eka-perempuan-berdaya.jpg",
        alt: "Bu Eka hadir di bazar Perempuan Berdaya",
        title: "Hadir di bazar Perempuan Berdaya",
        position: "58% 28%",
      },
      {
        src: "/images/gallery/bu-eka-inkubasi-umkm.jpg",
        alt: "Bu Eka mengikuti program inkubasi bisnis UMKM",
        title: "Program inkubasi bisnis UMKM",
        position: "60% 25%",
      },
      {
        src: "/images/gallery/bu-eka-bazar-tenda.jpg",
        alt: "Bu Eka melayani pembeli di bazar UMKM",
        title: "Menyapa langsung di bazar",
        position: "50% 30%",
      },
    ],
  },
  {
    id: "slot-detail",
    className: "",
    photos: [
      {
        src: "/images/onde-ketawa-detail.jpg",
        alt: "Onde Ketawa Unyil bertabur wijen",
        title: "Kriuk wijen di setiap gigitan",
        position: "center 34%",
      },
      {
        src: "/images/gallery/onde-ketawa-wijen-closeup.jpg",
        alt: "Close-up onde ketawa unyil bertabur wijen melimpah",
        title: "Wijen melimpah, renyah merata",
        position: "center 45%",
      },
      {
        src: "/images/gallery/onde-ketawa-pouch-merah.jpg",
        alt: "Kemasan pouch merah Onde Ketawa Unyil Dapoer Cia",
        title: "Varian pouch siap dinikmati",
        position: "center 55%",
      },
    ],
  },
  {
    id: "slot-packaging",
    className: "",
    photos: [
      {
        src: "/images/onde-ketawa-kemasan.jpg",
        alt: "Kemasan Onde Ketawa Dapoer Cia siap dibawa pulang",
        title: "Dibuat untuk berbagi",
        position: "center 48%",
      },
      {
        src: "/images/onde-ketawa-rak-bambu.jpg",
        alt: "Display kemasan Onde Ketawa Unyil Dapoer Cia di rak bambu",
        title: "Kemasan praktis siap kirim",
        position: "center 45%",
      },
      {
        src: "/images/gallery/onde-ketawa-lima-pouch.jpg",
        alt: "Deretan lima pouch Onde Ketawa Unyil Dapoer Cia",
        title: "Siap dipesan untuk acara",
        position: "center 48%",
      },
      {
        src: "/images/gallery/onde-ketawa-pouch-hitam.jpg",
        alt: "Kemasan pouch hitam 150g Onde Ketawa Unyil",
        title: "Kemasan higienis 150g",
        position: "center 50%",
      },
    ],
  },
  {
    id: "slot-community",
    className: "dc-gallery__item--wide",
    photos: [
      {
        src: "/images/bu-eka-bersama-pelanggan.jpg",
        alt: "Bu Eka bersama pelanggan di acara Dapoer Cia",
        title: "Tumbuh bersama pelanggan",
        position: "center 48%",
      },
      {
        src: "/images/bu-eka-bazar-jakarta.jpg",
        alt: "Bu Eka di bazar UMKM Jakarta Entrepreneur Booth A8",
        title: "Hadir di bazar UMKM Jakarta",
        position: "center 28%",
      },
      {
        src: "/images/gallery/bu-eka-bersama-mitra.jpg",
        alt: "Bu Eka berbagi rasa bersama pelanggan dan mitra",
        title: "Berbagi rasa bersama pelanggan",
        position: "center 24%",
      },
      {
        src: "/images/gallery/bu-eka-blueprint-jakarta.jpg",
        alt: "Bu Eka di acara Jakarta Entrepreneur",
        title: "Bagian dari Jakarta Entrepreneur",
        position: "center 35%",
      },
    ],
  },
];

const ALL_LIGHTBOX_PHOTOS = GALLERY_SLOTS.flatMap((slot) => slot.photos);

export default function Gallery() {
  const [slotIndices, setSlotIndices] = useState(() =>
    GALLERY_SLOTS.map(() => 0)
  );
  const [activeIndex, setActiveIndex] = useState(null);

  useEffect(() => {
    if (activeIndex !== null) return undefined;

    let step = 0;
    const advanceNextSlot = () => {
      const slotToAdvance = step % GALLERY_SLOTS.length;
      step += 1;
      setSlotIndices((prev) =>
        prev.map((current, idx) =>
          idx === slotToAdvance
            ? (current + 1) % GALLERY_SLOTS[idx].photos.length
            : current
        )
      );
    };

    const initialTimer = window.setTimeout(advanceNextSlot, 1200);
    const intervalTimer = window.setInterval(advanceNextSlot, 1100);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalTimer);
    };
  }, [activeIndex]);

  useEffect(() => {
    if (activeIndex === null) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setActiveIndex(null);
      } else if (event.key === "ArrowRight") {
        setActiveIndex((prev) =>
          prev === null ? 0 : (prev + 1) % ALL_LIGHTBOX_PHOTOS.length
        );
      } else if (event.key === "ArrowLeft") {
        setActiveIndex((prev) =>
          prev === null
            ? 0
            : (prev - 1 + ALL_LIGHTBOX_PHOTOS.length) %
              ALL_LIGHTBOX_PHOTOS.length
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex]);

  const openLightboxForSlot = (slotIdx) => {
    const activeSrc = GALLERY_SLOTS[slotIdx].photos[slotIndices[slotIdx]].src;
    const foundIndex = ALL_LIGHTBOX_PHOTOS.findIndex(
      (item) => item.src === activeSrc
    );
    setActiveIndex(foundIndex >= 0 ? foundIndex : 0);
  };

  const activePhoto =
    activeIndex !== null ? ALL_LIGHTBOX_PHOTOS[activeIndex] : null;

  return (
    <section className="dc-gallery" aria-labelledby="gallery-heading">
      <div className="dc-gallery__inner">
        <Reveal className="dc-gallery__header" variant="up">
          <span className="dc-gallery__eyebrow">Dari dapur Bu Eka</span>
          <h2 id="gallery-heading">Cerita kecil, camilan kesukaan</h2>
          <p>Mengenal Bu Eka dan Onde Ketawa Unyil dari dekat.</p>
        </Reveal>

        <div className="dc-gallery__grid">
          {GALLERY_SLOTS.map((slot, slotIdx) => {
            const currentPhotoIdx = slotIndices[slotIdx];
            const currentPhoto = slot.photos[currentPhotoIdx];

            return (
              <Reveal
                as="figure"
                key={slot.id}
                className={`dc-gallery__item${slot.className ? ` ${slot.className}` : ""}`}
                variant="up"
                delay={slotIdx * 70}
                role="button"
                tabIndex={0}
                aria-label={`Lihat foto: ${currentPhoto.title}`}
                onClick={() => openLightboxForSlot(slotIdx)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openLightboxForSlot(slotIdx);
                  }
                }}
              >
                {slot.photos.map((photo, photoIdx) => {
                  const isActive = photoIdx === currentPhotoIdx;
                  return (
                    <div
                      key={photo.src}
                      className={`dc-gallery__slide${isActive ? " is-active" : ""}`}
                      aria-hidden={!isActive}
                      style={{
                        position: "absolute",
                        inset: 0,
                        opacity: isActive ? 1 : 0,
                        zIndex: isActive ? 1 : 0,
                        transition: "opacity 0.8s ease-in-out",
                        pointerEvents: "none",
                      }}
                    >
                      <Image
                        src={photo.src}
                        alt={photo.alt}
                        fill
                        loading="eager"
                        sizes="(max-width: 700px) 100vw, (max-width: 1000px) 50vw, 380px"
                        style={{ objectPosition: photo.position }}
                      />
                    </div>
                  );
                })}
                <figcaption>{currentPhoto.title}</figcaption>
              </Reveal>
            );
          })}
        </div>
      </div>

      {activePhoto && (
        <div
          className="dc-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="dc-lightbox__dialog"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="dc-lightbox__close"
              onClick={() => setActiveIndex(null)}
              aria-label="Tutup galeri foto"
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

            <div className="dc-lightbox__media">
              <Image
                src={activePhoto.src}
                alt={activePhoto.alt}
                fill
                sizes="(max-width: 900px) 100vw, 820px"
              />
            </div>

            <div className="dc-lightbox__footer">
              <div>
                <p className="dc-lightbox__caption">{activePhoto.title}</p>
                <div className="dc-lightbox__counter">
                  Foto {activeIndex + 1} dari {ALL_LIGHTBOX_PHOTOS.length}
                </div>
              </div>

              <div className="dc-lightbox__controls">
                <button
                  type="button"
                  className="dc-lightbox__btn"
                  aria-label="Foto sebelumnya"
                  onClick={() =>
                    setActiveIndex(
                      (activeIndex - 1 + ALL_LIGHTBOX_PHOTOS.length) %
                        ALL_LIGHTBOX_PHOTOS.length
                    )
                  }
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="dc-lightbox__btn"
                  aria-label="Foto berikutnya"
                  onClick={() =>
                    setActiveIndex(
                      (activeIndex + 1) % ALL_LIGHTBOX_PHOTOS.length
                    )
                  }
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
