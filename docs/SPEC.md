# SeatSense: product handover spec

AI ticketing & booking · Web, iOS and Android, plus organiser dashboard

> Describe the night you want, and SeatSense finds the event and the best seats for your group.

| | |
|---|---|
| Website page | https://nexlsolutions.com/work/seatsense |
| Brand colour and font | #DB2777, Space Grotesk 700 (logo files in `brand/`) |
| Estimated size | Large: about 12 to 20 weeks for a first paying-customer MVP with a small team |
| Build order in this pack | 10 of 12 |

## 1. Problem

Ticket sites make people filter by category, date and price, then hunt for seats that sit together and fit the budget, and groups often give up. SeatSense is our ticketing app where you describe the night you want, it finds the event and the best seats for your group, and friends can split the bill before the seats are released.

| Before | After |
|---|---|
| Filters for category, date and price | Just describe the night you want |
| Groups scattered across the venue | Seats together for the whole group |
| One person paying for everyone | Everyone pays their own share |
| Organisers guessing what fans want | Organisers see what fans ask for |

## 2. Users and roles

- Fan / buyer (web, iOS, Android)
- Organiser (dashboard)
- Venue gate staff (scanner)
- Platform admin

## 3. Features (what the website promises)

These five features are what the website shows and describes. Treat them as the product requirements. Each has a screen design in `screens/`.

### F1. AI discover: Describe the night, get the event.

People type what they want, like live music with friends this weekend under Rs 5,000, and SeatSense shows matching events with a match score.

Acceptance points:
- Plain-language search
- Match score on every event
- Filters it understood, shown as chips

Design reference: `screens/01-ai-discover.webp`

### F2. Seat map: The best seats for your group, explained.

A live seat map picks seats that sit together for the whole group, explains why they're good and holds them while you decide.

Acceptance points:
- Seats together for the whole group
- Reasons for every pick
- Seat holds with a timer

Design reference: `screens/02-seat-map.webp`

### F3. Mobile tickets: Tickets that just work at the gate.

Tickets live in the app with the gate, block and seats, a scannable code and one-tap wallet passes.

Acceptance points:
- Scannable tickets with seat details
- Add to Apple or Google Wallet
- Send tickets to friends

Design reference: `screens/03-mobile-ticket-stage.webp`

### F4. Split the bill: Everyone pays their share.

Friends pay for their own seat from a link. SeatSense holds the seats while payments come in and nudges anyone who hasn't paid.

Acceptance points:
- Pay-your-share links
- Seats held while payments arrive
- WhatsApp reminders

Design reference: `screens/05-split-payment-stage.webp`

### F5. Organiser dashboard: Organisers see what fans want.

Sales by block, revenue, group bookings and what fans ask the AI for, with suggestions like bundles for slow-selling blocks.

Acceptance points:
- Sales since launch and by block
- What fans search for
- Suggestions to fill slow blocks

Design reference: `screens/04-organiser-sales.webp`

## 4. MVP scope (build first)

- Event catalogue with venues, seat maps and price blocks
- Plain-language AI search with match score and parsed filter chips
- Seat map that picks seats together for a group, with timed holds
- Checkout and mobile tickets with QR code and wallet passes
- Split-the-bill payment links with seat holds and WhatsApp nudges
- Organiser dashboard: sales by block, revenue, top fan searches

## 5. After the MVP

- Gate scanning app
- Resale and transfer marketplace
- Dynamic bundles for slow blocks
- Seat-view photos

## 6. Core data model (starting point)

Organiser, Venue, SeatMap, Section, Block, Seat, Event, PriceTier, Hold, Order, Ticket, SplitPayment, PaymentShare, Customer, SearchQuery, Scan

Every table also gets `id`, `organisation_id` (multi-tenant), `created_at`, `updated_at`. Use the shared platform for users, roles, billing and audit (see the README).

## 7. Integrations and third parties

- Stripe or local gateway for payments and split links
- Apple Wallet and Google Wallet passes
- WhatsApp Business API
- Meilisearch or Postgres full-text for event search
- Claude API to turn queries into filters

## 8. AI design

Query understanding: Claude turns 'live music with friends this weekend under Rs 5,000' into structured filters, then ranking runs on normal search. Seat-pick reasons are generated from rule scores, not invented.

## 9. Tech stack

Stack shown on the website page (this is the stack the page tells visitors about):

| Layer | Tools |
|---|---|
| Product design | Figma, Framer Motion |
| Web app | React, Next.js, TypeScript, Tailwind CSS |
| Mobile app | React Native, Expo, Swift |
| AI search | Claude API, Python, Meilisearch |
| Seats & checkout | Node.js, Redis, PostgreSQL, Stripe |
| Messaging | WhatsApp API, Firebase Messaging |
| Cloud & monitoring | Cloudflare, Docker, Kubernetes, Grafana |

Recommended for the real build: the shared stack in the README, plus only the extra tools this product truly needs. Many tools above are optional; don't add a tool just because the page lists it.

## 10. Risks, compliance and open questions

- Seat inventory must never double-sell: holds and payments need strict locking (Redis + DB transactions)
- High traffic spikes at on-sale time
- Ticket fraud and QR copying

## 11. Success metrics

- Search to checkout conversion
- Group booking share
- Hold expiry rate
- Sell-through by block

## 12. Product answers already published (FAQs on the website)

The website already tells customers these things, so the product must match them.

**Is SeatSense a live product?**
Yes. SeatSense is a shipped product that we designed and built end to end. We can also build it for your events or venue.

**How does the AI pick seats?**
It looks at group size, budget and view, finds seats together, and explains the pick so people can choose something else if they like.

**What stops two people buying the same seat?**
Seats are held for a set time while someone checks out or while friends pay, and released automatically if the time runs out.

**Can friends pay separately?**
Yes. Each friend gets a link to pay their share, and the group sees who has paid.

**Will it cope when a big show goes on sale?**
The design uses a queue and a cache in front of the seat map so it stays fast during a rush.

**Can you build a ticketing platform for us?**
Yes. We'd start with discovery, seat maps and checkout for your venue, then add the rest. Book a call to plan it.
