/**
 * Wallet passes (SS-23): "Add to Apple Wallet" and "Add to Google Wallet" for each ticket. The pass
 * carries the same signed QR code as the ticket page, so the door scanner treats it the same.
 * Each wallet is switched on only when its account details are set (docs/deploy.md); until then
 * the buttons don't show.
 *
 * Apple: a .pkpass file is a zip of pass.json, images, manifest.json (SHA-1 of each file) and a
 * detached PKCS#7 signature of the manifest made with the Pass Type ID certificate and Apple's WWDR
 * intermediate. https://developer.apple.com/documentation/walletpasses/building-a-pass
 * Google: a "Save to Google Wallet" link holding a JWT signed (RS256) with a service account key,
 * with the event class and ticket object inline. https://developers.google.com/wallet/tickets/events/use-cases/jwt
 */
import { createHash, createSign } from "node:crypto";
import { crc32 } from "node:zlib";
import forge from "node-forge";
import { qrPayload } from "./orders";
import { fmtDay, fmtTime } from "./time";

export type WalletTicket = {
  code: string;
  holderName: string;
  seat: { row: string; number: number; section: string; tier: string };
  event: { id: string; slug: string; title: string; startsAt: Date; doorsAt: Date; gate: string; venue: { name: string; city: string; address: string | null } };
  organiser: string;
};

const env = (k: string) => process.env[k]?.trim() || "";
const pem = (k: string) => (env(k).includes("-----BEGIN") ? env(k) : Buffer.from(env(k), "base64").toString("utf8"));

export const appleWalletOn = () => Boolean(env("APPLE_PASS_TYPE_ID") && env("APPLE_TEAM_ID") && env("APPLE_PASS_CERT") && env("APPLE_PASS_KEY") && env("APPLE_WWDR_CERT"));
export const googleWalletOn = () => Boolean(env("GOOGLE_WALLET_ISSUER_ID") && env("GOOGLE_WALLET_SERVICE_ACCOUNT"));

// ---------- Apple ----------

export function applePassJson(t: WalletTicket, base: string) {
  const seat = `${t.seat.row}${t.seat.number}`;
  return {
    formatVersion: 1,
    passTypeIdentifier: env("APPLE_PASS_TYPE_ID"),
    teamIdentifier: env("APPLE_TEAM_ID"),
    serialNumber: t.code,
    organizationName: "SeatSense",
    description: `Ticket for ${t.event.title}`,
    logoText: "SeatSense",
    foregroundColor: "rgb(255, 255, 255)",
    backgroundColor: "rgb(8, 7, 12)",
    labelColor: "rgb(244, 114, 182)",
    relevantDate: t.event.startsAt.toISOString(),
    barcodes: [{ format: "PKBarcodeFormatQR", message: qrPayload(t.code), messageEncoding: "iso-8859-1", altText: t.code }],
    eventTicket: {
      primaryFields: [{ key: "event", label: fmtDay(t.event.startsAt), value: t.event.title }],
      secondaryFields: [
        { key: "seat", label: "SEAT", value: seat },
        { key: "block", label: "BLOCK", value: t.seat.tier },
        { key: "gate", label: "GATE", value: t.event.gate },
      ],
      auxiliaryFields: [
        { key: "doors", label: "DOORS", value: fmtTime(t.event.doorsAt) },
        { key: "venue", label: "VENUE", value: t.event.venue.name },
      ],
      backFields: [
        { key: "holder", label: "Ticket holder", value: t.holderName },
        { key: "where", label: "Where", value: t.event.venue.address ?? `${t.event.venue.name}, ${t.event.venue.city}` },
        { key: "organiser", label: "Organiser", value: t.organiser },
        { key: "help", label: "Your tickets", value: `${base}/tickets` },
      ],
    },
  };
}

/** Builds a signed .pkpass. `images` maps file names (icon.png, icon@2x.png, logo.png) to PNG bytes. */
export function buildApplePass(t: WalletTicket, base: string, images: Record<string, Buffer>): Buffer {
  const files: Record<string, Buffer> = { "pass.json": Buffer.from(JSON.stringify(applePassJson(t, base))), ...images };
  const manifest = Buffer.from(JSON.stringify(Object.fromEntries(Object.entries(files).map(([n, b]) => [n, createHash("sha1").update(b).digest("hex")]))));
  files["manifest.json"] = manifest;
  files["signature"] = signManifest(manifest);
  return zipStore(files);
}

function signManifest(manifest: Buffer): Buffer {
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(manifest.toString("binary"));
  const cert = forge.pki.certificateFromPem(pem("APPLE_PASS_CERT"));
  const pass = env("APPLE_PASS_KEY_PASSPHRASE");
  const key = pass ? forge.pki.decryptRsaPrivateKey(pem("APPLE_PASS_KEY"), pass) : forge.pki.privateKeyFromPem(pem("APPLE_PASS_KEY"));
  if (!key) throw new Error("APPLE_PASS_KEY couldn't be read (check APPLE_PASS_KEY_PASSPHRASE)");
  p7.addCertificate(cert);
  p7.addCertificate(forge.pki.certificateFromPem(pem("APPLE_WWDR_CERT")));
  p7.addSigner({
    key,
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date() as unknown as string },
    ],
  });
  p7.sign({ detached: true });
  return Buffer.from(forge.asn1.toDer(p7.toAsn1()).getBytes(), "binary");
}

/** A zip with no compression (all a .pkpass needs). */
export function zipStore(files: Record<string, Buffer>): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const n = Buffer.from(name);
    const crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
    local.push(head, n, data);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(20, 4); dir.writeUInt16LE(20, 6); dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(data.length, 24); dir.writeUInt16LE(n.length, 28); dir.writeUInt32LE(offset, 42);
    central.push(dir, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  const count = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}

// ---------- Google ----------

const safeId = (s: string) => s.replace(/[^\w.-]/g, "_");

export function googleWalletObjects(t: WalletTicket, base: string) {
  const issuer = env("GOOGLE_WALLET_ISSUER_ID");
  const classId = `${issuer}.event_${safeId(t.event.id)}`;
  return {
    eventTicketClasses: [
      {
        id: classId,
        issuerName: t.organiser,
        reviewStatus: "UNDER_REVIEW",
        eventName: { defaultValue: { language: "en-US", value: t.event.title } },
        venue: {
          name: { defaultValue: { language: "en-US", value: t.event.venue.name } },
          address: { defaultValue: { language: "en-US", value: t.event.venue.address ?? t.event.venue.city } },
        },
        dateTime: { doorsOpen: t.event.doorsAt.toISOString(), start: t.event.startsAt.toISOString() },
        homepageUri: { uri: `${base}/events/${t.event.slug}`, description: "Event page" },
        hexBackgroundColor: "#08070c",
      },
    ],
    eventTicketObjects: [
      {
        id: `${issuer}.ticket_${safeId(t.code)}`,
        classId,
        state: "ACTIVE",
        ticketHolderName: t.holderName,
        ticketNumber: t.code,
        seatInfo: {
          seat: { defaultValue: { language: "en-US", value: String(t.seat.number) } },
          row: { defaultValue: { language: "en-US", value: t.seat.row } },
          section: { defaultValue: { language: "en-US", value: t.seat.section } },
          gate: { defaultValue: { language: "en-US", value: t.event.gate } },
        },
        barcode: { type: "QR_CODE", value: qrPayload(t.code), alternateText: t.code },
      },
    ],
  };
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** The "Save to Google Wallet" link for one ticket. */
export function googleWalletUrl(t: WalletTicket, base: string, now = new Date()): string {
  const sa = JSON.parse(Buffer.from(env("GOOGLE_WALLET_SERVICE_ACCOUNT"), env("GOOGLE_WALLET_SERVICE_ACCOUNT").startsWith("{") ? "utf8" : "base64").toString("utf8")) as { client_email: string; private_key: string };
  const claims = { iss: sa.client_email, aud: "google", typ: "savetowallet", iat: Math.floor(now.getTime() / 1000), origins: [base], payload: googleWalletObjects(t, base) };
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify(claims))}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key);
  return `https://pay.google.com/gp/v/save/${unsigned}.${b64url(sig)}`;
}

/**
 * Loads what a pass shows. Like the /t/<code> link, the ticket code is the bearer credential: whoever
 * has the code already has the QR. Null unless the ticket is paid and the event is still on.
 */
export async function walletTicket(code: string): Promise<WalletTicket | null> {
  const { db } = await import("./db");
  const t = await db().ticket.findUnique({
    where: { code },
    include: { eventSeat: { include: { seat: { include: { section: true } }, tier: true } }, order: { include: { event: { include: { venue: true, organisation: true } } } } },
  });
  if (!t || t.order.status !== "PAID" || t.order.event.status !== "ON_SALE") return null;
  const e = t.order.event;
  return {
    code: t.code,
    holderName: t.holderName,
    seat: { row: t.eventSeat.seat.row, number: t.eventSeat.seat.number, section: t.eventSeat.seat.section.name, tier: t.eventSeat.tier.name },
    event: { id: e.id, slug: e.slug, title: e.title, startsAt: e.startsAt, doorsAt: e.doorsAt, gate: e.gate, venue: { name: e.venue.name, city: e.venue.city, address: e.venue.address } },
    organiser: e.organisation.name,
  };
}
