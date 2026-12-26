import { createHmac, timingSafeEqual } from "node:crypto";
import { reconcile } from "@/lib/payment-server";
import { paymentsEnabled } from "@/lib/payment";
export async function POST(request: Request) {
  if (!paymentsEnabled()) return new Response(null, { status: 404 });
  const body = await request.text();
  const sig = request.headers.get("x-razorpay-signature") ?? "";
  const expected = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(body)
    .digest();
  if (
    !/^[a-f0-9]{64}$/.test(sig) ||
    !timingSafeEqual(expected, Buffer.from(sig, "hex"))
  )
    return new Response(null, { status: 401 });
  try {
    const event = JSON.parse(body);
    if (
      [
        "payment_link.paid",
        "payment_link.expired",
        "payment_link.cancelled",
      ].includes(event.event)
    )
      await reconcile(event.payload.payment_link.entity.reference_id);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
