import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { requestPasswordReset, resetPassword } from "./account";
import { signIn } from "./auth";
import { db } from "./db";
import { DEMO_FAN, DEMO_PASSWORD, seedDemo } from "./seed";

const sent: { to: string[]; subject: string; text: string; html: string; from: string }[] = [];

beforeAll(async () => {
  await seedDemo();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  sent.length = 0;
});

function connectEmail() {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("EMAIL_DOMAIN", "mail.example.com");
  vi.stubEnv("PUBLIC_BASE_URL", "https://seatsense.example.com");
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ id: "1" }), { status: 200 });
  });
}
const tokenFrom = (text: string) => /reset\?token=([\w-]+)/.exec(text)![1]!;

describe("password reset", () => {
  it("emails a one-time link that sets a new password and signs out other devices", async () => {
    connectEmail();
    const oldSession = await signIn(DEMO_FAN.email, DEMO_PASSWORD);
    await requestPasswordReset(" ZARA@seatsense.demo ");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.from).toBe("SeatSense <accounts@mail.example.com>");
    expect(sent[0]!.text).toContain("https://seatsense.example.com/reset?token=");
    const token = tokenFrom(sent[0]!.text);

    await expect(resetPassword(token, "short")).rejects.toThrow("at least 10"); // the link isn't used up
    expect(await resetPassword(token, "a-new-password-1")).toBe(DEMO_FAN.email);
    expect(await db().session.count({ where: { user: { email: DEMO_FAN.email } } })).toBe(0);
    expect(oldSession).toBeTruthy();
    expect(await signIn(DEMO_FAN.email, DEMO_PASSWORD)).toBeNull();
    expect(await signIn(DEMO_FAN.email, "a-new-password-1")).toBeTruthy();
    expect(await resetPassword(token, "another-password-2")).toBeNull(); // used once only
  });

  it("sends nothing for unknown addresses and refuses expired links", async () => {
    connectEmail();
    await requestPasswordReset("nobody@example.com");
    expect(sent).toHaveLength(0);
    const past = new Date(Date.now() - 2 * 3600e3);
    await requestPasswordReset(DEMO_FAN.email, past);
    expect(await resetPassword(tokenFrom(sent[0]!.text), "a-new-password-1")).toBeNull();
  });

  it("fails loudly when email isn't connected", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    await expect(requestPasswordReset(DEMO_FAN.email)).rejects.toThrow("Email isn't connected yet");
  });
});
