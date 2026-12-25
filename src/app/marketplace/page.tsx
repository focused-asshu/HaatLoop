import { SiteShell } from "@/components/layout/site-shell";
import { MarketplacePreview } from "@/features/marketplace-preview/preview";
import { pageMetadata } from "@/config/page-metadata";
import { liveListings } from "@/lib/accounts/listings";
import { LiveMarket } from "./live-market";

export const metadata = pageMetadata(
  "Marketplace",
  "Browse produce shared by local stalls. Compare prices and request pickup or home delivery from open stalls.",
  "/marketplace",
);

export default async function Marketplace() {
  const listings = await liveListings();
  if (listings?.length) {
    return (
      <SiteShell currentPath="/marketplace">
        <section className="marketplace-opening">
          <div className="container">
            <p className="eyebrow">Marketplace</p>
            <div className="marketplace-intro">
              <h1 id="marketplace-heading">
                Fresh from <em>local stalls.</em>
              </h1>
              <div>
                <span className="badge">Live stall listings</span>
                <p>
                  Browse up to 30 of the latest items from open stalls. Refresh
                  to check availability. The stall confirms your requested time.
                </p>
              </div>
            </div>
          </div>
        </section>
        <LiveMarket items={listings} />
      </SiteShell>
    );
  }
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
                {listings === null
                  ? "Live listings could not be loaded."
                  : "No live stock is available right now."}{" "}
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
