import { expect, it } from "vitest";
import { formatMinutesLeft, sessionExpiresAt } from "./session.ts";

const jwt = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;

it("reads the expiry from a JWT, including base64url characters", () => {
  const token = jwt({ username: "~~~???>>>", exp: 1_800_000_000 });
  expect(token).toMatch(/[-_]/);
  expect(sessionExpiresAt(token)).toBe(1_800_000_000_000);
});

it.each(["", "not-a-jwt", "a.b.c", jwt({}), jwt({ exp: "soon" })])("does not guess an expiry for %j", (token) => {
  expect(sessionExpiresAt(token)).toBeNull();
});

it.each([
  [120, "工作階段剩餘 2 小時"],
  [105, "工作階段剩餘 1 小時 45 分鐘"],
  [9, "工作階段剩餘 9 分鐘"],
  [0, "工作階段已到期"],
])("describes %i minutes", (minutes, text) => expect(formatMinutesLeft(minutes)).toBe(text));
