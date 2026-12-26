// @vitest-environment node
import { expect, test, vi, afterEach } from "vitest";
import { render, worker } from "../../supabase/functions/order-emails/index";
const job = {
  id: "test",
  order_id: "12345678",
  email: "test@example.invalid",
  message: "Order completed.",
  created_at: "2026-12-25T00:00:00Z",
  vendor: true,
  attempts: 1,
};
afterEach(() => vi.unstubAllGlobals());
test("mail uses role-specific links and escapes copy", () => {
  expect(render(job).htmlContent).toContain("/vendor/orders?view=history");
  expect(
    render({ ...job, vendor: false, message: "<script>" }).htmlContent,
  ).not.toContain("<script>");
});
test.each([201, 429])("worker records Brevo outcome %i", async (status) => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json(true))
    .mockResolvedValueOnce(Response.json([job]))
    .mockResolvedValueOnce(new Response(null, { status }))
    .mockResolvedValueOnce(Response.json(true));
  vi.stubGlobal("fetch", send);
  vi.stubGlobal("Deno", { env: { get: () => "test" } });
  const url = "https://example.invalid";
  expect((await worker(new Request(url))).status).toBe(403);
  expect(send).not.toHaveBeenCalled();
  const r = await worker(
    new Request(url, {
      method: "POST",
      headers: { "x-worker-token": "a".repeat(64) },
    }),
  );
  expect(await r.json()).toEqual({
    configured: true,
    claimed: 1,
    sent: status === 201 ? 1 : 0,
  });
  expect(JSON.parse(send.mock.calls[3]![1].body)).toEqual({
    event_id: "test",
    attempt: 1,
    delivered: status === 201,
  });
});
