import { createVerify, generateKeyPairSync } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import forge from "node-forge";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { verifyQrPayload } from "./orders";
import { appleWalletOn, buildApplePass, googleWalletOn, googleWalletUrl, type WalletTicket } from "./wallet";

const t: WalletTicket = {
  code: "ABCD1234EFGH", holderName: "Zara Ahmed", seat: { row: "E", number: 12, section: "Center", tier: "Gold" }, organiser: "Nexl Live Events",
  event: { id: "ev1", slug: "late-laughs", title: "Late Laughs", startsAt: new Date("2027-03-05T02:00:00Z"), doorsAt: new Date("2027-03-05T01:00:00Z"), gate: "4", venue: { name: "Harbor Hall", city: "New York", address: null } },
};
const KEYS = ["APPLE_PASS_TYPE_ID", "APPLE_TEAM_ID", "APPLE_PASS_CERT", "APPLE_PASS_KEY", "APPLE_WWDR_CERT", "GOOGLE_WALLET_ISSUER_ID", "GOOGLE_WALLET_SERVICE_ACCOUNT"];

/** A throwaway self-signed certificate standing in for Apple's Pass Type ID certificate. */
function selfSigned(cn: string) {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 864e5);
  cert.setSubject([{ name: "commonName", value: cn }]);
  cert.setIssuer([{ name: "commonName", value: cn }]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return { cert: forge.pki.certificateToPem(cert), key: forge.pki.privateKeyToPem(keys.privateKey) };
}

/** Reads a zip made of stored (or deflated) entries. */
function unzip(buf: Buffer) {
  const out: Record<string, Buffer> = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const method = buf.readUInt16LE(p + 8), size = buf.readUInt32LE(p + 18), nlen = buf.readUInt16LE(p + 26), xlen = buf.readUInt16LE(p + 28);
    const name = buf.subarray(p + 30, p + 30 + nlen).toString();
    const data = buf.subarray(p + 30 + nlen + xlen, p + 30 + nlen + xlen + size);
    out[name] = method === 8 ? inflateRawSync(data) : Buffer.from(data);
    p += 30 + nlen + xlen + size;
  }
  return out;
}

beforeAll(() => {
  process.env["TICKET_SIGNING_SECRET"] ??= "unit-test-secret-unit-test-secret";
});
afterAll(() => KEYS.forEach((k) => delete process.env[k]));

describe("wallet passes", () => {
  it("are off until the account details are set", () => {
    expect(appleWalletOn()).toBe(false);
    expect(googleWalletOn()).toBe(false);
  });

  it("builds a signed Apple pass with the ticket's QR code", () => {
    const pass = selfSigned("Pass Type ID: pass.test.seatsense");
    const wwdr = selfSigned("Stand-in WWDR");
    Object.assign(process.env, { APPLE_PASS_TYPE_ID: "pass.test.seatsense", APPLE_TEAM_ID: "TEAM123456", APPLE_PASS_CERT: Buffer.from(pass.cert).toString("base64"), APPLE_PASS_KEY: pass.key, APPLE_WWDR_CERT: wwdr.cert });
    expect(appleWalletOn()).toBe(true);
    const files = unzip(buildApplePass(t, "https://seats.test", { "icon.png": Buffer.from("png") }));
    expect(Object.keys(files).sort()).toEqual(["icon.png", "manifest.json", "pass.json", "signature"]);
    const json = JSON.parse(files["pass.json"]!.toString());
    expect(json).toMatchObject({ passTypeIdentifier: "pass.test.seatsense", teamIdentifier: "TEAM123456", serialNumber: t.code, eventTicket: { primaryFields: [{ value: "Late Laughs" }] } });
    expect(verifyQrPayload(json.barcodes[0].message)).toBe(t.code);
    const manifest = JSON.parse(files["manifest.json"]!.toString());
    expect(Object.keys(manifest).sort()).toEqual(["icon.png", "pass.json"]);

    // The signature is a detached PKCS#7 over the manifest, by the pass certificate.
    const p7 = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(files["signature"]!.toString("binary"))) as forge.pkcs7.PkcsSignedData & { rawCapture: { authenticatedAttributes: forge.asn1.Asn1[]; signature: string } };
    expect(p7.certificates.map((c) => c.subject.getField("CN").value)).toEqual(["Pass Type ID: pass.test.seatsense", "Stand-in WWDR"]);
    const attrs = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, p7.rawCapture.authenticatedAttributes);
    const md = forge.md.sha256.create().update(forge.asn1.toDer(attrs).getBytes());
    expect((p7.certificates[0]!.publicKey as forge.pki.rsa.PublicKey).verify(md.digest().getBytes(), p7.rawCapture.signature)).toBe(true);
  });

  it("makes a Save to Google Wallet link signed with the service account key", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const sa = { client_email: "wallet@seatsense-test.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) };
    Object.assign(process.env, { GOOGLE_WALLET_ISSUER_ID: "3388000000012345678", GOOGLE_WALLET_SERVICE_ACCOUNT: Buffer.from(JSON.stringify(sa)).toString("base64") });
    const url = googleWalletUrl(t, "https://seats.test");
    expect(url.startsWith("https://pay.google.com/gp/v/save/")).toBe(true);
    const [h, p, s] = url.split("/save/")[1]!.split(".");
    expect(createVerify("RSA-SHA256").update(`${h}.${p}`).verify(publicKey, Buffer.from(s!, "base64url"))).toBe(true);
    const claims = JSON.parse(Buffer.from(p!, "base64url").toString());
    expect(claims).toMatchObject({ iss: sa.client_email, aud: "google", typ: "savetowallet", origins: ["https://seats.test"] });
    const obj = claims.payload.eventTicketObjects[0];
    expect(obj).toMatchObject({ id: "3388000000012345678.ticket_ABCD1234EFGH", classId: "3388000000012345678.event_ev1", state: "ACTIVE", ticketHolderName: "Zara Ahmed" });
    expect(verifyQrPayload(obj.barcode.value)).toBe(t.code);
  });
});
