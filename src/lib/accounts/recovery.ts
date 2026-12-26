"use server";

import { createClient } from "@supabase/supabase-js";
import { recoveryEnabled } from "./recovery-config";

type State = { message: string; success?: boolean };
const unavailable = {
  message:
    "Password recovery is unavailable right now. Please try again later.",
};
const invalidCode = {
  message: "Check your email and code, or request a new code if it expired.",
};
const invalidEmail = { message: "Enter a valid email address." };

function emailFrom(form: FormData) {
  const value = form.get("email");
  if (typeof value !== "string" || value.length > 254) return null;
  const email = value.trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null;
}

// Recovery sessions live only inside this request, separate from sign-in cookies.
function recoveryClient() {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  ).auth;
}

export async function requestRecovery(
  _: State,
  form: FormData,
): Promise<State> {
  if (!recoveryEnabled()) return unavailable;
  const email = emailFrom(form);
  if (!email) return invalidEmail;
  // SMTP failures and timeouts can occur only after finding an account.
  // Never distinguish them from an unknown address in the public response.
  try {
    const { error } = await recoveryClient().resetPasswordForEmail(email);
    if (error && (!error.status || error.status >= 500))
      console.warn("Password recovery delivery failed", error.status);
  } catch {
    console.warn("Password recovery request failed");
  }
  return {
    success: true,
    message:
      "If this email is registered, look for a reset code in your inbox or spam folder. Allow a few minutes before trying again.",
  };
}

export async function resetPassword(_: State, form: FormData): Promise<State> {
  if (!recoveryEnabled()) return unavailable;
  const email = emailFrom(form);
  if (!email) return invalidEmail;
  const token = form.get("token");
  const password = form.get("password");
  if (typeof token !== "string" || !/^\d{6,10}$/.test(token.trim()))
    return invalidCode;
  if (
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  )
    return { message: "Use a password of 10 to 128 characters." };
  if (password !== form.get("confirm"))
    return { message: "Enter the same password in both fields." };

  try {
    const auth = recoveryClient();
    const { data, error } = await auth.verifyOtp({
      email,
      token: token.trim(),
      type: "recovery",
    });
    if (error || !data?.session) return invalidCode;
    let updated = false;
    let signedOut = false;
    try {
      if (data.user?.email?.toLowerCase() !== email || data.user.is_anonymous)
        return invalidCode;
      const result = await auth.updateUser({ password });
      if (result.error)
        return {
          message: "Request a fresh code and choose a different password.",
        };
      updated = true;
    } finally {
      // A failed update must still dispose of the one-time recovery session.
      try {
        const result = await auth.signOut({
          scope: updated ? "global" : "local",
        });
        signedOut = !result.error;
      } catch {
        signedOut = false;
      }
    }
    return {
      success: true,
      message: signedOut
        ? "Password changed. Sign in with your new password."
        : "Password changed. Sign in again and review any other signed-in devices.",
    };
  } catch {
    return unavailable;
  }
}
