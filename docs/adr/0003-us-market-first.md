# 0003: Launch in the US first

Status: accepted (Muhammad, 24 Dec 2026)

## Decision
SeatSense launches in the US first. Money is stored in cents and shown in dollars (`APP_CURRENCY`, default USD).
Times use an IANA time zone with daylight saving (`APP_TIMEZONE`, default America/New_York); the launch city is
`APP_CITY` (placeholder New York). Split-the-bill reminders go by text message, not WhatsApp.

## Consequences
- Prices keep their numbers: a 4500 Gold seat is now $45.00, so pricing, fee and discount logic is unchanged.
- Reminders work today without any account: the booker sends `sms:` links from their own phone. Automatic texts
  switch on when Twilio is connected (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGING_SERVICE_SID`);
  US carriers require A2P 10DLC registration first. The UI only says a text was sent when one was queued.
- Texts go out right after the request with Next's `after()`, so no cron is needed on Vercel's free plan.
- Payments move to Stripe (separate ticket). Expired splits mark paid shares `REFUND_DUE` for the refund step.
- Seat-pick reasons use feet and US spelling ("center block").
