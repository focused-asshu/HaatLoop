// @vitest-environment node
import { createHmac } from "node:crypto";
import { it, expect, vi, afterEach } from "vitest";
import { POST } from "@/app/api/payments/route";
import { reconcile } from "@/lib/payment-server";
vi.mock("@/lib/payment-server", () => ({ reconcile: vi.fn() }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("rejects tampered webhooks and rechecks signed events with the provider", async () => {
  vi.stubEnv("HAATLOOP_PAYMENTS", "razorpay")
    .stubEnv("VERCEL_ENV", "preview")
    .stubEnv("RAZORPAY_KEY_SECRET", "fixture")
    .stubEnv("SUPABASE_SECRET_KEY", "fixture")
    .stubEnv("RAZORPAY_KEY_ID", "rzp_test_fixture")
    .stubEnv("RAZORPAY_WEBHOOK_SECRET", "fixture");
  const body = JSON.stringify({
    event: "payment_link.paid",
    payload: { payment_link: { entity: { reference_id: "order" } } },
  });
  const request = (value: string) =>
    new Request("https://example.org/api/payments", {
      method: "POST",
      body: value,
      headers: {
        "x-razorpay-signature": createHmac("sha256", "fixture")
          .update(body)
          .digest("hex"),
      },
    });
  expect((await POST(request(body + " "))).status).toBe(401);
  expect(reconcile).not.toHaveBeenCalled();
  expect((await POST(request(body))).status).toBe(204);
  expect(reconcile).toHaveBeenCalledWith("order");
  vi.stubEnv("VERCEL_ENV", "production");
  expect((await POST(request(body))).status).toBe(404);
});
