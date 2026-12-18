# SeatSense MVP plan

Goal: the five features on nexlsolutions.com/work/seatsense working end to end on local servers, pixel-matched to the page's screens.

| Ticket | What | Screen |
|---|---|---|
| SS-1 | Repo skeleton, CI, brand shell (nav, fonts, tokens) | all |
| SS-2 | Data model, seed venue + events, seat inventory with holds that can never double-sell | - |
| SS-3 | AI discover: plain-language search, filter chips, match score | 01-ai-discover |
| SS-4 | Seat map: best seats together for the group, reasons, timed hold | 02-seat-map |
| SS-5 | Checkout and mobile tickets: QR, gate/block/seat details, send to friends, wallet | 03-mobile-ticket |
| SS-6 | Split the bill: pay-your-share links, seats held while friends pay, nudges | 05-split-payment |
| SS-7 | Organiser dashboard: sales since launch, by block, fan searches, slow-block suggestion | 04-organiser-sales |
| SS-8 | End-to-end tests of the whole flow | - |

Stack: Turborepo, Next.js (App Router), Tailwind 4, Prisma + Postgres, FastAPI + Claude for query understanding.
Payments (Stripe or local gateway), WhatsApp Business and Apple/Google Wallet need accounts: built behind adapters with a sandbox stub until Muhammad provides them.
