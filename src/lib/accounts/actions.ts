"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStore, setSession } from "./server";
import { readSession } from "./session";
import { parseApplication } from "./validation";

type State = { message: string };
const unavailable = {
  message: "Accounts are unavailable right now. Please try again later.",
};
async function authenticate(method: "signIn" | "signUp", form: FormData) {
  const email = form.get("email"),
    password = form.get("password");
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^\S+@[^@\s]+\.[^@\s]+$/.test(email.trim()) ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  )
    return {
      message: "Enter a valid email and a password of 10 to 128 characters.",
    };
  try {
    const store = await getStore();
    if (!store) return unavailable;
    const result = await store[method](email.trim().toLowerCase(), password);
    if ("error" in result) {
      if (result.error === "email-limit")
        return {
          message:
            "We couldn’t send a confirmation email. Please try again in an hour, or sign in if you already verified your email.",
        };
      if (result.error === "rate")
        return { message: "Too many attempts. Wait before trying again." };
      if (result.error === "confirmation")
        return {
          message:
            "Check your inbox for a confirmation link, then sign in. If you already have an account, sign in instead.",
        };
      return {
        message:
          method === "signIn"
            ? "Check your email and password, then try again."
            : "Could not create this account. Try signing in or use a different email.",
      };
    }
    await setSession(result.session);
  } catch {
    return unavailable;
  }
  redirect("/account");
}
export async function signIn(_: State, form: FormData) {
  return authenticate("signIn", form);
}
export async function signUp(_: State, form: FormData) {
  return authenticate("signUp", form);
}
export async function signOut() {
  const session = readSession(await cookies());
  try {
    if (session) await (await getStore())?.signOut(session);
  } catch {
    // Clear this device even if the provider cannot be reached.
  }
  await setSession(null);
  redirect("/account");
}
export async function apply(_: State, form: FormData) {
  const session = readSession(await cookies());
  if (!session) redirect("/account");
  const input = parseApplication(form);
  if (!input)
    return {
      message:
        "Check your stall details, PIN code and mobile number. Choose at least one method and confirm consent.",
    };
  try {
    const store = await getStore();
    if (!store) return unavailable;
    if (!(await store.user(session)))
      return { message: "Your session expired. Sign in again to apply." };
    await store.apply(session, input);
  } catch {
    return {
      message:
        "Could not submit. Check your account for an existing application before retrying.",
    };
  }
  redirect("/vendor/onboarding");
}
