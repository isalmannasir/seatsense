# SeatSense mobile app (Expo)

Fans sign in, see their tickets with the gate QR code (and Apple or Google Wallet buttons once those are connected), and
browse or search events. Booking, sending tickets and account settings open the website, so seat picking and checkout
stay in one place.

- Expo SDK 58, Expo Router (`src/app`), session token in the phone's secure storage (`expo-secure-store`).
- Talks to the website's mobile API (`apps/web/app/api/mobile`) with `Authorization: Bearer <token>`.
- `EXPO_PUBLIC_API_URL` picks the server. Default `https://seatsense.nexlsolutions.com`. For a local server on the same
  Wi-Fi: `EXPO_PUBLIC_API_URL=http://<your computer's IP>:3000 pnpm start`, then open it in Expo Go.

## Commands

- `pnpm --filter @seatsense/mobile start` runs the dev server (scan the QR code with Expo Go).
- `pnpm --filter @seatsense/mobile typecheck` and `test` (API client and QR drawing).
- `pnpm --filter @seatsense/mobile bundle` checks the Android JavaScript bundle builds, without a phone.

## Store release (needs Muhammad)

App store builds use Expo's build service (`npx eas-cli@latest build`), which needs an Expo account, an Apple Developer
membership (paid yearly) and a Google Play developer account (one-off fee). Bundle id `com.nexlsolutions.seatsense`.
Nothing is submitted to a store without Muhammad's yes.
