import { describe, expect, it } from "vitest";
import { ApiError, client } from "./api";
import { qrPath } from "./qr-matrix";

type Call = { url: string; init: RequestInit };
function fake(status: number, body: unknown) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { calls, f };
}

describe("mobile api client", () => {
  it("signs in and sends the token as a bearer header afterwards", async () => {
    const a = fake(200, { token: "tok", name: "Zara", email: "z@x.test" });
    expect(await client("https://ss.test", a.f).signIn("z@x.test", "pw")).toMatchObject({ token: "tok" });
    expect(a.calls[0]!.url).toBe("https://ss.test/api/mobile/session");
    expect(JSON.parse(String(a.calls[0]!.init.body))).toEqual({ email: "z@x.test", password: "pw" });

    const b = fake(200, { tickets: [], manageUrl: "x" });
    await client("https://ss.test", b.f).tickets("tok");
    expect((b.calls[0]!.init.headers as Record<string, string>)["authorization"]).toBe("Bearer tok");
  });

  it("turns the server's error into a readable message with its status", async () => {
    const a = fake(401, { error: "That email and password don't match." });
    await expect(client("https://ss.test", a.f).signIn("a", "b")).rejects.toEqual(new ApiError("That email and password don't match.", 401));
    const offline = (async () => { throw new TypeError("Network request failed"); }) as unknown as typeof fetch;
    await expect(client("https://ss.test", offline).events()).rejects.toMatchObject({ status: 0 });
  });

  it("encodes search text", async () => {
    const a = fake(200, { events: [] });
    await client("https://ss.test", a.f).events("live music & jazz");
    expect(a.calls[0]!.url).toBe("https://ss.test/api/mobile/events?q=live%20music%20%26%20jazz");
  });

  it("draws a QR code as one path", () => {
    const { size, d } = qrPath("SS1.ABCD1234EFGH.sig");
    expect(size).toBeGreaterThanOrEqual(21);
    expect(d.startsWith("M")).toBe(true);
  });
});
