import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { applicationStatus } from "../account/account-shell";
import s from "../account/account.module.css";
import { apply, availability, riderProfile } from "./actions";
import { RiderJobs } from "./jobs";

export const metadata = {
  title: "Delivery partner",
  robots: { index: false, follow: false },
};
function Application() {
  return (
    <form className={s.form} action={apply}>
      <h2>Apply to deliver</h2>
      <div className={s.field}>
        <label htmlFor="name">Full name</label>
        <input
          id="name"
          name="name"
          autoComplete="name"
          required
          minLength={2}
          maxLength={80}
        />
      </div>
      <div className={s.field}>
        <label htmlFor="phone">Mobile number (10 digits)</label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          required
          pattern="[6-9][0-9]{9}"
          maxLength={10}
        />
      </div>
      <div className={s.field}>
        <label htmlFor="city">Delivery city</label>
        <input
          id="city"
          name="city"
          autoComplete="address-level2"
          required
          minLength={2}
          maxLength={80}
        />
      </div>
      <label>
        <input type="checkbox" name="consent" required value="yes" /> I agree to
        share my details with HaatLoop reviewers and with vendors and buyers for
        delivery coordination.
      </label>
      <button className="button">Submit application</button>
    </form>
  );
}
export default async function RiderPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const profile = await riderProfile();
  const { result } = await searchParams;
  const approved = profile?.status === "approved";
  return (
    <SiteShell currentPath="/rider">
      <div className="container">
        <div className={s.layout}>
          <header className={s.intro}>
            <Link href="/account" className="text-link">
              ← My account
            </Link>
            <p className="eyebrow">HaatLoop / Delivery partner</p>
            <h1>{approved ? "Your deliveries" : "Deliver with HaatLoop"}</h1>
            <p>
              {approved
                ? "Set your availability for new deliveries and check your assignments below."
                : "Apply with your existing account to deliver produce from local stalls. A reviewer will check your details before you can receive assignments."}
            </p>
          </header>
          <div className={s.panel}>
            {result === "failed" && (
              <p className={s.notice} role="alert">
                Couldn’t save the change. Check your details and refresh before
                trying again.
              </p>
            )}
            {result === "saved" && <p role="status">Changes saved.</p>}
            {profile === undefined ? (
              <p role="alert">
                Your rider profile is unavailable. Refresh to try again.
              </p>
            ) : profile === null ? (
              <Application />
            ) : (
              <>
                <p className="eyebrow">{applicationStatus[profile.status]}</p>
                <h2>{profile.name}</h2>
                <p>
                  {profile.city} · +91 {profile.phone}
                </p>
                {approved ? (
                  <form className={s.divider} action={availability}>
                    <strong>
                      {profile.available
                        ? "Available for assignments"
                        : "Unavailable for new assignments"}
                    </strong>
                    <button
                      className="button"
                      name="enabled"
                      value={profile.available ? "no" : "yes"}
                    >
                      {profile.available ? "Go offline" : "Go online"}
                    </button>
                  </form>
                ) : (
                  <p>
                    {profile.status === "pending"
                      ? "Check back here for your review decision."
                      : "Your application was declined. You can submit a new application below."}
                  </p>
                )}
                {profile.status === "rejected" && <Application />}
              </>
            )}
          </div>
        </div>
        {approved && <RiderJobs />}
      </div>
    </SiteShell>
  );
}
