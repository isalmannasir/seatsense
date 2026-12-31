# 0005: Card payments with Stripe Checkout

Status: accepted (31 Dec 2026)

## Context
SeatSense launches in the US (ADR 0003). Fans must pay by card before going live. How organisers get paid (SeatSense
collects and pays them by hand, or Stripe Connect pays them directly) is still Muhammad's decision.

## Decision
- Stripe Checkout (hosted page) through the official `stripe` Node library, version 23.4.0, API version 2026-12-16.
  Card details never touch our servers.
- SeatSense's own Stripe account takes the payment. Both payout options keep this flow; Connect would only add
  `payment_intent_data.transfer_data` later.
- Stripe requires a Checkout Session to stay open at least 30 minutes, longer than our 10-minute hold. When the fan
  starts paying, the hold is extended to 35 minutes and the session expires after 31, so seats can't be sold twice.
- An order is `AWAITING_PAYMENT` until Stripe confirms. Tickets are issued once, by the webhook or by the return page
  (whichever comes first), under a row lock. Each webhook event id is stored, so redeliveries do nothing.
- A payment that lands after the event was cancelled, or after the seats were released, is marked `REFUND_DUE`.
- Without `STRIPE_SECRET_KEY` the app stays in test mode, as before.
- Split bills (SS-17c): each person, the booker included, pays their own share on its own Checkout Session. The split keeps its 15-minute limit; when it runs out, open share sessions are expired and paid shares are refunded at once.

## Consequences
Needs a Stripe account, its keys and a webhook (docs/deploy.md). Tests use a stand-in Stripe server
(`packages/core/src/testing/stripe-stand-in.ts`) that speaks the same HTTP and signs webhooks like Stripe.
