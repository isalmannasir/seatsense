/**
 * Account emails (password reset) through Resend, the same provider SupportIQ uses.
 * https://resend.com/docs/api-reference/emails/send-email
 * Needs RESEND_API_KEY and EMAIL_DOMAIN (a domain verified in Resend, such as seatsense-mail.nexlsolutions.com).
 */
export const emailConnected = () => Boolean(process.env["RESEND_API_KEY"] && process.env["EMAIL_DOMAIN"]);

/** The site's own address for links in emails. Never taken from the request: a forged Host header would send someone's reset link to another site. */
export function appUrl(): string {
  const vercel = process.env["VERCEL_PROJECT_PRODUCTION_URL"];
  return (process.env["PUBLIC_BASE_URL"] ?? (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export type EmailContent = { heading: string; paragraphs: string[]; rows?: [string, string][]; button: { label: string; url: string }; note: string };

/** A simple branded email that reads well in dark and light mail apps, with a plain-text copy. */
export function renderEmail(c: EmailContent): { html: string; text: string } {
  const p = c.paragraphs.map((x) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#2b2533">${esc(x)}</p>`).join("");
  const rows = c.rows?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 14px;border-top:1px solid #ece8f2">${c.rows
        .map(([k, v]) => `<tr><td style="padding:9px 0;border-bottom:1px solid #ece8f2;font-size:14px;color:#77708a">${esc(k)}</td><td align="right" style="padding:9px 0;border-bottom:1px solid #ece8f2;font-size:14px;color:#0f0b17;font-weight:600">${esc(v)}</td></tr>`)
        .join("")}</table>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f2f7;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:linear-gradient(110deg,#db2777,#7c3aed);background-color:#db2777;padding:22px 28px;color:#fff;font-size:20px;font-weight:700">SeatSense</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;color:#0f0b17">${esc(c.heading)}</h1>${p}${rows}
<p style="margin:22px 0"><a href="${esc(c.button.url)}" style="display:inline-block;background:#db2777;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 24px;border-radius:999px">${esc(c.button.label)}</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#77708a">${esc(c.note)}</p>
</td></tr></table></td></tr></table></body></html>`;
  const table = c.rows?.length ? `\n\n${c.rows.map(([k, v]) => `${k}: ${v}`).join("\n")}` : "";
  const text = `${c.heading}\n\n${c.paragraphs.join("\n\n")}${table}\n\n${c.button.label}: ${c.button.url}\n\n${c.note}\n`;
  return { html, text };
}

/** Sends one email. RESEND_API_URL is only for tests. */
export async function sendEmail(to: string, subject: string, content: EmailContent, sender = "accounts"): Promise<void> {
  if (!emailConnected()) throw new Error("Email isn't connected yet");
  const res = await fetch(`${process.env["RESEND_API_URL"] ?? "https://api.resend.com"}/emails`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env["RESEND_API_KEY"]}`, "content-type": "application/json" },
    body: JSON.stringify({ from: `SeatSense <${sender}@${process.env["EMAIL_DOMAIN"]}>`, to: [to], subject, ...renderEmail(content) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
