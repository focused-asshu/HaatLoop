import "server-only";
import { cookies } from "next/headers";
import { mode, readSession } from "@/lib/accounts/session";
import { accountClient } from "@/lib/accounts/supabase";

export async function dispatchClient() {
  if (mode() !== "supabase") return null;
  const session = readSession(await cookies());
  return session ? accountClient(session) : null;
}
