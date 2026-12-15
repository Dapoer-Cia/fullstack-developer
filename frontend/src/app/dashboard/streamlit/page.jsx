"use client";

import { useState } from "react";
import Image from "next/image";
import { useAdminSession } from "../AdminSessionContext";
import DashboardSidebar from "../DashboardSidebar";

const STREAMLIT_URL = "https://dashboard-dapoercia.streamlit.app/";
const STREAMLIT_EMBED_URL = `${STREAMLIT_URL}?embed=true&embed_options=light_theme`;

export default function StreamlitDashboardPage() {
  const admin = useAdminSession();
  const ownerName = admin?.nama || "Eka Cia";
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="dc-dash dc-dash--record">
      <DashboardSidebar active="streamlit" />

      <main className="dc-dash__main dc-record dc-stream">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting">
            <h1>Halo, {ownerName}!</h1>
            <p>Selamat datang di Dapoer Cia</p>
          </div>
          <div className="dc-dash__actions">
            <span className="dc-record__avatar">
              <Image
                src="/images/ibu-eka-card.png"
                alt={`Foto ${ownerName}`}
                fill
                sizes="40px"
              />
            </span>
            <span className="dc-record__owner">
              <strong>{ownerName}</strong>
              <small>Pemilik</small>
            </span>
          </div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head">
          <div>
            <h2>Dashboard Streamlit</h2>
            <p>Dashboard analitik Dapoer Cia, ditampilkan langsung di sini.</p>
          </div>
          <a
            className="dc-dash__btn"
            href={STREAMLIT_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Buka di tab baru
          </a>
        </div>

        <section className="dc-stream__frame" aria-label="Dashboard Streamlit">
          {!loaded && (
            <div className="dc-stream__loading" role="status">
              Memuat Dashboard Streamlit...
            </div>
          )}
          <iframe
            title="Dashboard Streamlit Dapoer Cia"
            src={STREAMLIT_EMBED_URL}
            className="dc-stream__iframe"
            style={{ colorScheme: "light" }}
            onLoad={() => setLoaded(true)}
            allow="clipboard-write; fullscreen"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </section>
      </main>
    </div>
  );
}
