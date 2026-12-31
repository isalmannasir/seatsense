/** Talks to the SeatSense website's mobile API (apps/web/app/api/mobile). No React Native imports, so it unit-tests in Node. */

export type TicketCode = { code: string; seat: string; qr: string; appleWallet: string | null; googleWallet: string | null };
export type TicketGroup = { orderId: string; title: string; venue: string; date: string; doors: string; gate: string; block: string; row: string; seats: string; codes: TicketCode[] };
export type EventItem = { id: string; title: string; category: string; venue: string; date: string; from: string; url: string };

/** The website the app talks to. Set EXPO_PUBLIC_API_URL for a local server (e.g. http://192.168.1.20:3000). */
export const API_URL = (process.env["EXPO_PUBLIC_API_URL"] || "https://seatsense.nexlsolutions.com").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

type Fetch = typeof fetch;

export function client(base = API_URL, f: Fetch = fetch) {
  async function call<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
    const { token, ...rest } = init;
    let res: Response;
    try {
      res = await f(`${base}${path}`, {
        ...rest,
        headers: { accept: "application/json", ...(rest.body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      });
    } catch {
      throw new ApiError("Can't reach SeatSense. Check your connection.", 0);
    }
    if (res.status === 204) return undefined as T;
    const body = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new ApiError(body.error ?? "Something went wrong. Try again.", res.status);
    return body;
  }
  return {
    signIn: (email: string, password: string) => call<{ token: string; name: string; email: string }>("/api/mobile/session", { method: "POST", body: JSON.stringify({ email, password }) }),
    me: (token: string) => call<{ name: string; email: string }>("/api/mobile/session", { token }),
    signOut: (token: string) => call<void>("/api/mobile/session", { method: "DELETE", token }),
    tickets: (token: string) => call<{ tickets: TicketGroup[]; manageUrl: string }>("/api/mobile/tickets", { token }),
    events: (q = "") => call<{ events: EventItem[] }>(`/api/mobile/events${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  };
}

export const api = client();
