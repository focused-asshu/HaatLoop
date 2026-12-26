"use client";
import { useActionState, useState } from "react";
import { apply } from "@/lib/accounts/actions";
import styles from "@/app/account/account.module.css";
import vendor from "../profile/profile.module.css";

const fields = [
  ["stallName", "Stall name", "organization"],
  ["market", "Market name", "off"],
  ["city", "City", "address-level2"],
  ["state", "State or union territory", "address-level1"],
  ["pincode", "PIN code", "postal-code"],
  ["phone", "Mobile number", "tel-national"],
] as const;

export function ApplicationForm() {
  const [state, action, pending] = useActionState(apply, { message: "" });
  const [values, setValues] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  function checkbox(name: string, label: string) {
    return (
      <label className={styles.choice}>
        <input
          type="checkbox"
          name={name}
          checked={!!checks[name]}
          required={name === "consent"}
          onChange={(e) => setChecks({ ...checks, [name]: e.target.checked })}
        />
        {label}
      </label>
    );
  }
  return (
    <form className={`${styles.form} ${vendor.form}`} action={action}>
      <div className={styles.fields}>
        {fields.map(([name, label, autocomplete]) => {
          const phone = name === "phone",
            pin = name === "pincode";
          return (
            <div key={name} className={styles.field}>
              <label htmlFor={name}>{label}</label>
              <input
                id={name}
                name={name}
                type={phone ? "tel" : "text"}
                inputMode={phone || pin ? "numeric" : "text"}
                required
                autoComplete={autocomplete}
                maxLength={phone ? 10 : pin ? 6 : 80}
                minLength={phone ? 10 : pin ? 6 : 2}
                pattern={
                  phone ? "[6-9][0-9]{9}" : pin ? "[1-9][0-9]{5}" : undefined
                }
                title={
                  phone
                    ? "Enter 10 digits starting with 6, 7, 8 or 9"
                    : pin
                      ? "Enter a six-digit Indian PIN code"
                      : undefined
                }
                placeholder={
                  phone ? "10 digits without +91" : pin ? "6 digits" : undefined
                }
                value={values[name] ?? ""}
                onChange={(e) =>
                  setValues({ ...values, [name]: e.target.value })
                }
              />
            </div>
          );
        })}
      </div>
      <fieldset className={styles.methods}>
        <legend>How would you offer produce?</legend>
        <p className={styles.hint}>Select one or both options.</p>
        <div className={styles.links}>
          {checkbox("pickup", "Stall pickup")}
          {checkbox("delivery", "Home delivery")}
        </div>
      </fieldset>
      {checkbox(
        "consent",
        "I agree to share these details with HaatLoop for vendor application review.",
      )}
      {state.message && (
        <p role="alert" className={styles.feedback}>
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className="button">
        {pending ? "Submitting…" : "Submit application"}
      </button>
    </form>
  );
}
