import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { requestRecovery, resetPassword } from "@/lib/accounts/recovery";

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));

const initial = { message: "" };
const email = "buyer@example.invalid";
const password = "test-password";
const token = "012345";

function form(
  overrides: Partial<
    Record<"email" | "token" | "password" | "confirm", string>
  > = {},
) {
  const data = new FormData();
  const fields = { email, password, confirm: password, token, ...overrides };
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

beforeEach(() => {
  vi.stubEnv("HAATLOOP_AUTH", "supabase");
  vi.stubEnv("HAATLOOP_RECOVERY", "otp");
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({
    data: { session: {}, user: { email } },
    error: null,
  });
  auth.updateUser.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

test.each([
  ["HAATLOOP_AUTH", "local"],
  ["HAATLOOP_RECOVERY", ""],
])("recovery is unavailable with %s=%s", async (key, value) => {
  vi.stubEnv(key, value);
  await requestRecovery(initial, form());
  await resetPassword(initial, form());
  expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  expect(auth.verifyOtp).not.toHaveBeenCalled();
});

test("a reset request does not reveal whether the address exists", async () => {
  const sent = await requestRecovery(initial, form());
  expect(sent.success).toBe(true);
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(email);
  auth.resetPasswordForEmail.mockResolvedValue({
    error: { status: 400, code: "user_not_found" },
  });
  expect(await requestRecovery(initial, form())).toEqual(sent);
  expect(auth.resetPasswordForEmail).toHaveBeenCalledTimes(2);
});

test("throttling, SMTP failure and timeouts do not reveal account existence or log personal details", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const sent = await requestRecovery(initial, form());
  auth.resetPasswordForEmail
    .mockResolvedValueOnce({ error: { status: 429 } })
    .mockResolvedValueOnce({ error: { status: 500, message: email } })
    .mockRejectedValueOnce(new Error(email));
  for (let i = 0; i < 3; i++)
    expect(await requestRecovery(initial, form())).toEqual(sent);
  expect(warn).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(warn.mock.calls)).not.toContain(email);
});

test("a rejected password disposes only of the recovery session", async () => {
  auth.updateUser.mockResolvedValue({ error: { code: "same_password" } });
  const result = await resetPassword(initial, form());
  expect(result.success).not.toBe(true);
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
});

test.each([
  { email: "invalid-address" },
  { token: "abc123" },
  { token: "01234567890" },
  { password: "short", confirm: "short" },
  { confirm: "different-password" },
])("invalid input %j never consumes a code", async (fields) => {
  await resetPassword(initial, form(fields));
  expect(auth.verifyOtp).not.toHaveBeenCalled();
  expect(auth.updateUser).not.toHaveBeenCalled();
});

test.each([
  { data: null, error: { code: "otp_expired" } },
  { data: { session: null, user: { email } }, error: null },
  { data: { session: {}, user: { email, is_anonymous: true } }, error: null },
  {
    data: { session: {}, user: { email: "other@example.invalid" } },
    error: null,
  },
])("requires a valid recovery session for this address", async (result) => {
  auth.verifyOtp.mockResolvedValue(result);
  await resetPassword(initial, form());
  expect(auth.updateUser).not.toHaveBeenCalled();
});

test("normalizes pasted codes while preserving leading zeros", async () => {
  await resetPassword(initial, form({ token: " 0012345678 " }));
  expect(auth.verifyOtp).toHaveBeenCalledWith({
    email,
    token: "0012345678",
    type: "recovery",
  });
});

test("a sign-out failure does not tell users to retry an already changed password", async () => {
  auth.signOut.mockRejectedValueOnce(new Error("Unavailable"));
  const result = await resetPassword(initial, form());
  expect(result.success).toBe(true);
  expect(result.message).toContain("Password changed");
});

test("verifies the exact recovery code before changing the password and signing out", async () => {
  const result = await resetPassword(initial, form());
  expect(auth.verifyOtp).toHaveBeenCalledWith({
    email,
    token,
    type: "recovery",
  });
  expect(auth.updateUser).toHaveBeenCalledWith({ password });
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "global" });
  expect(auth.verifyOtp).toHaveBeenCalledBefore(auth.updateUser);
  expect(auth.updateUser).toHaveBeenCalledBefore(auth.signOut);
  expect(result.success).toBe(true);
  expect(JSON.stringify(result)).not.toContain(password);
  expect(JSON.stringify(result)).not.toContain(token);
});
