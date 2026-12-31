// Browser-safe phone helpers. An sms: link opens the fan's own Messages app with the text typed in,
// so friends get pay links today without an SMS provider account.

/** E.164 digits with a leading +, e.g. "(212) 555-0100" -> "+12125550100". Null if it can't be a phone number. */
export function e164(phone: string | null | undefined, countryCode = "1"): string | null {
  if (!phone) return null;
  const raw = phone.trim();
  let d = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) {
    // already international
  } else if (d.startsWith("00")) d = d.slice(2);
  else if (countryCode === "1" && d.length === 10) d = "1" + d;
  else if (d.startsWith("0")) d = countryCode + d.slice(1);
  return d.length >= 8 && d.length <= 15 ? `+${d}` : null;
}

/** sms:+1...?&body=... (works on iOS and Android). Without a number, the phone asks who to send it to. */
export function smsLink(phone: string | null | undefined, text: string, countryCode?: string): string {
  return `sms:${e164(phone, countryCode) ?? ""}?&body=${encodeURIComponent(text)}`;
}
