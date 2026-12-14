import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ImageEntry } from "./visual";

/**
 * Render a review sheet from original Playwright PNGs using the browser's image decoder.
 * Upside-down/culturally wrong assets require human review: sampling only rejects malformed
 * or effectively uniform images. All image inputs are data URLs; no external resources run.
 * @param dir Fresh output directory containing the named originals.
 * @param images Independently enumerated, validated image entries (at most 22 for this profile).
 * @param label Explicit profile label, printed on the PNG to prevent confusing diagnostic output with approval.
 * @returns When the original images decode and the bounded raster contact sheet has been saved.
 */
export async function renderContactSheet(
  dir: string,
  images: readonly ImageEntry[],
  label: string,
): Promise<void> {
  if (images.length < 1 || images.length > 24)
    throw new RangeError("Unexpected contact sheet size.");
  let total = 0;
  const payload = images.map((image) => {
    const png = readFileSync(resolve(dir, image.file));
    total += png.byteLength;
    if (png.length > 4 * 1024 * 1024 || total > 32 * 1024 * 1024)
      throw new RangeError("Contact sheet byte budget exceeded.");
    return {
      label: [image.provider, image.family, image.view].join(" / "),
      width: image.width,
      height: image.height,
      url: "data:image/png;base64," + png.toString("base64"),
    };
  });
  const browser = await chromium.launch({ timeout: 15_000 });
  try {
    const page = await browser.newPage({
      viewport: { width: 1240, height: 850 },
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(15_000);
    await page.setContent(
      '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><style>*{box-sizing:border-box}body{margin:0;background:#22242a;color:#efeff1;font:16px system-ui}section{padding:16px}h1{font-size:20px}main{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}figure{margin:0}img{display:block;width:100%;height:170px;object-fit:contain;background:#17191c}figcaption{padding:5px}</style><section><h1></h1><main></main></section>',
    );
    await page.evaluate(
      async ({ payload, label }) => {
        const header = document.querySelector("h1"),
          grid = document.querySelector("main");
        if (!header || !grid) throw new Error("Review sheet layout is missing.");
        header.textContent = "Review candidates, not approved baselines | " + label;
        for (const file of payload) {
          const image = new Image(),
            figure = document.createElement("figure"),
            caption = document.createElement("figcaption");
          image.alt = file.label;
          image.src = file.url;
          await image.decode();
          if (image.naturalWidth !== file.width || image.naturalHeight !== file.height)
            throw new Error("PNG decode dimensions differ: " + file.label);
          // A coarsely downsampled luminance spread detects empty uniformly colored frames.
          // It deliberately cannot decide visual correctness, geometry or the acceptability of a change.
          const canvas = document.createElement("canvas");
          canvas.width = 48;
          canvas.height = 48;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Independent PNG readback unavailable.");
          context.drawImage(image, 0, 0, 48, 48);
          const rgb = context.getImageData(0, 0, 48, 48).data;
          let min = Infinity,
            max = -Infinity;
          for (let i = 0; i < rgb.length; i += 4) {
            const y =
              (rgb[i] ?? 0) * 0.2126 + (rgb[i + 1] ?? 0) * 0.7152 + (rgb[i + 2] ?? 0) * 0.0722;
            min = Math.min(min, y);
            max = Math.max(max, y);
          }
          if (max - min < 8) throw new Error("Near-uniform capture: " + file.label);
          caption.textContent = file.label;
          figure.append(image, caption);
          grid.append(figure);
        }
      },
      { payload, label },
    );
    await page.locator("section").screenshot({ path: resolve(dir, "contact-sheet.png") });
  } finally {
    await browser.close();
  }
}
