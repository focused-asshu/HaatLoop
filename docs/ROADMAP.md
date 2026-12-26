# Roadmap

## Phase 0 — complete

Repository foundation and quality gates retained. Phase 1A updates the inventory documentation and adds a CI timeout.

## Phase 1A — complete

Original brand, semantic design system, shared shell and homepage. Accessible in-page navigation, journey tabs, demo search/category/sort/reset, and native FAQ. See PROJECT_STATUS for measured verification and limitations.

## Phase 1B — public prototype

The four public routes share navigation and the original visual system. Buyer and vendor timelines, the listing illustration, search, category filters, price and pickup sorting, reset and accessible demo details are implemented. See PROJECT_STATUS for local verification and limitations.

The preview now covers both **reserve and pick up** and **home delivery**. Listings show sample times and delivery fees. Visitors can sort by pickup deadline or delivery start and compare the two options in listing details. Neither creates a reservation.

## Phase 2 — validate both options before building live orders

**Current milestone — accounts and field preparation.** [Buyer authentication, vendor applications and review](ACCOUNTS.md) are ready for local rehearsal. The staff dashboard is implemented. Hosted database checks passed. Email confirmation and first reviewer enrolment remain open. Start with the [interview guide](RESEARCH.md) and [pilot runbook](PILOT.md). No customer interviews or trials have been recorded yet.

- Interview buyers and vendors in a local Indian market. Test stall collection and delivery with manual trials. Compare the total price, time saved, vendor effort and whether a sale would otherwise have been lost.
- Agree on delivery coverage, capacity, responsibility for transport, fees, payment, handling standards and responses to missed pickups or failed deliveries. Decide who needs address access and when to delete it.
- After founder review, build vendor permissions, dated listings, method-specific cutoffs and one stock record shared by both options. Check permissions and capacity on the server. Make holds, expiry, cancellation and completion safe to retry.
- Test simultaneous requests for the last unit, stale fees, closed windows, unauthorised address access and dispatch racing cancellation before any live trial.

## Phase 3 — pilot pickup and delivery

The vendor preparation queue now separates pickup and delivery requests and sorts by requested handoff time. Scheduling remains subject to vendor confirmation.

- **Stall pickup.** Buyers reserve a quantity and see pickup instructions. Vendors confirm collection and record missed pickups. Buyers pay the vendor directly.
- **Home delivery.** Show eligibility, estimated arrival, fee and total before confirmation. Request an address only for delivery. Track handover, dispatch, receipt and exceptions. Keep in-transit produce out of available stock.
- **Vendor view.** Separate preparation tasks by method and time while showing the same remaining inventory. Add reporting and support for both methods.

## Phase 4 — evaluate before expanding

Measure completion, cancellations, no-shows, delivery failures, repeat use, buyer cost and incremental vendor earnings by method. Review food handling, privacy and delivery economics before expanding to another market. These are proposed milestones with no launch dates or measured outcomes.
