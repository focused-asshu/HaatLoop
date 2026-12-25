import { expect, test, vi } from "vitest";
import { supabaseStore } from "@/lib/accounts/supabase";

const signUp = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { signUp } }),
}));

test("confirmation emails return to the public HaatLoop account page", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  try {
    signUp.mockResolvedValue({ data: { session: null }, error: null });
    signUp.mockResolvedValueOnce({
      data: { session: null },
      error: { status: 429, code: "over_email_send_rate_limit" },
    });
    expect(
      await supabaseStore().signUp("buyer@example.invalid", "test-password"),
    ).toEqual({ error: "email-limit" });
    await supabaseStore().signUp("buyer@example.invalid", "test-password");
    expect(signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: { emailRedirectTo: "https://haatloop.vercel.app/account" },
      }),
    );
  } finally {
    vi.unstubAllEnvs();
  }
});
