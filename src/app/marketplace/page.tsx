import { SiteShell } from "@/components/layout/site-shell";
import { MarketplacePreview } from "@/features/marketplace-preview/preview";
import { pageMetadata } from "@/config/page-metadata";

export const metadata = pageMetadata(
  "Marketplace preview",
  "Explore clearly labeled demo produce listings. Compare prices, stall pickup and home delivery. No live stock or reservations.",
  "/marketplace",
);

export default function Marketplace() {
  return (
    <SiteShell currentPath="/marketplace">
      <section className="marketplace-opening">
        <div className="container">
          <p className="eyebrow">Marketplace preview</p>
          <div className="marketplace-intro">
            <h1 id="marketplace-heading">
              Take a look
              <br />
              <em>around the market.</em>
            </h1>
            <div>
              <span className="badge">Preview with demo data — not live</span>
              <p>
                Open a demo listing to compare stall pickup and home delivery.
                Prices, times and fees are examples. Orders are unavailable.
              </p>
            </div>
          </div>
        </div>
      </section>
      <MarketplacePreview standalone />
    </SiteShell>
  );
}
