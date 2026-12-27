import { NextResponse, type NextRequest } from "next/server";
import {
  mode,
  readSession,
  cookieOptions,
  tokenCookie,
  refreshCookie,
} from "@/lib/accounts/session";
import { supabaseStore } from "@/lib/accounts/supabase";

export async function proxy(request: NextRequest) {
  const current = readSession(request.cookies);
  if (mode() !== "supabase" || !current?.refreshToken)
    return NextResponse.next();
  const store = supabaseStore();
  // Only refresh expired tokens. Each protected read and mutation checks the user again.
  try {
    if (await store.user(current)) return NextResponse.next();
    const next = await store.refresh(current);
    if (!next) return NextResponse.next();
    request.cookies.set(tokenCookie, next.accessToken);
    request.cookies.set(refreshCookie, next.refreshToken);
    const response = NextResponse.next({
      request: { headers: request.headers },
    });
    response.cookies.set(tokenCookie, next.accessToken, cookieOptions());
    response.cookies.set(refreshCookie, next.refreshToken, cookieOptions());
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return NextResponse.next();
  }
}
export const config = {
  matcher: [
    "/account",
    "/rider",
    "/vendor/:path*",
    "/admin",
    "/orders",
    "/cart",
    "/notifications",
  ],
};
