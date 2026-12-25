import { mode } from "./session";

// Enable only once the Supabase recovery template contains {{ .Token }}.
export function recoveryEnabled() {
  return mode() === "supabase" && process.env.HAATLOOP_RECOVERY === "otp";
}
