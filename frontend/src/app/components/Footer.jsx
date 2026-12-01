"use client";

import { useState } from "react";
import Image from "next/image";

/*
 * Configurable contact and social placeholders matching the design reference.
 * External URLs default to safe in-page anchors until verified business handles
 * and phone numbers are supplied via environment configuration.
 */
const CONTACT_CONFIG = {
  whatsappDisplay:
    process.env.NEXT_PUBLIC_WHATSAPP_DISPLAY || "0823 - 1267 - 7711",
  whatsappHref: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
    ? `https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER.replace(
        /\D/g,
        ""
      )}`
    : "#order",
  phoneDisplay: process.env.NEXT_PUBLIC_PHONE_DISPLAY || "(021) 889 - 0011",
  phoneHref: process.env.NEXT_PUBLIC_PHONE_NUMBER
    ? `tel:${process.env.NEXT_PUBLIC_PHONE_NUMBER}`
    : "#contact",
  facebookHref: process.env.NEXT_PUBLIC_FACEBOOK_URL || "#contact",
  twitterHref: process.env.NEXT_PUBLIC_TWITTER_URL || "#contact",
  instagramHref: process.env.NEXT_PUBLIC_INSTAGRAM_URL || "#contact",
};

const COMPANY_LINKS = [
  { label: "About us", href: "#story" },
  { label: "Blog", href: "#story" },
  { label: "Contact us", href: "#contact" },
  { label: "Pricing", href: "#order" },
  { label: "Testimonials", href: "#testimonials" },
];

const SUPPORT_LINKS = [
  { label: "Help center", href: "#ordering-guide" },
  { label: "Terms of service", href: "#contact" },
  { label: "Legal", href: "#contact" },
  { label: "Privacy policy", href: "#contact" },
  { label: "Status", href: "#order" },
];

const LEGAL_LINKS = [
  { label: "Terms & Conditions", href: "#contact" },
  { label: "Privacy Policy", href: "#contact" },
  { label: "Sitemap", href: "#" },
  { label: "Disclaimer", href: "#contact" },
];

export default function Footer() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleNewsletterSubmit = (event) => {
    event.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
    setEmail("");
  };

  return (
    <div id="contact">
      {/* White Contact Strip */}
      <div className="dc-contact-strip">
        <div className="dc-contact-strip__inner">
          <a href="#" className="dc-brand" aria-label="Dapoer Cia">
            <svg
              className="dc-brand__icon"
              viewBox="0 0 56 50"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M15.5 26.5C10.8 26.2 7.5 22.8 7.5 18.5C7.5 14.1 11.1 10.8 15.6 11C17.4 6.6 22.2 4 28 4C33.8 4 38.6 6.6 40.4 11C44.9 10.8 48.5 14.1 48.5 18.5C48.5 22.8 45.2 26.2 40.5 26.5L39.2 31.5M16.8 31.5L15.5 26.5"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <ellipse
                cx="28"
                cy="26.8"
                rx="4.8"
                ry="2.2"
                fill="currentColor"
              />
              <path
                d="M11.5 42.5C12.8 33.4 19.6 28 28 28C36.4 28 43.2 33.4 44.5 42.5H11.5Z"
                fill="currentColor"
              />
              <path
                d="M16.2 39.8C17.4 34.8 21.2 31.8 25.4 31.2"
                stroke="#FFFFFF"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <rect
                x="7.5"
                y="42.2"
                width="41"
                height="3.8"
                rx="1.9"
                fill="currentColor"
              />
            </svg>
            <span className="dc-brand__text">
              <span className="dc-brand__title">Dapoer</span>
              <span className="dc-brand__subtitle">Cia</span>
            </span>
          </a>

          <a href={CONTACT_CONFIG.whatsappHref} className="dc-contact-item">
            <svg
              width="34"
              height="34"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M18 3C9.72 3 3 9.52 3 17.56c0 2.75.79 5.33 2.16 7.53L3.2 32.5l7.75-1.98A15.27 15.27 0 0 0 18 32.12c8.28 0 15-6.52 15-14.56C33 9.52 26.28 3 18 3Z"
                fill="currentColor"
              />
              <path
                d="M24.6 21.3c-.36-.18-2.14-1.05-2.47-1.17-.33-.12-.57-.18-.81.18-.24.36-.93 1.17-1.14 1.41-.21.24-.42.27-.78.09-2.12-1.06-3.51-1.9-4.91-4.3-.37-.64.37-.59 1.06-1.97.12-.24.06-.45-.03-.63-.09-.18-.81-1.95-1.11-2.67-.29-.7-.59-.6-.81-.61h-.69c-.24 0-.63.09-.96.45-.33.36-1.26 1.23-1.26 3s1.29 3.48 1.47 3.72c.18.24 2.54 3.88 6.15 5.44 2.28.98 3.18 1.07 4.32.9 1.32-.2 2.14-.87 2.44-1.71.3-.84.3-1.56.21-1.71-.09-.15-.33-.24-.69-.42Z"
                fill="#FFFFFF"
              />
            </svg>
            <span>{CONTACT_CONFIG.whatsappDisplay}</span>
          </a>

          <a href={CONTACT_CONFIG.phoneHref} className="dc-contact-item">
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="currentColor"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2Z" />
            </svg>
            <span>{CONTACT_CONFIG.phoneDisplay}</span>
          </a>

          <div
            className="dc-contact-strip__socials"
            aria-label="Media sosial Dapoer Cia"
          >
            <a
              href={CONTACT_CONFIG.facebookHref}
              className="dc-social-link"
              aria-label="Facebook Dapoer Cia"
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M21 3H3a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h9.6v-7H10.2v-2.75h2.4V9.22c0-2.38 1.45-3.68 3.58-3.68 1.02 0 1.9.08 2.15.11v2.5h-1.48c-1.16 0-1.38.55-1.38 1.36v1.74h2.77L17.88 14h-2.41v7H21a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1Z" />
              </svg>
            </a>

            <a
              href={CONTACT_CONFIG.twitterHref}
              className="dc-social-link"
              aria-label="Twitter Dapoer Cia"
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M22.46 6c-.77.35-1.6.58-2.46.69a4.3 4.3 0 0 0 1.88-2.38 8.59 8.59 0 0 1-2.72 1.04 4.28 4.28 0 0 0-7.3 3.9A12.14 12.14 0 0 1 3.04 4.78a4.28 4.28 0 0 0 1.32 5.71 4.24 4.24 0 0 1-1.94-.54v.05a4.28 4.28 0 0 0 3.43 4.2 4.3 4.3 0 0 1-1.93.07 4.29 4.29 0 0 0 4 2.98A8.6 8.6 0 0 1 2 19.04 12.12 12.12 0 0 0 8.56 21c7.88 0 12.2-6.53 12.2-12.2 0-.19 0-.37-.01-.56A8.7 8.7 0 0 0 22.46 6Z" />
              </svg>
            </a>

            <a
              href={CONTACT_CONFIG.instagramHref}
              className="dc-social-link"
              aria-label="Instagram Dapoer Cia"
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
                <circle cx="12" cy="12" r="4.2" />
                <circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" />
              </svg>
            </a>
          </div>
        </div>
      </div>

      {/* Dark Charcoal Footer */}
      <footer className="dc-footer">
        <Image
          src="/images/Cheerful Onde Ketawa Snack Promotion 3.png"
          alt=""
          width={414}
          height={424}
          loading="eager"
          aria-hidden="true"
          className="dc-footer__watermark"
        />

        <div className="dc-footer__inner">
          <div className="dc-footer__top">
            <div>
              <h2 className="dc-footer__heading">Company</h2>
              <ul className="dc-footer__list">
                {COMPANY_LINKS.map((item) => (
                  <li key={item.label}>
                    <a href={item.href} className="dc-footer__link">
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="dc-footer__heading">Support</h2>
              <ul className="dc-footer__list">
                {SUPPORT_LINKS.map((item) => (
                  <li key={item.label}>
                    <a href={item.href} className="dc-footer__link">
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="dc-footer__heading">Stay up to date</h2>
              <form
                className="dc-newsletter"
                onSubmit={handleNewsletterSubmit}
                aria-label="Berlangganan pembaruan Dapoer Cia"
              >
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (submitted) setSubmitted(false);
                  }}
                  placeholder="Your email address"
                  aria-label="Your email address"
                  className="dc-newsletter__input"
                />
                <button
                  type="submit"
                  className="dc-newsletter__submit"
                  aria-label="Kirim alamat email"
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
                    <path d="M22 2 11 13" />
                    <path d="m22 2-7 20-4-9-9-4 20-7Z" />
                  </svg>
                </button>
              </form>
              {submitted && (
                <p className="dc-newsletter__status" role="status">
                  Terima kasih, email Anda telah tercatat.
                </p>
              )}
            </div>
          </div>

          <div className="dc-footer__bottom">
            <p className="dc-footer__copyright">
              &copy; 2021 Onde-onde. All rights reserved
            </p>

            <nav className="dc-footer__legal" aria-label="Tautan hukum">
              {LEGAL_LINKS.map((item, idx) => (
                <span key={item.label} className="inline-flex items-center gap-2.5">
                  {idx > 0 && (
                    <span className="dc-footer__sep" aria-hidden="true">
                      |
                    </span>
                  )}
                  <a href={item.href} className="dc-footer__legal-link">
                    {item.label}
                  </a>
                </span>
              ))}
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
