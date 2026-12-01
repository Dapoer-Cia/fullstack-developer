"use client";

import { useState } from "react";
import Image from "next/image";

/*
 * Uses the exact reference card copy from the supplied design reference.
 * Structured as a configurable array so real customer reviews can replace
 * placeholder copy without changing layout or carousel behavior.
 */
const TESTIMONIAL_ITEMS = [
  {
    id: "testimonial-1",
    quote:
      "Convallis sapien vitae amet, gravida in neque. Lorem facilisis iaculis varius tristique porttitor ante non.",
    author: "Jane Cooper",
    handle: "@janecooper",
  },
  {
    id: "testimonial-2",
    quote:
      "Convallis sapien vitae amet, gravida in neque. Lorem facilisis iaculis varius tristique porttitor ante non.",
    author: "Jane Cooper",
    handle: "@janecooper",
  },
  {
    id: "testimonial-3",
    quote:
      "Convallis sapien vitae amet, gravida in neque. Lorem facilisis iaculis varius tristique porttitor ante non.",
    author: "Jane Cooper",
    handle: "@janecooper",
  },
  {
    id: "testimonial-4",
    quote:
      "Convallis sapien vitae amet, gravida in neque. Lorem facilisis iaculis varius tristique porttitor ante non.",
    author: "Jane Cooper",
    handle: "@janecooper",
  },
  {
    id: "testimonial-5",
    quote:
      "Convallis sapien vitae amet, gravida in neque. Lorem facilisis iaculis varius tristique porttitor ante non.",
    author: "Jane Cooper",
    handle: "@janecooper",
  },
];

const INDICATOR_COUNT = 4;

export default function Testimonials() {
  const [activeIndex, setActiveIndex] = useState(1);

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
        Testimoni Pelanggan
      </h2>

      <div className="dc-testimonials__viewport">
        <div
          className="dc-testimonials__track"
          style={{ "--active-index": activeIndex }}
        >
          {TESTIMONIAL_ITEMS.map((item, idx) => (
            <article
              key={item.id}
              className="dc-testi-card"
              onClick={() =>
                setActiveIndex(Math.min(idx, INDICATOR_COUNT - 1))
              }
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
          ))}
        </div>
      </div>

      <div
        className="dc-testimonials__dots"
        role="tablist"
        aria-label="Navigasi testimoni pelanggan"
      >
        {Array.from({ length: INDICATOR_COUNT }).map((_, index) => (
          <button
            key={index}
            type="button"
            role="tab"
            aria-selected={activeIndex === index}
            aria-label={`Halaman testimoni ${index + 1}`}
            className={`dc-testimonials__dot${
              activeIndex === index ? " dc-testimonials__dot--active" : ""
            }`}
            onClick={() => setActiveIndex(index)}
          />
        ))}
      </div>
    </section>
  );
}
