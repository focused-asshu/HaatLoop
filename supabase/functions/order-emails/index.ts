declare const Deno: {
  env: { get: (key: string) => string | undefined };
  serve: (handler: (req: Request) => Promise<Response>) => void;
};
type Job = {
  id: string;
  order_id: string;
  email: string;
  message: string;
  vendor: boolean;
  attempts: number;
  created_at: string;
};
export function render(job: Job) {
  const ref = job.order_id.slice(0, 8);
  const link =
    "https://haatloop.vercel.app/" +
    (job.vendor ? "vendor/" : "") +
    "orders" +
    (/completed|cancelled|expired|declined/i.test(job.message)
      ? "?view=history"
      : "");
  const message = job.message
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const date =
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(job.created_at)) + " IST";
  return {
    sender: { name: "HaatLoop", email: "haatloop@gmail.com" },
    to: [{ email: job.email }],
    subject: "HaatLoop · Order #" + ref + " update",
    headers: { idempotencyKey: job.id },
    textContent: job.message + "\n" + date + "\nView orders: " + link,
    htmlContent: `<div style="background:#f7f4ea;padding:24px;font:16px/1.55 Arial;color:#164b35"><div style="max-width:520px;margin:auto;background:white;border-radius:18px;overflow:hidden"><div style="background:#164b35;color:white;padding:22px;font-size:25px;font-weight:bold">HaatLoop<span style="color:#f6ba49">.</span></div><div style="padding:24px"><small>ORDER #${ref} · ${date}</small><h1 style="font:28px Georgia">${message}</h1><a href="${link}" style="display:inline-block;padding:13px 20px;background:#f6ba49;color:#164b35;text-decoration:none;border-radius:10px;font-weight:bold">View ${job.vendor ? "stall" : "my"} orders</a><p>Sign in to see the latest status and report any issues.</p></div></div></div>`,
  };
}
export async function worker(req: Request) {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  async function rpc(name: string, body: object) {
    const r = await fetch(
      Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/" + name,
      {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!r.ok) throw Error("RPC failed");
    return r.json();
  }
  const token = req.headers.get("x-worker-token");
  if (req.method !== "POST" || !token || !/^[a-f0-9]{64}$/.test(token))
    return new Response(null, { status: 403 });
  try {
    if (!(await rpc("consume_mail_tick", { tick: token })))
      return new Response(null, { status: 403 });
    const api = Deno.env.get("BREVO_API_KEY");
    if (!api) return Response.json({ configured: false });
    const jobs: Job[] = await rpc("claim_order_emails", {});
    let sent = 0;
    for (const job of jobs) {
      let delivered = false;
      try {
        const result = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: { "api-key": api, "Content-Type": "application/json" },
          body: JSON.stringify(render(job)),
          signal: AbortSignal.timeout(5500),
        });
        delivered = result.ok;
        await result.body?.cancel();
      } catch {
        /* Lease and retry policy handle transient failures. */
      }
      if (
        (await rpc("finish_order_email", {
          event_id: job.id,
          attempt: job.attempts,
          delivered,
        })) &&
        delivered
      )
        sent++;
    }
    return Response.json({ configured: true, sent, claimed: jobs.length });
  } catch {
    return new Response(null, { status: 503 });
  }
}
if (typeof Deno !== "undefined") Deno.serve(worker);
