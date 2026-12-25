# Architecture

Next.js App Router, React, strict TypeScript and Tailwind CSS. All four routes are prerendered. Server Components compose the shared SiteShell, active navigation, route metadata and editorial content. Client state handles mobile navigation, journey tabs, discovery and the native details dialog.

## Responsibilities

| Directory               | Responsibility                                               |
| ----------------------- | ------------------------------------------------------------ |
| `src/app`               | Four public routes, layout, metadata and 404 handling        |
| `src/components/ui`     | Reserved for future reusable presentation primitives         |
| `src/components/layout` | Header, mobile navigation and footer                         |
| `src/features`          | Demo marketplace preview and pure fixture filtering          |
| `src/lib`               | Shared logic and utilities; exported INR formatter           |
| `src/config`            | Site metadata and route navigation                           |
| `src/types`             | Future genuinely shared types                                |
| `tests/unit`            | Utility, fixture, navigation and component interaction tests |
| `tests/e2e`             | Chromium behavior, responsive and axe tests                  |
| `public`                | Shared produce SVG sprite                                    |
| `docs`                  | Hypotheses, constraints, decisions, verification             |

Empty directories are tracked with `.gitkeep`; they contain no speculative implementations. Business logic never belongs in components. Avoid shared abstractions until actual reuse is established.

## Conceptual domain model — documentation only

| Entity              | Proposed key fields                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vendor              | id, owner_user_id, display_name, pickup_location, pickup_instructions, created_at                                                                                                                                   |
| Listing             | id, vendor_id, produce_name, unit, quantity_total, price_paise_per_unit, pickup_start, pickup_end, delivery_enabled, delivery_cutoff, delivery_start, delivery_end, delivery_fee_paise, status, version, created_at |
| Buyer               | id, user_id, minimal display/contact details only if necessary, created_at                                                                                                                                          |
| Reservation         | id, listing_id, buyer_id, quantity, unit_price_paise_snapshot, method, window_snapshot, fee_paise_snapshot, status, expires_at, idempotency_key, created_at, completed_at                                           |
| Transaction outcome | id, reservation_id (unique), recorded_by, fulfilment_outcome, recorded_at; external payment remains unverified unless a future evidence policy defines otherwise                                                    |

Amounts use integer paise. Quantity precision, permitted units, location precision, retention periods, and outcome taxonomy require later decisions. Transaction outcome is a record of an observed/attested result, not a payment processor record.

## Inventory model — supersedes Phase 0, documentation only

Stored listing statuses: **draft, active, withdrawn**. Each method closes at its own booking cutoff. A listing expires when all enabled methods have closed. An accepted delivery may arrive after the pickup window closes. sold_out is derived from available = 0; it is not a stored terminal state and does not necessarily mean that every unit has reached a buyer.

- A listing stores quantity_total.
- quantity_held is the sum of quantities in active reserved reservations.
- quantity_sold is the sum of completed reservation quantities.
- available = quantity_total − quantity_held − quantity_sold.
- Before dispatch, cancellation, expiry or a missed pickup releases the hold once. This cannot reopen a withdrawn listing or extend either cutoff.
- Reservation: reserved → completed | cancelled | expired | no_show. All destination states are terminal.
- Completion atomically moves quantity from held to sold, leaving availability unchanged. Completion is idempotent and cannot occur twice.
- Invariant: 0 ≤ held + sold ≤ total at all times. All quantity changes are atomic; all transitions are validated and authorized server-side.

Pickup and delivery compete for the same stock. A reservation holds one method and its dated window. Check service area, capacity and fee before committing delivery. A separate, access-controlled delivery record would hold the minimum necessary address and dispatch details. Never expose an address in listings or logs. Pickup needs no buyer address.

Dispatch keeps the reservation held. After dispatch, block automatic expiry, cancellation and no-show release. Only confirmed receipt completes delivery. Review failures before releasing stock and withdraw unsuitable units from the sellable total in the same transaction. Define who can confirm receipt, handle returns and resolve disputes before rollout.

Expiry workers, dispatch and completion must share guarded transactions. A hold is released once, even on retries; a stale client cannot complete a released reservation. Listing withdrawal, draft cleanup, fractional unit precision, and the exact boundary between expired and no_show still need operating policies. This phase implements no inventory engine.

## Phase 1B presentation boundaries

- src/components/brand: original SVG mark, basket/awning and seven produce illustrations.
- src/components/layout: header, mobile menu and footer; nav destinations are centralized in src/config/site.ts.
- src/components/sections: meaningful homepage sections; FAQ uses native details and needs no custom client component.
- src/features/marketplace-preview: typed invented fixtures, pure filter/search/sort function, and interactive presentation. Values never represent availability or observed prices. Same-day HH:mm values sort lexically; this is deliberately not a production date/time model.
- src/styles: foundation tokens, shell, hero, journeys, preview, content and responsive styles, imported by the small app stylesheet.
- src/app contains /, /how-it-works, /for-vendors, /marketplace, the custom 404 and metadata endpoints. The sitemap follows navigation.

The server wrapper in preview.tsx passes the read-only result of getDemoListings() in source.ts to PreviewBrowser. The static vendor example uses the same source. All eight examples show Demo and Demo stall. Literal case-insensitive search intersects with category. Sorting works on a copy by pickup end, estimated delivery start or integer paise per unit in either direction. A bunch and a kilogram are distinct units. The dialog compares pickup with an illustrative per-order delivery fee and window. This local choice resets on close. Clear preserves filters while reset restores the default order and focuses search.

For future integration, keep demo fixtures separate. Introduce a validated public listing contract at the server boundary before connecting persisted data. Replace sample times with dated, zone-aware windows and define location privacy, permitted units and quantity precision. Keep authorization and stock changes on the server. DemoListing deliberately requires demo: true.

## Future Supabase strategy — not implemented

[Phase 2](ACCOUNTS.md) uses Supabase Auth and Postgres for hosted accounts and SQLite for isolated local testing. Server actions validate inputs and read HTTP-only cookies. The proxy refreshes Supabase sessions on account routes. Application ownership comes from the authenticated identity. Storage is deferred. Define version-controlled migrations, ownership relationships, and deny-by-default row-level security before exposing tables. Test policies with multiple users and unauthorized requests. Backend integrations and secrets must remain server-side where appropriate; never place a service-role key in browser code.

Required later controls:

- Atomic stock reservation and quantity conservation in a database transaction; define available, held, collected, and released quantities explicitly. Never implement stock changes as client read-then-write.
- Concurrency-safe requests using row locks or guarded atomic updates, database constraints, and race tests.
- Idempotent operations with durable request keys and repeatable results; reservation expiry must safely release stock once.
- Double-completion prevention via guarded state transitions and a unique reservation outcome.
- Vendor-controlled price changes with authorization and a reservation price snapshot; define how existing reservations are protected.
- Unsafe-produce reporting with an operational review policy and controlled access.
- Audit trail for stock changes, actor, timestamps, state transitions, and outcomes, with minimal sensitive data.
- Server-side validation and authorization for every mutation; never trust client-supplied ownership or status.
- Safe image uploads: ownership checks, size/type limits, file-content validation, safe object names, and controlled serving/access policies.
- Collect minimal personal data; decide consent, retention, deletion, contact visibility, and location precision before collection.

No Supabase dependency, schema, credentials, auth flow, or backend code is included in Phase 1A.
