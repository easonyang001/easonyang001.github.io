import { AdminApiError, adminRequest } from "../admin/apiClient.ts";

// Both calls skip the 401 handler: here a 401 means "wrong password" or "ask
// for a login", not that a session ended while someone was working.

export async function login(username: string, password: string): Promise<string> {
  const { token } = await adminRequest<{ token: string }>("/api/login", {
    method: "POST",
    json: { username, password },
    skipUnauthorizedHandler: true,
  });
  return token;
}

/** False only when the backend rejects the token; throws when it could not give an answer. */
export async function verifySession(token: string): Promise<boolean> {
  try {
    await adminRequest("/api/verify", { token, skipUnauthorizedHandler: true });
    return true;
  } catch (err) {
    if (err instanceof AdminApiError && err.isUnauthorized) return false;
    throw err;
  }
}
