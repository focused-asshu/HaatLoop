import type { Session } from "./types";

export function mode() {
  if (process.env.HAATLOOP_AUTH === "local" && !process.env.VERCEL)
    return "local";
  if (
    process.env.HAATLOOP_AUTH === "supabase" &&
    process.env.SUPABASE_URL?.startsWith("https://") &&
    URL.canParse(process.env.SUPABASE_URL) &&
    process.env.SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_")
  )
    return "supabase";
  return "disabled";
}
export const tokenCookie = "hl-access";
export const refreshCookie = "hl-refresh";
export function cookieOptions() {
  return {
    httpOnly: true,
    secure: mode() === "supabase" && process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 604800,
  };
}
export function readSession(jar: {
  get(name: string): { value: string } | undefined;
}): Session | null {
  const accessToken = jar.get(tokenCookie)?.value;
  if (!accessToken) return null;
  return { accessToken, refreshToken: jar.get(refreshCookie)?.value ?? "" };
}
