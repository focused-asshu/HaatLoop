"use client";

import { useActionState, useState } from "react";
import { requestRecovery, resetPassword } from "@/lib/accounts/recovery";
import styles from "../account.module.css";

export function RecoveryForm() {
  const [email, setEmail] = useState("");
  const [entering, setEntering] = useState(false);
  const [message, setMessage] = useState("");
  const [done, submit, pending] = useActionState(
    async (_: boolean, form: FormData) => {
      const action = entering ? resetPassword : requestRecovery;
      const result = await action({ message: "" }, form);
      setMessage(result.message);
      if (result.success) setEntering(true);
      return entering && !!result.success;
    },
    false,
  );
  if (done)
    return (
      <p role="status" className={styles.feedback}>
        {message}
      </p>
    );
  return (
    <>
      <form action={submit} className={styles.form}>
        <div className={styles.field}>
          <label htmlFor="email">Email address</label>
          <input
            type="email"
            name="email"
            id="email"
            autoComplete="username"
            autoCapitalize="none"
            required
            maxLength={254}
            readOnly={pending}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        {message && (
          <p role="status" className={styles.feedback}>
            {message}
          </p>
        )}
        {entering && (
          <>
            <div className={styles.field}>
              <label htmlFor="token">Reset code</label>
              <input
                id="token"
                name="token"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6,10}"
                onChange={(event) => {
                  event.currentTarget.value = event.currentTarget.value.trim();
                }}
                required
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="password">New password</label>
              <input
                type="password"
                id="password"
                name="password"
                required
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
                aria-describedby="length"
              />
              <p className={styles.hint} id="length">
                Use 10 to 128 characters. You may need to sign in again on other
                devices.
              </p>
            </div>
            <div className={styles.field}>
              <label htmlFor="confirm">Confirm new password</label>
              <input
                type="password"
                id="confirm"
                name="confirm"
                required
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
              />
            </div>
          </>
        )}
        <button type="submit" className="button" disabled={pending}>
          {pending
            ? "Please wait…"
            : entering
              ? "Reset password"
              : "Send reset code"}
        </button>
      </form>
      <div className={styles.links}>
        <button
          type="button"
          className="text-link"
          disabled={pending}
          onClick={() => {
            setMessage("");
            setEntering(!entering);
          }}
        >
          {entering ? "Request a new code" : "I already have a code"}
        </button>
      </div>
    </>
  );
}
