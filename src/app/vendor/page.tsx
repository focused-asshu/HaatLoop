import { notFound } from "next/navigation";
import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { inventoryState } from "@/lib/accounts/inventory";
import { Inventory } from "./inventory";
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
  const { result } = await searchParams;
  return (
    <SiteShell currentPath="/vendor">
      <div className={`container ${styles.workspace}`}>
        <p className="eyebrow">
          Vendor / {state.stallName}
          {state.local && " · Local testing only"}
        </p>
        <Link className="text-link" href="/vendor/profile">
          Manage stall
        </Link>
        {" · "}
        <Link className="text-link" href="/vendor/orders">
          Stall orders
        </Link>
        <Inventory
          items={state.items}
          result={typeof result === "string" ? result : undefined}
        />
      </div>
    </SiteShell>
  );
}
