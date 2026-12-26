import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/layout/site-shell";
import { Produce } from "@/components/brand/produce";
import { profileState } from "@/lib/accounts/profile";
import styles from "@/app/account/account.module.css";
import { ProfileForm } from "./profile-form";
import fields from "./profile.module.css";

export const metadata = {
  title: "Stall profile",
  robots: { index: false, follow: false },
  alternates: { canonical: "/vendor/profile" },
};

export default async function ProfilePage() {
  const stall = await profileState();
  if (!stall) notFound();
  return (
    <SiteShell currentPath="/vendor/profile">
      <div className={`container ${styles.layout}`}>
        <div className={styles.intro}>
          <div className={styles.art} aria-hidden="true">
            <Produce kind="tomato" />
            <Produce kind="greens" />
            <Produce kind="lemon" />
          </div>
          <p className="eyebrow">
            Vendor / Stall profile{stall.local && " · Local testing only"}
          </p>
          <h1>{stall.stallName}</h1>
          <p>
            {stall.market}, {stall.city}, {stall.state}
          </p>
          <p className={fields.location}>
            Your stall name and location come from your approved application.
            Buyers can see them alongside your published produce.
          </p>
          <div>
            <Link className="text-link" href="/vendor">
              Back to inventory
            </Link>
          </div>
        </div>
        <div className={`${styles.panel} ${fields.card}`}>
          <h2>Stall details</h2>
          <ProfileForm initial={stall.profile} />
        </div>
      </div>
    </SiteShell>
  );
}
