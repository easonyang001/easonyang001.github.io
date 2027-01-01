import rateLimit from "express-rate-limit";
import type { AuthedRequest } from "../middleware/requireAuth.js";

/**
 * One allowance per signed-in user, shared by every route that can open branches or PRs,
 * so that a runaway retry cannot flood the repository. Mount after requireAuth.
 */
export const publishLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: AuthedRequest) => req.user!.sub,
  message: { error: "發布操作太頻繁，請稍後再試。" },
});
