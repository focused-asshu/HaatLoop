"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "./server";
import { readSession, mode } from "./session";
export type { ReviewItem } from "./types";
async function reviewer() {
  const session = readSession(await cookies());
  if (!session) return null;
  const store = await getStore();
  if (
    !store ||
    !(await store.user(session)) ||
    !(await store.isReviewer(session))
  )
    return null;
  return { store, session };
}
export async function reviewState() {
  const auth = await reviewer();
  if (!auth) return null;
  return {
    local: mode() === "local",
    applications: await auth.store.reviews(auth.session),
  };
}
export async function decide(form: FormData) {
  const owner = form.get("owner"),
    decision = form.get("decision");
  let saved = false;
  try {
    const auth = await reviewer();
    if (
      auth &&
      typeof owner === "string" &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(owner) &&
      (decision === "approved" || decision === "rejected")
    ) {
      saved = await auth.store.decide(auth.session, owner, decision);
    }
  } catch {
    saved = false;
  }
  if (saved) {
    revalidatePath("/account");
    revalidatePath("/vendor/onboarding");
    revalidatePath("/admin");
  }
  redirect(saved ? "/admin?result=saved" : "/admin?result=failed");
}
