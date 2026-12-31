import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "./api";

const KEY = "seatsense.session";
type Session = { token: string; name: string } | null;
type Ctx = { session: Session; ready: boolean; signIn: (email: string, password: string) => Promise<void>; signOut: () => Promise<void> };
const SessionContext = createContext<Ctx | null>(null);

/** Keeps the session token in the phone's secure storage (Keychain / Keystore), never in plain storage. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const token = await SecureStore.getItemAsync(KEY);
      if (token) {
        try {
          const me = await api.me(token);
          setSession({ token, name: me.name });
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) await SecureStore.deleteItemAsync(KEY);
          else setSession({ token, name: "" }); // offline: keep the saved tickets usable
        }
      }
      setReady(true);
    })();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const r = await api.signIn(email, password);
    await SecureStore.setItemAsync(KEY, r.token);
    setSession({ token: r.token, name: r.name });
  }, []);

  const signOut = useCallback(async () => {
    const token = session?.token;
    setSession(null);
    await SecureStore.deleteItemAsync(KEY);
    if (token) await api.signOut(token).catch(() => undefined);
  }, [session]);

  const value = useMemo(() => ({ session, ready, signIn, signOut }), [session, ready, signIn, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Ctx {
  const c = useContext(SessionContext);
  if (!c) throw new Error("useSession outside SessionProvider");
  return c;
}
