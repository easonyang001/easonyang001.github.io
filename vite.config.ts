import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Agent worktrees live under .claude/worktrees and .worktrees; the dev server
// must not watch them and vitest must not pick up their copies of the tests.
const WORKTREE_GLOBS = ["**/.claude/worktrees/**", "**/.worktrees/**"];

export default defineConfig({
  base: "/",
  plugins: [react()],
  server: {
    allowedHosts: ["localhost", "127.0.0.1"],
    watch: {
      ignored: WORKTREE_GLOBS,
    },
  },
  test: {
    environment: "node",
    exclude: [...configDefaults.exclude, ...WORKTREE_GLOBS],
  },
});
