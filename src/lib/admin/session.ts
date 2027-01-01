import { useEffect, useState } from "react";

/** The notice to save appears this long before the session ends. */
export const EXPIRY_NOTICE_MINUTES = 10;

const CHECK_INTERVAL_MS = 15_000;

/** When the token stops working, in epoch milliseconds; null when it does not say. */
export function sessionExpiresAt(token: string): number | null {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(payload)) as { exp?: unknown };
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

function minutesLeft(token: string): number | null {
  const expiresAt = sessionExpiresAt(token);
  return expiresAt === null ? null : Math.max(0, Math.ceil((expiresAt - Date.now()) / 60_000));
}

/** Whole minutes left, 0 once expired, null when unknown. Display only: the backend decides. */
export function useSessionMinutesLeft(token: string): number | null {
  const [minutes, setMinutes] = useState(() => minutesLeft(token));
  useEffect(() => {
    const update = () => setMinutes(minutesLeft(token));
    update();
    const timer = setInterval(update, CHECK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [token]);
  return minutes;
}

export function formatMinutesLeft(minutes: number): string {
  if (minutes === 0) return "工作階段已到期";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [hours > 0 && `${hours} 小時`, rest > 0 && `${rest} 分鐘`].filter(Boolean);
  return `工作階段剩餘 ${parts.join(" ")}`;
}
