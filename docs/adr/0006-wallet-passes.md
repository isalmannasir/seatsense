# 0006: Wallet passes without a wallet SDK

Status: accepted (31 Dec 2026)

## Context
Fans expect "Add to Apple Wallet" and "Add to Google Wallet" on a ticket. Both need accounts that don't exist yet
(an Apple Developer membership, a Google Wallet issuer), so the code must work now and switch on when they're set.

## Decision
- Apple: build the `.pkpass` ourselves in `packages/core/src/wallet.ts`: `pass.json`, images, `manifest.json` (SHA-1 of
  each file) and a detached PKCS#7 signature by the Pass Type ID certificate with Apple's WWDR intermediate
  ([Apple: Building a pass](https://developer.apple.com/documentation/walletpasses/building-a-pass)). The signature uses
  `node-forge` 1.7.0, the same approach as the widely used `passkit-generator` library, without its extra dependencies.
  The zip has no compression, which Wallet accepts.
- Google: a "Save to Google Wallet" link holding a JWT signed (RS256) with the service account key, with the event
  class and ticket object inline, so no Google API call is needed at request time
  ([Google: event tickets JWT](https://developers.google.com/wallet/tickets/events/use-cases/jwt)).
- The pass shows the same signed QR payload as the ticket page. Like `/t/<code>`, the ticket code is the bearer
  credential for the pass routes.
- Each wallet button shows only when all its settings are present (docs/deploy.md › Wallet passes).

## Not done yet
Pass updates (Apple web service, Google object PATCH) when an organiser moves the gate or cancels: the fan's pass keeps
the old details until then, while the ticket page and emails are always current.
