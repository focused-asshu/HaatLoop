# Phase 2 accounts and vendor applications

## Email deployment

In Supabase Authentication → Emails → Templates, paste the raw HTML from supabase/templates/confirmation.html into Confirm signup and recovery.html into Reset password. Use each title as its subject. Test a fresh reset message for a numeric code before enabling HAATLOOP_RECOVERY=otp in production. Leave SMTP on its verified sender.

Order notifications use a separate Brevo API key stored only in Supabase Edge Function Secrets as BREVO_API_KEY. Deploy supabase/functions/order-emails/index.ts with gateway JWT verification disabled because it validates a short-lived, single-use scheduler token before any work. Run supabase/schedule-order-emails.sql once after applying the outbox migration. This project's schedule is already installed. Never put the API key into the client, SQL or the repository.

New events for confirmed accounts are eligible for up to one hour. The worker leases ten events per batch and retries up to five times. A successful API response means Brevo accepted the message. Delivery still requires inbox verification. Dispute text, addresses and phone numbers stay out of email. To pause, disable the haatloop-order-emails job in Supabase Cron.

Accounts are disabled by default. An application alone cannot publish stock. Demo items cannot be ordered.

## Local rehearsal

Use Node 24 and npm ci. Set `HAATLOOP_AUTH=local` in .env.local and run `npm run dev -- --hostname 127.0.0.1`. Visit [Create account](http://127.0.0.1:3000/account?mode=signup). Use fictional details and a unique test password of 10–128 characters. Keep the server bound to loopback. The host check alone cannot prevent access via a forwarding proxy. Local mode is disabled on Vercel.

SQLite stores accounts, hashed passwords, session digests and applications in the ignored .haatloop/local.sqlite file. Local sessions expire after seven days. The local login attempt limit is five failures per email per 15 minutes. Signing out removes the current session.

Go to My account → Apply as a vendor. Enter stall and market details, a six-digit PIN, a ten-digit Indian mobile number, one or both fulfilment methods and consent to review. A second login with the same account shows the saved status. Each account can apply once.

## Review fictional applications

Run these commands from the project root in PowerShell. The standalone review tool reads shell variables. Match the app's HAATLOOP_DB_PATH if you use a custom database.

```powershell
$env:HAATLOOP_AUTH = "local"
npm run vendors:review -- list
```

Check the stall and market, then copy the owner ID. Replace OWNER_ID in either `npm run vendors:review -- approve OWNER_ID` or `npm run vendors:review -- reject OWNER_ID`. Only pending records can change. Refresh My account to see the decision. No listing goes live. Anyone with local database access can act as reviewer, so keep this workflow on a trusted development machine.

Sign up a separate local staff account, then run `npm run vendors:review -- grant staff@example.invalid` with its actual email in the same local environment. Reload My account and select Review vendor applications. Use `revoke` instead of `grant` to remove access. Reviewers cannot act on their own submissions. Dashboard decisions record reviewer, time and outcome. Direct local CLI decisions bypass that dashboard log.

## Hosted staging setup

The HaatLoop project already has all six migrations. Skip SQL installation on that project. The following setup applies to a fresh environment. Supabase flags the authenticated reviewer functions because they run with elevated privileges. Keep their explicit membership checks and restricted grants. Private tables intentionally have no client policies.

1. In an isolated Supabase project apply all SQL files in [migrations](../supabase/migrations) once in filename order. Enable email and password authentication and email confirmation, disable anonymous sign-ins and set the Site URL to the HTTPS staging account page. After confirmation, sign in again.
2. Configure server environment variables from .env.example. Use `HAATLOOP_AUTH=supabase`, an HTTPS `SUPABASE_URL` and the project's `SUPABASE_PUBLISHABLE_KEY` beginning with sb_publishable_. No service key is needed. Restart the app. Local records are separate.
3. With test identities verify confirmation delivery, session refresh, logout, duplicate submission and cross-account isolation. A trusted database operator grants access by inserting a verified staff account UUID into private.reviewers(user_id). Remove the row to revoke. Review through /admin and verify private.vendor_review_log. Reload the applicant's page to see the decision. Approval grants no listing permissions yet.

Before taking real submissions, verify the hosted flow, recovery and reviewer operations, and agree on privacy notice, contact, retention and deletion procedures.

## Hosted password recovery

Only enable recovery after configuring the [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates). In Authentication → Emails, edit **Reset Password**. Replace the default reset link with the one-time code `{{ .Token }}`. Leave the signup confirmation template unchanged. For example, use this body.

```html
<p>Enter this code on HaatLoop’s password reset page.</p>
<p><strong>{{ .Token }}</strong></p>
<p>Never share this code. If you did not request a reset, ignore this email.</p>
```

Set `HAATLOOP_RECOVERY=otp` alongside the Supabase settings, then restart or redeploy. SQLite accounts cannot request reset emails. To disable recovery, remove the flag and redeploy.

Use a dedicated test account at `/account/recover`. Check that the delivered email shows a code, that an invalid code leaves the password unchanged and that a valid reset allows a new sign-in at `/account`. Confirm the old password and used code both fail. Keep codes and passwords out of logs and screenshots.

## Verification

With hosted staging configured, run `npm run test:hosted` to check that anonymous callers cannot read the application table or invoke reviewer reads. The check expects the default hosted Supabase domain and SQL permission errors. A missing endpoint or invalid key fails the check. It does not create accounts or submit decisions. Verify signed-in access separately.

`npm run test:db` exercises in-memory SQLite and runs the migration in embedded PostgreSQL with simulated Supabase roles and identity claims. It does not contact a hosted project. `npm run test:e2e` uses a separate local database after a production build.

## Inventory and stall profiles

After approval, open My account and follow the dashboard link to /vendor. Add stock by kilogram, piece or bunch. Prices are stored in paise. Pausing an item keeps its quantity. Removing an item requires confirmation. Reload before retrying a conflicting edit.

Apply the vendor inventory migration after vendor review. The server and database check ownership and approval. Run `npm run test:db` for local checks and `npm run test:hosted` for anonymous access checks. Apply the marketplace migration before orders. Existing items start private. Under Manage stall, set hours, description and fulfilment methods. Open the stall and publish individual items to show active stock with positive quantities. Closing the stall hides all items without changing their publication settings. Hours are descriptive only. The marketplace shows the latest 30 eligible products on refresh and falls back to labeled demos when empty or unavailable. Photos accept JPEG, PNG or WebP up to 900 KB and 24 megapixels. The app removes metadata and stores a JPEG up to 360 pixels on its longest side.

## Orders

The cart stores item details and a request ID in this browser. Only signed-in buyers can submit. A cart accepts up to 30 products from one stall. The server checks prices and stock, then reserves quantities atomically. Duplicate submissions with the same buyer and request ID return the original order.

At /cart select a requested time in India between one hour and seven days ahead. Enter a mobile number and, for delivery, an address. These details are shared with the stall. Vendors review the time and delivery location manually at /vendor/orders. Customers refresh /orders for updates. Pending orders expire after 30 minutes. The buyer can cancel a pending request and the vendor can decline it. After confirmation, either party can cancel until pickup is ready or delivery is dispatched. Cancellation, expiry and rejection release stock exactly once. Mark pickup ready or delivery dispatched, then complete after handoff and payment. No online payment, delivery dispatch integration or GPS tracking is provided.

## Operations

For a fresh hosted setup, run supabase/schedule-expiry.sql as the database owner after all migrations. The named cron job runs every minute and releases up to 200 overdue holds per run. Check cron.job_run_details for failures. Expired requests cannot be accepted while a sweep is pending. Local SQLite checks on access.

Open /notifications for in-app updates and mark them read. Refresh for new messages. There are no automatic email or push alerts. In My orders or Stall orders, open an active or past order to report an issue. Each participant can file once per order. Reports and reviewer responses are visible to both sides. Never include payment credentials. An independent reviewer can resolve or dismiss the issue at /admin with a written explanation. This records a decision without changing fulfilment or moving money.
