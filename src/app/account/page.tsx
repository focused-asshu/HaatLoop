import Link from "next/link";
import { notifications } from "@/lib/accounts/operations";
import { signOut } from "@/lib/accounts/actions";
import { accountState } from "@/lib/accounts/server";
import { recoveryEnabled } from "@/lib/accounts/recovery-config";
import { AccountShell, applicationStatus } from "./account-shell";
import { AuthForm } from "./auth-form";
import styles from "./account.module.css";

export const metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
  alternates: { canonical: "/account" },
};
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  const { user, application, mode, reviewer } = await accountState();
  const unread = user
    ? (await notifications().catch(() => null))?.filter((e) => !e.read_at)
        .length
    : 0;
  if (mode === "disabled")
    return (
      <AccountShell
        local={false}
        title="Accounts are unavailable."
        description="Sign-in and vendor applications are closed on this site. You can still explore the marketplace."
      >
        <h2>Browse the preview</h2>
        <p>
          Compare sample prices, pickup windows and home delivery options. No
          account needed.
        </p>
        <Link className="button" href="/marketplace">
          Explore demo listings
        </Link>
      </AccountShell>
    );
  const local = mode === "local";
  if (user)
    return (
      <AccountShell
        local={local}
        title="Your account"
        description="Track your orders or manage your vendor application."
      >
        <p className="eyebrow">Signed in as</p>
        <p className={styles.email}>{user.email}</p>
        <div className={styles.quick}>
          <Link href="/notifications" className="text-link">
            Notifications{unread ? " (" + unread + " unread)" : ""}
          </Link>
          <Link href="/orders" className="text-link">
            My orders
          </Link>
          <Link href="/cart" className="text-link">
            View cart
          </Link>
          {!local && (
            <Link href="/rider" className="text-link">
              Delivery partner
            </Link>
          )}
        </div>
        {application?.status === "approved" && (
          <Link href="/vendor" className="button">
            Manage inventory
          </Link>
        )}
        {reviewer && (
          <Link href="/admin" className="button">
            {local
              ? "Review vendor applications"
              : "Review vendor and rider applications"}
          </Link>
        )}
        <div className={styles.divider}>
          <h2>{application ? "Vendor application" : "Have a stall?"}</h2>
          {application ? (
            <p className={styles.status}>
              {applicationStatus[application.status]}
            </p>
          ) : (
            <p>
              Tell us about your market and how you’d like to offer produce.
            </p>
          )}
          <Link className="button" href="/vendor/onboarding">
            {application ? "View application" : "Apply as a vendor"}
          </Link>
        </div>
        <div className={styles.links}>
          <Link href="/marketplace" className="text-link">
            Browse marketplace
          </Link>
          <form action={signOut}>
            <button className="text-link" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </AccountShell>
    );
  const signup = (await searchParams).mode === "signup";
  return (
    <AccountShell
      local={local}
      title={signup ? "Create your account" : "Welcome back."}
      description={
        signup
          ? "Start with a buyer account. If you run a stall, you can apply as a vendor after signing in."
          : "Sign in to your HaatLoop account to start or check a vendor application."
      }
    >
      <AuthForm
        key={String(signup)}
        signup={signup}
        recovery={recoveryEnabled()}
      />
    </AccountShell>
  );
}
