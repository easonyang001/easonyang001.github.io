// Checks the Lab bundle budgets in docs/plans/2026-12-31-lab-redesign.md §7.
// Run after `npm run build`: node scripts/check-lab-budget.mjs
// Sizes are raw (uncompressed) kB = 1000 bytes, as Vite prints them; gzip is
// shown for information only. Exits 1 if a budget is exceeded or a page that
// must stay free of three.js references it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const ASSETS = join(DIST, "assets");

// Chunks are matched by the name Rollup gives them (the source module's name).
// The old LAB01 page keeps its own scene and shares nothing with the lobby.
const BUDGETS = {
  main: 225, // lowered after L33 moved framer-motion out of the main chunk (212 kB)
  three: 878,
  labShared: 70,
  tool: 60,
  lobbyShell: 40,
  scene: 120,
  poster: 120,
};
const LAB_SHARED = ["ToolPageLayout", "LabShell"];
const TOOLS = [
  "BlochSpherePage",
  "CircuitPage",
  "VQCPage",
  "VQEH2Page",
  "QuboPage",
  "AnnealingPage",
  "QuantumKernelPage",
  "BarrenPlateauPage",
  "SystemRecoveryPage",
  "LabToolPage",
];
const LOBBY_SHELL = ["LabPage", "LabPathList", "LobbyGate"];
const SCENE = ["LobbyScene"];
const LAB01 = ["Lab01FirstPersonPage"];
const POSTER = join(DIST, "lab", "lobby-poster.webp");
// Prerendered pages that are allowed to reference three.js. /lab is not one:
// its 3D scene may only be requested after `load`, so it must not be in the HTML.
const THREE_PAGES = ["lab/bloch-sphere/index.html", "lab/lab01-first-person/index.html"];

if (!existsSync(ASSETS) || !existsSync(join(DIST, "404.html"))) {
  console.error("dist/ not found. Run `npm run build` first.");
  process.exit(1);
}

const chunks = new Map(
  readdirSync(ASSETS)
    .filter((file) => file.endsWith(".js"))
    .map((file) => {
      const buffer = readFileSync(join(ASSETS, file));
      return [file, { code: buffer.toString("utf8"), raw: buffer.length, gzip: gzipSync(buffer).length }];
    }),
);

const referencedScripts = (html) => [...html.matchAll(/\/assets\/([^"'?]+\.js)/g)].map((m) => m[1]);
const named = (names) => [...chunks.keys()].filter((file) => names.includes(file.replace(/-[\w-]{8}\.js$/, "")));

// 404.html is the untouched Vite shell, so its scripts are the entry chunk.
const mainFiles = referencedScripts(readFileSync(join(DIST, "404.html"), "utf8"));
// three.js is identified by content: its chunk is named after whichever module
// Rollup picked (currently Html-*.js).
const threeFiles = [...chunks].filter(([, c]) => c.code.includes("THREE.WebGLRenderer")).map(([file]) => file);

const failures = [];
const rows = [];
const kB = (bytes) => (bytes / 1000).toFixed(2);

function check(label, files, budget, { required = false, together = true } = {}) {
  if (files.length === 0) {
    rows.push([label, "-", "-", "-", budget, required ? "FAIL (not found)" : "not present"]);
    if (required) failures.push(`${label}: chunk not found`);
    return;
  }
  for (const group of together ? [files] : files.map((file) => [file])) {
    const raw = group.reduce((sum, file) => sum + chunks.get(file).raw, 0);
    const gzip = group.reduce((sum, file) => sum + chunks.get(file).gzip, 0);
    const ok = raw <= budget * 1000;
    rows.push([label, group.join(" + "), kB(raw), kB(gzip), budget, ok ? "ok" : "OVER"]);
    if (!ok) failures.push(`${label}: ${group.join(" + ")} is ${kB(raw)} kB, budget ${budget} kB`);
  }
}

check("main", mainFiles, BUDGETS.main, { required: true });
check("three", threeFiles, BUDGETS.three, { required: true });
check("lab shared", named(LAB_SHARED), BUDGETS.labShared);
check("lab tool", named(TOOLS), BUDGETS.tool, { together: false });
check("lobby shell", named(LOBBY_SHELL), BUDGETS.lobbyShell);
check("lobby scene", named(SCENE), BUDGETS.scene, { required: true });
check("lab01", named(LAB01), BUDGETS.scene);

if (existsSync(POSTER)) {
  const buffer = readFileSync(POSTER);
  const ok = buffer.length <= BUDGETS.poster * 1000;
  rows.push(["lobby poster", "lobby-poster.webp", kB(buffer.length), "-", BUDGETS.poster, ok ? "ok" : "OVER"]);
  if (!ok) failures.push(`lobby poster is ${kB(buffer.length)} kB, budget ${BUDGETS.poster} kB`);
} else {
  rows.push(["lobby poster", "-", "-", "-", BUDGETS.poster, "not present"]);
}

// Follow static imports only; `import("./x.js")` is lazy and does not count.
function staticClosure(files) {
  const seen = new Set();
  const queue = [...files];
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file) || !chunks.has(file)) continue;
    seen.add(file);
    for (const match of chunks.get(file).code.matchAll(/(?:\bfrom|\bimport)\s*["']\.\/([^"']+\.js)["']/g)) {
      queue.push(match[1]);
    }
  }
  return seen;
}

// Prerendered HTML keeps the <link rel="modulepreload"> tags Vite added while
// the route loaded, so this covers each route's lazy chunks as well.
const pages = readdirSync(DIST, { recursive: true })
  .map((file) => String(file).replaceAll("\\", "/"))
  .filter((file) => file.endsWith(".html"));
const leaks = pages.filter((page) => {
  if (THREE_PAGES.includes(page)) return false;
  const closure = staticClosure(referencedScripts(readFileSync(join(DIST, page), "utf8")));
  return threeFiles.some((file) => closure.has(file));
});
for (const page of leaks) failures.push(`${page} references the three chunk`);

const table = [["budget", "file", "raw kB", "gzip kB", "limit kB", "status"], ...rows].map((r) => r.map(String));
const widths = table[0].map((_, i) => Math.max(...table.map((r) => r[i].length)));
for (const row of table) console.log(row.map((cell, i) => cell.padEnd(widths[i])).join("  "));
console.log(`\nthree.js in HTML: checked ${pages.length} pages, ${leaks.length} unexpected reference(s).`);

if (failures.length > 0) {
  console.error(`\nBudget check failed:\n${failures.map((f) => `  - ${f}`).join("\n")}`);
  process.exit(1);
}
console.log("Budget check passed.");
