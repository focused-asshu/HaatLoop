import { SiteShell } from "@/components/layout/site-shell";
import { accountState } from "@/lib/accounts/server";
import { liveListings } from "@/lib/accounts/listings";
import { Checkout } from "./checkout";
import styles from "./cart.module.css";

export const metadata = {
  title: "Cart and checkout",
  robots: { index: false, follow: false },
  alternates: { canonical: "/cart" },
};

export default async function CartPage() {
  const [items, account] = await Promise.all([liveListings(), accountState()]);
  return (
    <SiteShell currentPath="/cart">
      <section className={`section container ${styles.cart}`}>
        <p className="eyebrow">HaatLoop / Checkout</p>
        <h1>Your cart</h1>
        <Checkout
          items={
            items?.map(
              ({
                id,
                stall_id,
                stall_name,
                name,
                category,
                market,
                city,
                hours,
                quantity,
                price_paise,
                unit,
                pickup,
                delivery,
              }) => ({
                id,
                stall_id,
                stall_name,
                name,
                category,
                market,
                city,
                hours,
                quantity,
                price_paise,
                unit,
                pickup,
                delivery,
              }),
            ) ?? null
          }
          signedIn={!!account.user}
        />
      </section>
    </SiteShell>
  );
}
