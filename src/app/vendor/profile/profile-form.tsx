"use client";

import { useActionState, useState } from "react";
import { saveProfile, type Profile } from "@/lib/accounts/profile";
import styles from "@/app/account/account.module.css";
import fields from "./profile.module.css";

export function ProfileForm({ initial }: { initial: Profile }) {
  const [profile, setProfile] = useState(initial);
  const [result, action, pending] = useActionState(saveProfile, {
    saved: false,
    message: "",
  });
  const [dirty, setDirty] = useState(false);
  function checkbox(name: "pickup" | "delivery" | "is_open", label: string) {
    return (
      <label className={styles.choice}>
        <input
          type="checkbox"
          name={name}
          checked={profile[name]}
          onChange={(event) =>
            setProfile({ ...profile, [name]: event.target.checked })
          }
        />
        {label}
      </label>
    );
  }
  return (
    <form
      action={action}
      className={styles.form}
      onChange={() => setDirty(true)}
      onSubmit={() => setDirty(false)}
    >
      <div className={styles.field}>
        <label htmlFor="description">About your stall</label>
        <textarea
          className={fields.description}
          id="description"
          name="description"
          rows={4}
          maxLength={400}
          value={profile.description}
          onChange={(event) =>
            setProfile({ ...profile, description: event.target.value })
          }
          aria-describedby="privacy"
        />
        <p id="privacy" className={styles.hint}>
          Up to 400 characters. Keep personal details out of your public
          profile.
        </p>
      </div>
      <div className={styles.field}>
        <label htmlFor="hours">Usual opening hours</label>
        <input
          id="hours"
          name="hours"
          maxLength={100}
          placeholder="Mon–Sat, 7 am to 6 pm"
          value={profile.hours}
          onChange={(event) =>
            setProfile({ ...profile, hours: event.target.value })
          }
        />
      </div>
      <fieldset className={styles.methods}>
        <legend>Choose one or both options</legend>
        <div className={styles.links}>
          {checkbox("pickup", "Stall pickup")}
          {checkbox("delivery", "Home delivery")}
        </div>
      </fieldset>
      <div className={styles.divider}>
        {checkbox("is_open", "Open stall on the marketplace")}
        <p className={styles.hint}>
          When open, published items in stock can appear on the marketplace.
          Close your stall to hide them all. Hours are for display only.
        </p>
      </div>
      {result.message && !dirty && !pending && (
        <p role={result.saved ? "status" : "alert"} className={styles.feedback}>
          {result.message}
        </p>
      )}
      <button type="submit" className="button" disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
