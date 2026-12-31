# 0004: Organisers create their own events

Status: accepted (built 25 Dec 2026, no new services)

- Organisers add an event from Organiser > New event: title, category, tags, cover, date and time in the launch
  city's time zone, doors and gate, a venue, and 1 to 4 price blocks by row (front rows first).
- A new venue is a seated hall of up to three blocks (left, center, right), 1 to 40 rows and seats per row,
  with back exits like the demo halls, so seat picks and their reasons work the same way.
- Publishing creates every EventSeat at once and puts the event on sale immediately. Editing, drafts, scheduled
  on-sale and custom seat maps (curves, aisles, standing areas) come later.
- Validation lives in `@seatsense/core` (`createEvent`, `createVenue`), so the form can't bypass it.
