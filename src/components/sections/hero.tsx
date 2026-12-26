import { MarketArt } from "@/components/brand/market-art";
import Link from "next/link";

export function Hero() {
  return (
    <section className="hero container" aria-labelledby="hero-heading">
      <div className="hero-copy">
        <p className="eyebrow">
          <span>
            <span className="status-dot" /> Built for local markets in India
          </span>
        </p>
        <h1 id="hero-heading">
          <span className="hero-line">Good food</span>{" "}
          <span className="hero-line">deserves</span>{" "}
          <span className="hero-line">
            <em>another</em> chance.
          </span>
        </h1>
        <p className="hero-description">
          Find good unsold produce from nearby vendors. Reserve it for pickup at
          the stall or choose home delivery.
        </p>
        <div className="actions">
          <Link prefetch={false} className="button" href="/how-it-works">
            See how it works <span aria-hidden="true">→</span>
          </Link>
          <Link prefetch={false} className="text-link" href="/marketplace">
            Browse the market <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      <MarketArt />
      <div className="hero-note">
        <p>Fresh finds. Fairer prices. Less waste.</p>
        <a href="#neighbourhood">
          <span aria-hidden="true">↓</span> See the journey
        </a>
      </div>
    </section>
  );
}
