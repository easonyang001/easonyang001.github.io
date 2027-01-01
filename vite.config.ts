import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const ROOT = fileURLToPath(new URL(".", import.meta.url));

// Agent worktrees live under .claude/worktrees and .worktrees inside the main
// checkout. The main dev server must not watch them, but a dev server started
// *inside* a worktree must still watch its own files — so match relative to
// this config's root, not with an absolute-path glob.
const NESTED_WORKTREE_DIRS = [`.claude${sep}worktrees${sep}`, `.worktrees${sep}`];
const isNestedWorktree = (file: string) => {
  const rel = relative(ROOT, file);
  return NESTED_WORKTREE_DIRS.some((dir) => rel.startsWith(dir));
};

export default defineConfig({
  base: "/",
  build: {
    // The CSP allows fonts from 'self' only, so small KaTeX fonts must stay files
    // rather than being inlined as data: URIs.
    assetsInlineLimit: (file: string) => (/\.(woff2?|ttf)$/.test(file) ? false : undefined),
  },
  plugins: [react()],
  server: {
    allowedHosts: ["localhost", "127.0.0.1"],
    watch: {
      ignored: isNestedWorktree,
    },
  },
  test: {
    environment: "node",
    // vitest matches these against paths relative to the root.
    exclude: [...configDefaults.exclude, ".claude/worktrees/**", ".worktrees/**"],
  },
});
