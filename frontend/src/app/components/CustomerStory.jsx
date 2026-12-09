import Image from "next/image";
import Reveal from "./Reveal";

export default function CustomerStory() {
  return (
    <section
      id="story"
      className="dc-story"
      aria-labelledby="customer-story-heading"
    >
      <div className="dc-story__watermark-clip" aria-hidden="true">
        <Image
          src="/images/Dapoer Cia Onde Ketawa Unyil Packaging 1.png"
          alt=""
          width={536}
          height={697}
          className="dc-story__watermark"
        />
      </div>

      <div className="dc-story__panel">
        <Reveal className="dc-story__content" variant="left">
          <h2 id="customer-story-heading" className="dc-story__title">
            Cerita di Balik
            <br />
            Onde Ketawa Unyil
          </h2>

          <p className="dc-story__text">
            Dapoer Cia lahir dari resep keluarga Bu Eka Rahayu: onde ketawa
            unyil yang renyah di luar, lembut di dalam, dengan isian kacang yang
            tidak terlalu manis. Setiap pouch dibuat dalam batch kecil dan
            digoreng segar saat dipesan, tanpa pengawet. Dari dapur rumahan,
            kini menemani momen kumpul keluarga di seluruh Indonesia.
          </p>
        </Reveal>

        <Reveal className="dc-story__media" variant="right" delay={120}>
          <figure className="dc-story__photo-card">
            <Image
              src="/images/bu-eka-pameran.jpg"
              alt="Bu Eka di pameran bersama produk Onde Ketawa Dapoer Cia"
              width={1204}
              height={1600}
              sizes="(max-width: 960px) 100vw, 501px"
              className="dc-story__img"
              style={{ objectPosition: "64% center" }}
            />
            <figcaption className="dc-story__caption">
              <strong>Ibu Eka Rahayu</strong>
              <span>Pendiri &amp; Juru Masak Utama Dapoer Cia</span>
            </figcaption>
          </figure>
        </Reveal>
      </div>
    </section>
  );
}
