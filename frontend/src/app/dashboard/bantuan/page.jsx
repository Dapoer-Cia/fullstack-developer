import Image from "next/image";
import Link from "next/link";
import LogoutButton from "../LogoutButton";
import NavIcon from "../NavIcon";

export const metadata = { title: "Bantuan — Dapoer Cia" };

const primary = [["Beranda", "home", "/dashboard"], ["Pencatatan", "notebook", "/dashboard/pencatatan"], ["Pesanan", "bag", "/dashboard/pesanan"], ["Laporan", "chart", "/dashboard/laporan"]];

function Sidebar() {
  return (
    <aside className="dc-dash__sidebar">
      <Link href="/" className="dc-dash__brand" aria-label="Dapoer Cia">
        <Image src="/images/logo-dapoer-cia.png" alt="Dapoer Cia" width={181} height={73} priority className="dc-dash__brand-img" />
      </Link>
      <nav className="dc-dash__nav" aria-label="Menu utama">
        <p className="dc-dash__nav-group">Menu</p>
        {primary.map(([label, icon, href]) => (
          <Link key={label} href={href} className="dc-dash__nav-item">
            <NavIcon name={icon} /><span>{label}</span>
          </Link>
        ))}
      </nav>
      <nav className="dc-dash__nav dc-dash__nav--secondary" aria-label="Menu lainnya">
        <p className="dc-dash__nav-group">Lainnya</p>
        <Link href="/dashboard/settings" className="dc-dash__nav-item"><NavIcon name="gear" /><span>Settings</span></Link>
        <Link href="/dashboard/bantuan" className="dc-dash__nav-item dc-dash__nav-item--active" aria-current="page"><NavIcon name="help" /><span>Bantuan</span></Link>
      </nav>
      <LogoutButton>
        <span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span>
        <span className="dc-record__account"><strong>Eka Cia</strong><small>Keluar</small></span>
      </LogoutButton>
    </aside>
  );
}

function Header() { return <header className="dc-dash__topbar"><div className="dc-dash__greeting"><h1>Halo, Eka Cia!</h1><p>Selamat datang di Dapoer Cia</p></div><div className="dc-dash__actions"><button type="button" className="dc-dash__icon-btn" aria-label="Notifikasi"><NavIcon name="bell" size={18} /></button><span className="dc-record__avatar"><Image src="/images/ibu-eka-card.png" alt="Foto Eka Cia" fill sizes="40px" /></span><span className="dc-record__owner"><strong>Eka Cia</strong><small>Pemilik</small></span></div></header>; }

const faqs = [
  ["Kenapa estimasi 60 pouch diberi peringatan?", "Jumlah di atas 50 pouch memakai ekstrapolasi. Periksa lagi takaran dan biaya sebelum produksi."],
  ["Kenapa harga bahan ditandai?", "Harga per satuan menyimpang lebih dari 15% dari acuan. Cek, lalu perbaiki bila perlu."],
  ["Kenapa draft belum muncul di riwayat?", "AI hanya memberi hasil. Riwayat memerlukan penyimpanan aplikasi yang belum terhubung."],
];

export default function BantuanPage() {
  return <div className="dc-dash dc-dash--record"><Sidebar /><main className="dc-dash__main dc-record dc-support"><Header /><div className="dc-dash__page-head dc-record__page-head"><div><h2>Bantuan</h2><p>Pelan-pelan saja, Bu. Ikuti panduan singkat di bawah ini.</p></div></div><section className="dc-support__callout"><h3>Estimasi dulu, cek draft sebelum konfirmasi</h3><p>AI membantu menghitung bahan dan membaca catatan belanja Ibu.</p><p>Hasil prediksi dan ekstraksi belum disimpan ke database.</p><Link href="/dashboard/pencatatan" className="dc-dash__btn dc-dash__btn--red">Catat belanja</Link></section><section className="dc-support__steps" aria-label="Panduan penggunaan"><article><h3>1. Estimasi produksi</h3><p>Isi jumlah pouch, lalu pilih<br />Hitung estimasi.</p><small>Di atas 50 pouch: ekstrapolasi.<br />Cek kembali takaran dan biaya.</small></article><article><h3>2. Catat belanja</h3><p>Ketik catatan atau<br />unggah voice note belanja.</p><small>Hasilnya draft yang bisa diubah,<br />bukan transaksi tersimpan.</small></article><article><h3>3. Periksa harga</h3><p>Selisih harga di atas ±15%<br />akan ditandai untuk dicek.</p><small>Periksa jumlah dan harga,<br />lalu konfirmasi draft.</small></article></section><section className="dc-support__flow"><h3>Konfirmasi bukan berarti tersimpan</h3><div><article><b>1</b><span><strong>AI memberi hasil</strong><small>Prediksi atau draft belanja.</small></span></article><article><b>2</b><span><strong>Ibu memeriksa draft</strong><small>Perbaiki item yang belum sesuai.</small></span></article><article><b>3</b><span><strong>Penyimpanan terpisah</strong><small>Belum tersambung ke database.</small></span></article></div></section><section className="dc-support__faq"><h3>Pertanyaan yang sering ditanyakan</h3>{faqs.map(([q, a]) => <article key={q}><strong>{q}</strong><p>{a}</p></article>)}</section><p className="dc-support__footnote">Angka dan harga pada rancangan adalah ilustrasi, bukan hasil layanan AI sungguhan.</p></main></div>;
}
