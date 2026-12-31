import { useOutletContext } from "react-router-dom";
import type { useAuth } from "../../lib/auth/useAuth.ts";

export type AdminAuth = ReturnType<typeof useAuth>;

export interface AdminSession {
  token: string;
}

/** For pages rendered inside RequireAuth, where a token always exists. */
export function useAdminSession(): AdminSession {
  return useOutletContext<AdminSession>();
}
