import { timingSafeEqual } from "node:crypto";
import { sendNotification } from "web-push";
import { accountClient } from "@/lib/accounts/supabase";
import { safeEndpoint, pushKey } from "@/lib/push";

type Job = { id: string; endpoint: string; p256dh: string; auth: string };

async function deliver({ endpoint, p256dh, auth }: Job, publicKey: string) {
  if (!safeEndpoint(endpoint)) return "gone";
  try {
    // web-push uses https.request directly, without redirect following.
    await sendNotification({ endpoint, keys: { p256dh, auth } }, "update", {
      TTL: 600,
      timeout: 5000,
      vapidDetails: {
        subject: "mailto:haatloop@gmail.com",
        publicKey,
        privateKey: process.env.VAPID_PRIVATE_KEY!,
      },
    });
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number })?.statusCode;
    return status === 404 || status === 410 ? "gone" : "retry";
  }
}
export async function POST(request: Request) {
  const publicKey = pushKey();
  const worker = process.env.PUSH_CRON_SECRET;
  if (!worker || !publicKey) return new Response(null, { status: 503 });
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + worker);
  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return new Response(null, { status: 401 });
  try {
    const db = accountClient();
    const { data, error } = await db.rpc("claim_push", { worker });
    if (error) throw Error();
    const outcomes = await Promise.all(
      ((data ?? []) as Job[]).map(async (job) => {
        const result = await deliver(job, publicKey);
        const saved = await db.rpc("finish_push", {
          worker,
          job: job.id,
          result,
        });
        if (saved.error) throw Error();
        return result;
      }),
    );
    return Response.json({
      claimed: outcomes.length,
      sent: outcomes.filter((r) => r === "sent").length,
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
