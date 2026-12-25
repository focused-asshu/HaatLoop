import {
  createClient,
  type AuthError,
  type Session as ProviderSession,
} from "@supabase/supabase-js";
import { site } from "@/config/site";
import type { AccountStore, Application, AuthResult, Session } from "./types";

function tokens(session: ProviderSession): Session {
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
  };
}

function result(
  session: ProviderSession | null,
  error: AuthError | null,
): AuthResult {
  if (error) {
    if (error.code === "over_email_send_rate_limit")
      return { error: "email-limit" };
    if (error.status === 429) return { error: "rate" };
    if (!error.status || error.status >= 500)
      throw new Error("Auth service unavailable");
    return {
      error:
        error.code === "email_not_confirmed" ? "confirmation" : "credentials",
    };
  }
  return session ? { session: tokens(session) } : { error: "confirmation" };
}

export function accountClient(session?: Session) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !key.startsWith("sb_publishable_")) {
    throw new Error("Supabase URL and publishable key required");
  }

  // Never share mutable auth state between requests. PostgREST uses the
  // caller's access token so grants and row policies apply to every query.
  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    accessToken: session ? async () => session.accessToken : undefined,
  });
}
export function supabaseStore(): AccountStore {
  const client = accountClient;
  return {
    async isReviewer(session) {
      const { data, error } = await client(session).rpc("is_reviewer");
      return !error && data === true;
    },
    async reviews(session) {
      const { data, error } = await client(session)
        .rpc("review_applications")
        .select(
          "owner:owner_id,submittedAt:submitted_at,stallName:stall_name,market,city,state,pincode,phone,pickup,delivery,status",
        )
        .order("submitted_at")
        .order("owner_id");
      if (error || !Array.isArray(data)) throw new Error("Review unavailable");
      return data;
    },
    async decide(session, owner, decision) {
      const { data, error } = await client(session).rpc("decide_application", {
        target_owner: owner,
        decision,
      });
      return !error && data === true;
    },
    async signUp(email, password) {
      const { data, error } = await client().auth.signUp({
        email,
        password,
        options: { emailRedirectTo: new URL("/account", site.url).href },
      });
      return result(data.session, error);
    },
    async signIn(email, password) {
      const { data, error } = await client().auth.signInWithPassword({
        email,
        password,
      });
      return result(data.session, error);
    },
    async user(session) {
      const { data, error } = await client().auth.getUser(session.accessToken);
      if (
        error &&
        (!error.status || error.status >= 500 || error.status === 429)
      ) {
        throw new Error("Auth service unavailable");
      }
      const user = data.user;
      if (error || !user?.email || user.is_anonymous) return null;
      return { id: user.id, email: user.email };
    },
    async refresh(session) {
      const { data, error } = await client().auth.refreshSession({
        refresh_token: session.refreshToken,
      });
      if (error || !data.session) return null;
      return tokens(data.session);
    },
    async signOut(session) {
      // This endpoint uses the user's JWT with local scope, never an admin key.
      const { error } = await client().auth.admin.signOut(
        session.accessToken,
        "local",
      );
      if (error && ![401, 403, 404].includes(error.status ?? 0)) {
        throw new Error("Could not revoke session");
      }
    },
    async application(session) {
      const { data, error } = await client(session)
        .from("vendor_applications")
        .select(
          "stallName:stall_name,market,city,state,pincode,phone,pickup,delivery,status",
        )
        .maybeSingle<Application>();
      if (error) throw new Error("Cannot load vendor application");
      return data;
    },
    async apply(session, input) {
      const {
        stallName,
        market,
        city,
        state,
        pincode,
        phone,
        pickup,
        delivery,
      } = input;
      const { error } = await client(session)
        .from("vendor_applications")
        .insert({
          stall_name: stallName,
          consent: true,
          market,
          city,
          state,
          pincode,
          phone,
          pickup,
          delivery,
        });
      if (error) throw new Error("Cannot submit vendor application");
    },
  };
}
