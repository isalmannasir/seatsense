import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  metadataBase: new URL(process.env["PUBLIC_BASE_URL"] || "http://localhost:3000"),
  title: "SeatSense: describe the night, get the seats",
  description: "Describe the night you want, and SeatSense finds the event and the best seats for your group.",
};

export const viewport = { themeColor: "#08070c" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
