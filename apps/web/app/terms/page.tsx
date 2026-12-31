import type { Metadata } from "next";
import { LEGAL, LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Terms of use · SeatSense" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>These terms are an agreement between you and {LEGAL.company} for using SeatSense. By creating an account or buying tickets, you agree to them.</p>

      <h2>What SeatSense does</h2>
      <p>
        SeatSense lets event organisers sell seats and lets fans find, hold and buy them. The organiser runs the event and sets the prices, the seating plan and the entry rules. We provide the booking service.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give your real name and an email you can read. You&apos;re responsible for keeping your password safe.</li>
        <li>You must be at least 13, and old enough to make a purchase where you live.</li>
        <li>Don&apos;t use bots or scripts to hold or buy seats, and don&apos;t buy tickets to resell them above face value.</li>
      </ul>

      <h2>Holds, prices and payment</h2>
      <ul>
        <li>A hold keeps seats for you for a few minutes while you pay. When the time runs out, the seats go back on sale.</li>
        <li>The price you see at checkout, including any fee, is the price you pay. Card payments are processed by Stripe.</li>
        <li>When a group splits the bill, the seats are only booked once everyone has paid in time. If the time runs out, anyone who already paid gets their money back.</li>
      </ul>

      <h2>Tickets</h2>
      <p>Each ticket has a QR code that works once at the door. Keep it to yourself: whoever shows it first gets in.</p>

      <h2>Changes, cancellations and refunds</h2>
      <ul>
        <li>If an organiser changes the time or entry gate, we email ticket holders.</li>
        <li>If an organiser cancels an event, your tickets stop working and you get a full refund to the card you paid with.</li>
        <li>Otherwise, tickets can&apos;t be refunded unless the organiser agrees. Ask the organiser through <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.</li>
      </ul>

      <h2>Limits</h2>
      <p>
        We work hard to keep SeatSense running and accurate, but we can&apos;t promise it will never be unavailable. We aren&apos;t responsible for the event itself, which is the organiser&apos;s.
        To the extent the law allows, our liability to you is limited to what you paid us for the booking in question.
      </p>

      <h2>Closing your account</h2>
      <p>You can close your account at any time from your account page. We may close accounts that break these terms, and we&apos;ll tell you why.</p>

      <h2>Changes and contact</h2>
      <p>
        If we change these terms in a way that matters, we&apos;ll email account holders before it takes effect. Questions: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
      </p>
    </LegalPage>
  );
}
