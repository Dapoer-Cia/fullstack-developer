import Image from "next/image";
import Link from "next/link";

export const metadata = {
  title: "Beranda — Dapoer Cia",
  description: "Ringkasan usaha Onde Ketawa Unyil Dapoer Cia.",
};

function IconBase({ children, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const ICONS = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </>
  ),
  notebook: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 3v18" />
      <path d="M12 8h4M12 12h4M12 16h3" />
    </>
  ),
  bag: (
    <>
      <path d="M6 8h12l1 13H5L6 8Z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V4" />
      <path d="M4 20h16" />
      <path d="M8 16v-5M13 16V7M18 16v-8" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06A2 2 0 1 1 7.03 4.14l.06.06A1.7 1.7 0 0 0 8.96 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51.86Z" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 1 1 3.4 2.33c-.55.23-.9.77-.9 1.37V13" />
      <path d="M12 16.5h.01" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.2-3.2" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7" />
      <path d="M10.5 20a2 2 0 0 0 3 0" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  sparkle: (
    <>
      <path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9 12 3.5Z" />
      <path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" />
    </>
  ),
  trendUp: (
    <>
      <path d="M4 16 10 10l3 3 7-7" />
      <path d="M14 6h6v6" />
    </>
  ),
  trendDown: (
    <>
      <path d="M4 8 10 14l3-3 7 7" />
      <path d="M14 18h6v-6" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 9h18" />
      <path d="M16 13.5h2" />
    </>
  ),
  arrowRight: (
    <>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </>
  ),
  arrowDown: <path d="M12 5v14M6 13l6 6 6-6" />,
  arrowUp: <path d="M12 19V5M6 11l6-6 6 6" />,
  power: (
    <>
      <path d="M12 3v9" />
      <path d="M6.5 6.6a8 8 0 1 0 11 0" />
    </>
  ),
};

const PRIMARY_NAV = [
  { label: "Beranda", icon: "home", href: "/dashboard", active: true },
  { label: "Pencatatan", icon: "notebook", href: "/dashboard/pencatatan" },
  { label: "Pesanan", icon: "bag", href: "/dashboard/pesanan" },
  { label: "Laporan", icon: "chart", href: "/dashboard" },
];

const SECONDARY_NAV = [
  { label: "Settings", icon: "gear" },
  { label: "Bantuan", icon: "help" },
];

const TRANSACTIONS = [
  {
    title: "Penjualan onde ketawa",
    meta: "Contoh penjualan · 31 Oktober",
    amount: "+ Rp 300.000",
    tone: "in",
  },
  {
    title: "Belanja wijen, telur, margarin & gula",
    meta: "Contoh pengeluaran · 31 Oktober",
    amount: "- Rp 290.000",
    tone: "out",
  },
  {
    title: "Pesanan 20 bungkus onde ketawa",
    meta: "Contoh pesanan · 31 Oktober",
    status: "Belum diproses",
  },
];

export default function DashboardPage() {
  return (
    <div className="dc-dash dc-dash--record">
      <aside className="dc-dash__sidebar">
        <Link href="/" className="dc-dash__brand" aria-label="Dapoer Cia">
          <Image
            src="/images/logo-dapoer-cia.png"
            alt="Dapoer Cia"
            width={181}
            height={73}
            priority
            className="dc-dash__brand-img"
          />
        </Link>

        <nav className="dc-dash__nav" aria-label="Menu utama">
          <p className="dc-dash__nav-group">Menu</p>
          {PRIMARY_NAV.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`dc-dash__nav-item${
                item.active ? " dc-dash__nav-item--active" : ""
              }`}
              aria-current={item.active ? "page" : undefined}
            >
              <IconBase size={17}>{ICONS[item.icon]}</IconBase>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <nav
          className="dc-dash__nav dc-dash__nav--secondary"
          aria-label="Menu lainnya"
        >
          <p className="dc-dash__nav-group">Lainnya</p>
          {SECONDARY_NAV.map((item) => (
            <button key={item.label} type="button" className="dc-dash__nav-item">
              <IconBase size={17}>{ICONS[item.icon]}</IconBase>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <Link href="/login" className="dc-dash__logout">
          <span className="dc-record__avatar">😋</span>
          <span className="dc-record__account"><strong>Eka Cia</strong><small>Keluar</small></span>
        </Link>
      </aside>

      <main className="dc-dash__main dc-record">
        <header className="dc-dash__topbar">
          <div className="dc-dash__greeting">
            <h1>Halo, Eka Cia!</h1>
            <p>Selamat datang di Dapoer Cia</p>
          </div>

          <label className="dc-dash__search">
            <IconBase size={17}>{ICONS.search}</IconBase>
            <input
              type="search"
              placeholder="Cari pesanan atau pelanggan..."
              aria-label="Cari pesanan atau pelanggan"
            />
          </label>

          <div className="dc-dash__actions">
            <button
              type="button"
              className="dc-dash__icon-btn"
              aria-label="Notifikasi"
            >
              <IconBase size={18}>{ICONS.bell}</IconBase>
            </button>
            <span className="dc-record__avatar" aria-label="Foto Eka Cia">😋</span>
            <span className="dc-record__owner"><strong>Eka Cia</strong><small>Pemilik</small></span>
          </div>
        </header>

        <div className="dc-dash__page-head dc-record__page-head">
          <div>
            <h2>Beranda</h2>
            <p>Ringkasan usaha · Data contoh, bukan transaksi tersimpan.</p>
          </div>
          <button type="button" className="dc-dash__month">
            <IconBase size={16}>{ICONS.calendar}</IconBase>
            <span>Oktober 2026</span>
            <IconBase size={14}>{ICONS.chevron}</IconBase>
          </button>
        </div>

        <section className="dc-dash__banner" aria-label="Status data">
          <span className="dc-dash__banner-icon">
            <IconBase size={20}>{ICONS.sparkle}</IconBase>
          </span>
          <div className="dc-dash__banner-body">
            <div className="dc-dash__badges">
              <span className="dc-dash__badge">Data contoh</span>
              <span className="dc-dash__badge dc-dash__badge--muted">
                Penyimpanan belum terhubung
              </span>
            </div>
            <p>
              AI memberi prediksi dan draft, belum menyimpan transaksi ke
              database.
            </p>
          </div>
          <button type="button" className="dc-dash__btn dc-dash__btn--red">
            Catat belanja
          </button>
        </section>

        <section className="dc-dash__stats" aria-label="Ringkasan angka">
          <article className="dc-dash__stat">
            <span className="dc-dash__stat-icon">
              <IconBase size={16}>{ICONS.trendUp}</IconBase>
            </span>
            <p className="dc-dash__stat-label">Total penjualan</p>
            <p className="dc-dash__stat-value">Rp 4.275.000</p>
            <p className="dc-dash__stat-note">Bulan Oktober 2026</p>
          </article>

          <article className="dc-dash__stat">
            <span className="dc-dash__stat-icon">
              <IconBase size={16}>{ICONS.trendDown}</IconBase>
            </span>
            <p className="dc-dash__stat-label">Total pengeluaran</p>
            <p className="dc-dash__stat-value">Rp 1.450.000</p>
            <p className="dc-dash__stat-note">
              Bahan, kemasan &amp; operasional
            </p>
          </article>

          <article className="dc-dash__stat dc-dash__stat--green">
            <span className="dc-dash__stat-icon">
              <IconBase size={16}>{ICONS.wallet}</IconBase>
            </span>
            <p className="dc-dash__stat-label">Uang bersih</p>
            <p className="dc-dash__stat-value">Rp 2.825.000</p>
            <p className="dc-dash__stat-note">Penjualan − pengeluaran</p>
          </article>
        </section>

        <section className="dc-dash__row" aria-label="Produksi dan pesanan">
          <article className="dc-dash__card">
            <header className="dc-dash__card-head">
              <h3>Estimasi produksi (contoh)</h3>
              <span className="dc-dash__chip">AI</span>
            </header>
            <p className="dc-dash__card-value">
              60 <span>pouch onde ketawa</span>
            </p>
            <div className="dc-dash__meta-row">
              <span className="dc-dash__meta">Hasil ekstrapolasi</span>
              <span className="dc-dash__meta dc-dash__meta--gray">
                Belum disimpan
              </span>
            </div>
            <p className="dc-dash__card-text">
              Biaya <strong>Rp 330.000</strong> · HPP{" "}
              <strong>Rp 5.500</strong>
            </p>
            <button type="button" className="dc-dash__link">
              Lihat estimasi
              <IconBase size={15}>{ICONS.arrowRight}</IconBase>
            </button>
          </article>

          <article className="dc-dash__card">
            <header className="dc-dash__card-head">
              <h3>Pesanan (contoh)</h3>
            </header>
            <div className="dc-dash__order-stats">
              <div className="dc-dash__order-stat">
                <p className="dc-dash__order-num">4</p>
                <p className="dc-dash__order-lbl">Belum diproses</p>
              </div>
              <div className="dc-dash__order-stat">
                <p className="dc-dash__order-num">2</p>
                <p className="dc-dash__order-lbl">Selesai</p>
              </div>
            </div>
            <button type="button" className="dc-dash__link">
              Lihat pesanan
              <IconBase size={15}>{ICONS.arrowRight}</IconBase>
            </button>
          </article>
        </section>

        <section className="dc-dash__card dc-dash__history">
          <header className="dc-dash__history-head">
            <div>
              <h3>Contoh riwayat transaksi</h3>
              <p className="dc-dash__muted">Penjualan onde ketawa</p>
            </div>
            <button type="button" className="dc-dash__link">
              Lihat laporan
              <IconBase size={15}>{ICONS.arrowRight}</IconBase>
            </button>
          </header>

          <ul className="dc-dash__tx-list">
            {TRANSACTIONS.map((tx) => (
              <li key={tx.title} className="dc-dash__tx">
                <span
                  className={`dc-dash__tx-icon dc-dash__tx-icon--${tx.tone}`}
                >
                  <IconBase size={16}>
                    {tx.tone === "in" ? ICONS.arrowDown : ICONS.arrowUp}
                  </IconBase>
                </span>
                <div className="dc-dash__tx-body">
                  <p>{tx.title}</p>
                  <span>{tx.meta}</span>
                </div>
                {tx.amount ? (
                  <span className={`dc-dash__amount dc-dash__amount--${tx.tone}`}>
                    {tx.amount}
                  </span>
                ) : (
                  <span className="dc-dash__status">{tx.status}</span>
                )}
              </li>
            ))}
          </ul>

          <p className="dc-dash__footnote">
            Estimasi 60 pouch dan draft belanja Rp 175.000 belum masuk ringkasan
            atau riwayat.
          </p>
        </section>
      </main>
    </div>
  );
}
