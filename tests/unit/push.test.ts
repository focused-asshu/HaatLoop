// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { safeEndpoint } from "@/lib/push";
import { POST } from "@/app/api/push/route";
import { sendNotification } from "web-push";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/accounts/supabase", () => ({ accountClient: () => ({ rpc }) }));
vi.mock("web-push", () => ({ sendNotification: vi.fn() }));
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});
it("rejects credentials, alternate ports and unrelated destinations", () => {
  for (const value of [
    "https://fcm.googleapis.com/a",
    "https://web.push.apple.com/x",
    "https://updates.push.services.mozilla.com/wpush/v2/x",
  ])
    expect(safeEndpoint(value)).toBe(true);
  for (const value of [
    "http://fcm.googleapis.com/a",
    "https://x.test@fcm.googleapis.com/a",
    "https://fcm.googleapis.com:3000/x",
    "https://fcm.googleapis.com.evil.example/x",
    "https://127.0.0.1/x",
  ])
    expect(safeEndpoint(value)).toBe(false);
});
it("authenticates workers before claiming and removes expired push endpoints", async () => {
  vi.stubEnv("VAPID_PRIVATE_KEY", "fake");
  vi.stubEnv("VAPID_PUBLIC_KEY", "fake");
  vi.stubEnv("PUSH_CRON_SECRET", "test");
  const call = (secret: string) =>
    POST(
      new Request("https://example.org/api/push", {
        method: "POST",
        headers: { Authorization: "Bearer " + secret },
      }),
    );
  expect((await call("nope")).status).toBe(401);
  expect(rpc).not.toHaveBeenCalled();
  rpc
    .mockResolvedValueOnce({
      data: ["one", "two", "three"].map((id) => ({
        id,
        endpoint: "https://fcm.googleapis.com/" + id,
        p256dh: "mock",
        auth: "mock",
      })),
    })
    .mockResolvedValue({});
  vi.mocked(sendNotification)
    .mockRejectedValueOnce({ statusCode: 410 })
    .mockRejectedValueOnce({ statusCode: 503 });
  expect(await (await call("test")).json()).toEqual({ claimed: 3, sent: 1 });
  expect(rpc).toHaveBeenCalledWith("finish_push", {
    worker: "test",
    job: "one",
    result: "gone",
  });
  expect(rpc).toHaveBeenCalledWith("finish_push", {
    worker: "test",
    job: "two",
    result: "retry",
  });
});
