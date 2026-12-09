import Image from "next/image";

export default function Hero() {
  return (
    <section className="dc-hero" aria-labelledby="hero-heading">
      <div className="dc-hero__bg-left" aria-hidden="true" />
      <div className="dc-hero__bg-right" aria-hidden="true" />

      <div className="dc-hero__inner">
        <div className="dc-hero__content">
          <h1 id="hero-heading" className="dc-hero__title dc-rise">
            Dapoer <span className="dc-hero__title-accent">Cia</span>
          </h1>

          <p className="dc-hero__desc dc-rise" style={{ "--delay": "110ms" }}>
            Onde ketawa unyil yang renyah di luar dan lembut di dalam. Digoreng
            segar tanpa pengawet, pas untuk camilan keluarga sampai oleh-oleh.
          </p>

          <a
            href="#order"
            className="dc-hero__cta dc-rise"
            style={{ "--delay": "220ms" }}
          >
            ORDER NOW
          </a>
        </div>

        <div className="dc-hero__visual dc-rise" style={{ "--delay": "160ms" }}>
          <div className="dc-hero__composition">
            <Image
              src="/images/Group 6.png"
              alt="Kemasan dan semangkuk Onde Ketawa Unyil Dapoer Cia"
              width={462}
              height={564}
              priority
              sizes="(max-width: 960px) 84vw, 462px"
              className="dc-hero__main-img"
            />
            <Image
              src="/images/Dapoer Cia Onde Ketawa Unyil Packaging 1.png"
              alt=""
              width={536}
              height={697}
              aria-hidden="true"
              sizes="(max-width: 960px) 40vw, 214px"
              className="dc-hero__secondary-img"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
