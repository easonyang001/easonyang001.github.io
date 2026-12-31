// Compare two screenshots locally (no model tokens) and crop only the changed region.
// Usage: node .claude/tools/shot-diff.mjs before.png after.png [crop-out.jpg]
// Prints JSON: { identical, changedPixels, ratio, bbox }. If a crop path is
// given and something changed, writes the changed area of `after` (+24px pad) as JPEG.
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";

const [beforePath, afterPath, cropPath] = process.argv.slice(2);
if (!beforePath || !afterPath) {
  console.error("usage: node shot-diff.mjs before.png after.png [crop-out.jpg]");
  process.exit(2);
}
const toUrl = (p) => `data:image/png;base64,${readFileSync(p).toString("base64")}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const result = await page.evaluate(
    async ({ a, b, wantCrop }) => {
      const load = (src) =>
        new Promise((res, rej) => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = rej;
          img.src = src;
        });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const w = Math.max(ia.width, ib.width);
      const h = Math.max(ia.height, ib.height);
      const px = (img) => {
        const c = new OffscreenCanvas(w, h);
        const x = c.getContext("2d");
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, w, h).data;
      };
      const da = px(ia);
      const db = px(ib);
      let changed = 0, minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const d =
            Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) +
            Math.abs(da[i + 2] - db[i + 2]) + Math.abs(da[i + 3] - db[i + 3]);
          if (d > 24) {
            changed++;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      const out = { identical: changed === 0, changedPixels: changed, ratio: +(changed / (w * h)).toFixed(5), bbox: null, crop: null };
      if (changed) {
        const pad = 24;
        const bx = Math.max(0, minX - pad), by = Math.max(0, minY - pad);
        const bw = Math.min(w, maxX + pad + 1) - bx, bh = Math.min(h, maxY + pad + 1) - by;
        out.bbox = { x: bx, y: by, width: bw, height: bh };
        if (wantCrop) {
          const c = new OffscreenCanvas(bw, bh);
          c.getContext("2d").drawImage(ib, bx, by, bw, bh, 0, 0, bw, bh);
          const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.7 });
          const buf = new Uint8Array(await blob.arrayBuffer());
          let s = "";
          for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
          out.crop = btoa(s);
        }
      }
      return out;
    },
    { a: toUrl(beforePath), b: toUrl(afterPath), wantCrop: Boolean(cropPath) },
  );
  if (cropPath && result.crop) {
    writeFileSync(cropPath, Buffer.from(result.crop, "base64"));
    result.crop = cropPath;
  } else {
    result.crop = null;
  }
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
