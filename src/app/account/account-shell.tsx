import type { ReactNode } from "react";
import { Produce } from "@/components/brand/produce";
import { SiteShell } from "@/components/layout/site-shell";
import type { Application } from "@/lib/accounts/types";
import styles from "./account.module.css";

export const applicationStatus: Record<Application["status"], string> = {
  pending: "Pending review",
  approved: "Approved",
  rejected: "Declined",
};

export const applicationGuidance: Record<Application["status"], string> = {
  pending: "We’ve received your details. Check this page for a decision.",
  approved:
    "Your stall application is approved. Open your stall and publish items to show them in the marketplace. Orders are still closed.",
  rejected:
    "Your application was declined. You can review the details below. Resubmissions are closed.",
};

export function AccountShell({
  vendor = false,
  local,
  title,
  description,
  children,
}: {
  vendor?: boolean;
  local: boolean;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <SiteShell currentPath={vendor ? "/vendor/onboarding" : "/account"}>
      <div className={`container ${styles.layout}`}>
        <div className={styles.intro}>
          <div className={styles.art} aria-hidden="true">
            <Produce kind="tomato" />
            <Produce kind="greens" />
            <Produce kind="lemon" />
          </div>
          <p className="eyebrow">
            HaatLoop / {vendor ? "Vendor application" : "Your account"}
          </p>
          <h1>{title}</h1>
          <p>{description}</p>
          {local && (
            <p className={styles.notice}>
              <strong>Local testing only.</strong> Use fictional details and a
              unique test password. Records stay on this local server.
            </p>
          )}
        </div>
        <div className={styles.panel}>{children}</div>
      </div>
    </SiteShell>
  );
}
