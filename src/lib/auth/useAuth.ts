import { useCallback, useEffect, useRef, useState } from "react";
import { onUnauthorized } from "../admin/apiClient.ts";
import { login as loginRequest, verifySession } from "./api.ts";

const TOKEN_STORAGE_KEY = "mrama-admin-session-token";

/** "unverified": there is a stored session, but the backend could not be asked about it. */
export type AuthStatus = "checking" | "unverified" | "authenticated" | "anonymous";

interface PendingReauth {
  promise: Promise<string | null>;
  resolve: (newToken: string | null) => void;
}

const toError = (err: unknown) => (err instanceof Error ? err : new Error(String(err)));

export function useAuth() {
  const [status, setStatus] = useState<AuthStatus>("checking");
  const [error, setError] = useState<Error | null>(null);
  const [token, setToken] = useState<string | null>(null);
  /** The last session ended by itself, not by logging out. */
  const [expired, setExpired] = useState(false);
  /** A request was refused and is waiting for a new login. */
  const [reauthRequired, setReauthRequired] = useState(false);
  const currentToken = useRef<string | null>(null);
  const pendingReauth = useRef<PendingReauth | null>(null);

  const startSession = useCallback((newToken: string) => {
    currentToken.current = newToken;
    setToken(newToken);
    setExpired(false);
    setStatus("authenticated");
  }, []);

  const endSession = useCallback((hasExpired: boolean) => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    currentToken.current = null;
    setToken(null);
    setError(null);
    setExpired(hasExpired);
    setStatus("anonymous");
  }, []);

  const settleReauth = useCallback((newToken: string | null) => {
    pendingReauth.current?.resolve(newToken);
    pendingReauth.current = null;
    setReauthRequired(false);
  }, []);

  const checkSession = useCallback(async () => {
    const stored = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!stored) {
      setStatus("anonymous");
      return;
    }
    setStatus("checking");
    setError(null);
    try {
      if (await verifySession(stored)) startSession(stored);
      else endSession(true);
    } catch (err) {
      setError(toError(err));
      setStatus("unverified");
    }
  }, [startSession, endSession]);

  useEffect(() => void checkSession(), [checkSession]);

  useEffect(() => {
    const unregister = onUnauthorized((_error, rejectedToken) => {
      const latest = currentToken.current;
      if (!latest) return Promise.resolve(null);
      // The caller still holds the token from before a re-login.
      if (rejectedToken !== latest) return Promise.resolve(latest);
      if (!pendingReauth.current) {
        let resolve!: PendingReauth["resolve"];
        const promise = new Promise<string | null>((r) => (resolve = r));
        pendingReauth.current = { promise, resolve };
        setError(null);
        setReauthRequired(true);
      }
      return pendingReauth.current.promise;
    });
    return () => {
      unregister();
      settleReauth(null);
    };
  }, [settleReauth]);

  const login = useCallback(
    async (username: string, password: string) => {
      setError(null);
      try {
        const newToken = await loginRequest(username, password);
        localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
        startSession(newToken);
        settleReauth(newToken);
      } catch (err) {
        setError(toError(err));
      }
    },
    [startSession, settleReauth],
  );

  const logout = useCallback(() => endSession(false), [endSession]);

  /** Closes the re-login dialog but stays on the page; the refused request fails. */
  const dismissReauth = useCallback(() => settleReauth(null), [settleReauth]);

  /** Gives up on the page and goes to the login screen. */
  const abandonSession = useCallback(() => {
    endSession(true);
    settleReauth(null);
  }, [endSession, settleReauth]);

  return {
    status,
    error,
    token,
    expired,
    reauthRequired,
    login,
    logout,
    checkSession,
    dismissReauth,
    abandonSession,
  };
}
