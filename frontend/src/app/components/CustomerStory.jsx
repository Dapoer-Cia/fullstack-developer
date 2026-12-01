import Image from "next/image";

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
        <div className="dc-story__content">
          <h2 id="customer-story-heading" className="dc-story__title">
            Real Stories from
            <br />
            Real Customers
          </h2>

          <p className="dc-story__text">
            Get inspired by these stories.Get inspired by these stories. Get
            inspired by these stories.Get inspired by these stories. Get
            inspired by these stories.Get inspired by these stories.Get inspired
            by these stories.Get inspired by these stories.Get inspired by these
            stories. Get inspired by these stories.Get inspired by these
            stories.Get inspired by these stories.Get inspired by these
            stories.Get inspired by these stories.
          </p>
        </div>

        <div className="dc-story__media">
          <Image
            src="/images/Background.png"
            alt="Ibu Eka Rahayu — Pendiri & Juru Masak Utama Dapoer Cia"
            width={469}
            height={460}
            className="dc-story__img"
          />
        </div>
      </div>
    </section>
  );
}
