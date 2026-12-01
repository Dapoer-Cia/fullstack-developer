"use client";

import { useState } from "react";
import Image from "next/image";

const SLIDE_COUNT = 4;

export default function Hero() {
  const [activeSlide, setActiveSlide] = useState(1);

  return (
    <section className="dc-hero" aria-labelledby="hero-heading">
      <div className="dc-hero__bg-left" aria-hidden="true" />
      <div className="dc-hero__bg-right" aria-hidden="true" />

      <div className="dc-hero__inner">
        <div className="dc-hero__content">
          <h1 id="hero-heading" className="dc-hero__title">
            Dapoer Cia
          </h1>

          <p className="dc-hero__desc">
            Lorem ipsum dolor sit amet, consectetur adipiscing elit. Urna id ut
            velit convallis nec sit felis. Non non sagittis aenean enim tellus
            erat semper. Enim a eros urna aliquam, tempor, tortor.
          </p>

          <a href="#order" className="dc-hero__cta">
            ORDER NOW
          </a>

          <div
            className="dc-hero__dots"
            role="tablist"
            aria-label="Indikator slide hero"
          >
            {Array.from({ length: SLIDE_COUNT }).map((_, index) => (
              <button
                key={index}
                type="button"
                role="tab"
                aria-selected={activeSlide === index}
                aria-label={`Slide ${index + 1}`}
                className={`dc-hero__dot${
                  activeSlide === index ? " dc-hero__dot--active" : ""
                }`}
                onClick={() => setActiveSlide(index)}
              />
            ))}
          </div>
        </div>

        <div className="dc-hero__visual">
          <div className="dc-hero__composition">
            <Image
              src="/images/Group 6.png"
              alt="Kemasan dan semangkuk Onde Ketawa Unyil Dapoer Cia"
              width={462}
              height={564}
              priority
              className="dc-hero__main-img"
            />
            <Image
              src="/images/Dapoer Cia Onde Ketawa Unyil Packaging 1.png"
              alt=""
              width={536}
              height={697}
              aria-hidden="true"
              className="dc-hero__secondary-img"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
