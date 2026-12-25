"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signIn, signUp } from "@/lib/accounts/actions";
import styles from "./account.module.css";

export function AuthForm({
  signup,
  recovery,
}: {
  signup: boolean;
  recovery: boolean;
}) {
  const [state, action, pending] = useActionState(signup ? signUp : signIn, {
    message: "",
  });
  const [email, setEmail] = useState("");
  const [visible, setVisible] = useState(false);
  return (
    <>
      <form action={action} className={styles.form}>
        <div className={styles.field}>
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="password">Password</label>
          <div className={styles.password}>
            <input
              id="password"
              name="password"
              type={visible ? "text" : "password"}
              autoComplete={signup ? "new-password" : "current-password"}
              required
              minLength={10}
              maxLength={128}
              aria-describedby={signup ? "password-help" : undefined}
            />
            <button
              type="button"
              aria-controls="password"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)}
            >
              {visible ? "Hide" : "Show"}
            </button>
          </div>
          {signup && (
            <p id="password-help" className={styles.hint}>
              Use 10 to 128 characters.
            </p>
          )}
        </div>
        {state.message && (
          <p role="status" className={styles.feedback}>
            {state.message}
          </p>
        )}
        <button className="button" type="submit" disabled={pending}>
          {pending ? "Please wait…" : signup ? "Create account" : "Sign in"}
        </button>
      </form>
      {!signup && recovery && (
        <Link className="text-link" href="/account/recover">
          Forgot password?
        </Link>
      )}
      <p className={styles.switcher}>
        {signup ? "Already registered?" : "New to HaatLoop?"}{" "}
        <Link
          className="text-link"
          href={signup ? "/account" : "/account?mode=signup"}
        >
          {signup ? "Sign in" : "Create account"}
        </Link>
      </p>
    </>
  );
}
