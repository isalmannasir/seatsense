import type { Metadata } from "next";
import { LEGAL, LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy policy · SeatSense" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        SeatSense is run by {LEGAL.company} (&ldquo;we&rdquo;). This page says what we collect when you use SeatSense, why, who else sees it, and how to get a copy or have it removed.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>Your account: name, email address, phone number if you add one, and a scrambled copy of your password (we can&apos;t read it).</li>
        <li>Your bookings: the events, seats and prices you hold and buy, your tickets, and when they were scanned at the door.</li>
        <li>Split bills: the names and phone numbers you enter for friends, so we can show them their share and you can text them the link.</li>
        <li>Searches: what you type into the seat search. We store the search words without your name, to see what people look for.</li>
        <li>A sign-in cookie that keeps you signed in. We don&apos;t use advertising or tracking cookies.</li>
      </ul>

      <h2>Payments</h2>
      <p>
        Card payments are taken by Stripe on Stripe&apos;s own page. Your card number never reaches our servers. Stripe tells us whether a payment worked and gives us a payment reference so we can issue refunds.
        See <a href="https://stripe.com/privacy">Stripe&apos;s privacy policy</a>.
      </p>

      <h2>Who else sees it</h2>
      <ul>
        <li>The organiser of an event sees the name on each ticket, your email (to contact you about changes or cancellations) and what you paid.</li>
        <li>Service providers that run SeatSense for us: Vercel (hosting), Neon (database), Stripe (payments), Resend (email), Twilio (text reminders, only if switched on) and Anthropic (the AI that reads your seat search; it receives the search words, not your account details).</li>
        <li>Anyone the law requires us to tell, such as a court order.</li>
      </ul>
      <p>We don&apos;t sell your personal information or share it for advertising.</p>

      <h2>How long we keep it</h2>
      <p>
        We keep your account until you close it. Orders are kept for seven years after the event, because tax and payment rules require a sales record; when you close your account, your name, email and phone are removed from them.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Download a copy of your data at any time from <a href="/account">your account</a>.</li>
        <li>Close your account from the same page. If you have tickets for an upcoming event or a refund on its way, you can close it once that&apos;s done.</li>
        <li>Ask us anything, or ask us to correct something, at <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>. We reply within 30 days.</li>
      </ul>
      <p>These rights apply wherever you live, including under California law. We won&apos;t treat you differently for using them.</p>

      <h2>Children</h2>
      <p>SeatSense isn&apos;t meant for children under 13, and we don&apos;t knowingly collect their information.</p>

      <h2>Changes</h2>
      <p>If we change this policy in a way that matters, we&apos;ll email account holders before it takes effect.</p>
    </LegalPage>
  );
}
