import "server-only";
import { cookies, headers } from "next/headers";
import {
  mode,
  readSession,
  tokenCookie,
  refreshCookie,
  cookieOptions,
} from "./session";
import type { AccountStore, Session, User, Application } from "./types";

export async function getStore(): Promise<AccountStore | null> {
  switch (mode()) {
    case "local": {
      const host = (await headers()).get("host") ?? "";
      if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)) return null;
      return (await import("./local")).localStore();
    }
    case "supabase":
      return (await import("./supabase")).supabaseStore();
    default:
      return null;
  }
}
export async function setSession(session: Session | null) {
  const jar = await cookies();
  if (session) {
    jar.set(tokenCookie, session.accessToken, cookieOptions());
    if (session.refreshToken)
      jar.set(refreshCookie, session.refreshToken, cookieOptions());
    else jar.delete(refreshCookie);
  } else {
    jar.delete(tokenCookie);
    jar.delete(refreshCookie);
  }
}
export async function accountState(): Promise<{
  reviewer: boolean;
  mode: ReturnType<typeof mode>;
  user: User | null;
  application: Application | null;
}> {
  const session = readSession(await cookies());
  const disabled = {
    mode: "disabled" as const,
    user: null,
    application: null,
    reviewer: false,
  };
  try {
    const store = await getStore();
    if (!store) return disabled;
    const user = session ? await store.user(session) : null;
    const application =
      user && session ? await store.application(session) : null;
    const reviewer =
      user && session
        ? await store.isReviewer(session).catch(() => false)
        : false;
    return { mode: mode(), user, application, reviewer };
  } catch {
    return disabled;
  }
}
