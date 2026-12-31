import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@seatsense/core"],
  serverExternalPackages: ["pg"],
  poweredByHeader: false,
  // Pass images read at request time by the Apple Wallet route (SS-23).
  outputFileTracingIncludes: { "/api/wallet/apple/[code]": ["./wallet/**"] },
  // Market settings, read by shared formatting code on both server and client.
  env: {
    APP_TIMEZONE: process.env["APP_TIMEZONE"] || "America/New_York",
    APP_CURRENCY: process.env["APP_CURRENCY"] || "USD",
    APP_CITY: process.env["APP_CITY"] || "New York",
    APP_PHONE_COUNTRY: process.env["APP_PHONE_COUNTRY"] || "1",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
