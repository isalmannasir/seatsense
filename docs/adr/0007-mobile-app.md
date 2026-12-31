# 0007: Expo mobile app on the website's API

Status: accepted (31 Dec 2026)

## Context
Fans open tickets at the door on their phone. The stack calls for Expo for mobile. The website already does search,
seat picking, checkout, splits, transfers and refunds; doing all of that twice would double the work and the risk.

## Decision
- `apps/mobile`: Expo SDK 58 with Expo Router, in the same Turborepo. Versions come from Expo's
  `bundledNativeModules.json` for SDK 58, so the app runs in Expo Go without a custom build.
- The app does what fans need away from a computer: sign in, tickets with the gate QR (drawn locally from the signed
  payload with `qrcode` and `react-native-svg`), wallet buttons, and browse or search events. Booking and ticket
  management open the website in an in-app browser.
- Auth: `POST /api/mobile/session` returns the same session token the website keeps in a cookie, rate-limited like the
  sign-in page. The app keeps it in `expo-secure-store` and sends it as a bearer header. The API never sets cookies.

## Not done yet
Saving tickets for offline use at the gate (the wallet passes cover this once switched on), push notifications, and
in-app booking.
