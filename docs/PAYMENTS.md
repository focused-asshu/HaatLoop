# Phase 3 payment rollout

Cash or direct payment at handoff remains the default. A buyer can start Razorpay only for a ready pickup or dispatched delivery worth at least ₹1. Links last 30 minutes. The amount comes from the stored receipt. The return URL does not confirm payment.

## Activation

1. Use a dedicated preview Supabase project with the migrations applied. Never use test payments against production orders.
2. Set server-only Vercel variables in Preview. Use HAATLOOP_PAYMENTS=razorpay, RAZORPAY_KEY_ID (rzp_test_ prefix), RAZORPAY_KEY_SECRET, SUPABASE_SECRET_KEY for that same project, and a separate RAZORPAY_WEBHOOK_SECRET. Redeploy.
3. In Razorpay test mode point payment_link.paid, payment_link.expired and payment_link.cancelled at the accessible preview /api/payments endpoint with the same webhook secret. Use a stable preview domain. Configure an explicit return URL for preview if testing navigation, since the default site URL is production.
4. Verify pickup and delivery, rejected signatures, retries, duplicate events, abandoned checkout and expiry. Confirm the vendor cannot complete a processing order and that paid orders show no money due. Check the merchant dashboard against order UUIDs.
5. Before production, agree vendor settlement and refund procedures and verify merchant activation. Repeat configuration with separate live keys (rzp_live_ prefix), production database and https://haatloop.vercel.app/api/payments. Redeploy. Automated split payouts and refunds are outside this release.

## Troubleshooting

Check or resume payment fetches the provider record. Expired or cancelled unpaid links revert to direct payment only. If a provider request times out before a link is stored, retry from the buyer account using the same order. A processing order stays locked if provider state is uncertain. Escalate unresolved cases for manual reconciliation by reference ID before accepting any cash. Keep webhooks running until all processing orders have settled.
