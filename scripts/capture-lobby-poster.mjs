// Renders the opening view of the 3D lobby into public/lab/lobby-poster.webp.
// Run it when the scene's look changes, against a dev or preview server:
//   node scripts/capture-lobby-poster.mjs http://localhost:5173
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const OUTPUT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "public", "lab", "lobby-poster.webp");
const WIDTH = 1600;
const HEIGHT = 900;
const QUALITY = 0.86;

const baseUrl = process.argv[2] ?? "http://localhost:5173";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  await page.goto(`${baseUrl}/lab`);
  await page.waitForSelector('[data-lobby="ready"]', { timeout: 60_000 });
  // Only the rendered scene, full window: no HUD, no HTML labels above it.
  await page.addStyleTag({
    content: `
      div:has(> canvas) { position: fixed !important; inset: 0; z-index: 2147483647; }
      div:has(canvas) { overflow: visible !important; }
      div:has(> canvas) ~ div, body *:not(:has(canvas)):not(canvas) { visibility: hidden !important; }
    `,
  });
  await page.waitForFunction((width) => document.querySelector("[data-lobby] canvas").clientWidth === width, WIDTH);
  await page.waitForTimeout(2000);
  const shot = await page.screenshot();
  const base64 = await page.evaluate(
    async ({ source, quality }) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext("2d").drawImage(image, 0, 0);
      return canvas.toDataURL("image/webp", quality).split(",")[1];
    },
    { source: `data:image/png;base64,${shot.toString("base64")}`, quality: QUALITY },
  );
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, Buffer.from(base64, "base64"));
  console.log(`${OUTPUT}: ${(Buffer.byteLength(base64, "base64") / 1000).toFixed(1)} kB`);
} finally {
  await browser.close();
}
