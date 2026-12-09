import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import Testimonials from "./components/Testimonials";
import CustomerStory from "./components/CustomerStory";
import Gallery from "./components/Gallery";
import OrderSection from "./components/OrderSection";
import OrderingGuide from "./components/OrderingGuide";
import Footer from "./components/Footer";

export default function Home() {
  return (
    <div id="top" className="dc-page">
      <Navbar />
      <main>
        <Hero />
        <Testimonials />
        <CustomerStory />
        <Gallery />
        <OrderSection />
        <OrderingGuide />
      </main>
      <Footer />
    </div>
  );
}
