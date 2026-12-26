import { notFound } from "next/navigation";
import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { inventoryState } from "@/lib/accounts/inventory";
import { Inventory } from "./inventory";
import { StallPin } from "./stall-pin";
import { currentPin } from "./stall-location";
import styles from "./inventory.module.css";

export const metadata = {
  title: "Stall inventory",
  robots: { index: false, follow: false },
  alternates: { canonical: "/vendor" },
};

export default async function VendorPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string | string[] }>;
}) {
  const state = await inventoryState();
  if (!state) notFound();
  const pin = state.local ? undefined : await currentPin();
  const { result } = await searchParams;
  return (
    <SiteShell currentPath="/vendor">
      <div className={`container ${styles.workspace}`}>
        <div className={styles.toolbar}>
          <p className="eyebrow">
            Vendor / {state.stallName}
            {state.local && " · Local testing only"}
          </p>
          <nav aria-label="Stall tools">
            <Link href="/vendor/analytics">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M3 21h18M6 17v-5m6 5V4m6 13V8" />
              </svg>
              Analytics
            </Link>
            <Link href="/vendor/profile">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M2 10l2-7h16l2 7a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0ZM4 13v8h16v-8M10 21v-5h4v5" />
              </svg>
              Manage stall
            </Link>
            <Link href="/vendor/orders">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6m-6 4h6" />
              </svg>
              Stall orders
            </Link>
          </nav>
        </div>
        {!state.local && <StallPin pin={pin} />}
        <Inventory
          items={state.items}
          result={typeof result === "string" ? result : undefined}
        />
      </div>
    </SiteShell>
  );
}
