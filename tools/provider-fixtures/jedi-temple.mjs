import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

// This is an opt-in inspection tool. Never touch a checked-in baseline or
// accidentally replace an earlier comparison. A fresh directory is required.
const [target, ...selection] = process.argv.slice(2);
if (!target)
  throw Error("Usage: node tools/provider-fixtures/jedi-temple.mjs NEW_DIRECTORY [SHOT ...]");

const output = resolve(target);
// Bundle only this local harness and its public dependencies. In particular
// do not start a development server, load host config or expose the workspace.
const run = await build({
  configFile: false,
  envFile: false,
  publicDir: false,
  logLevel: "error",
  build: {
    target: "es2022",
    minify: false,
    write: false,
    lib: {
      entry: resolve("tools/provider-fixtures/jedi-temple.ts"),
      name: "TempleReview",
      formats: ["iife"],
    },
  },
});
const bundle = (Array.isArray(run) ? run[0] : run).output.find(
  (c) => c.type === "chunk" && c.isEntry,
);
if (!bundle) throw Error("Temple review harness did not bundle");

const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1536, height: 864 },
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  // Local secure origin for SubtleCrypto in the source builders. Every
  // request is answered in memory or blocked, including any remote images.
  const origin = "http://127.0.0.1/";
  await page.route("**/*", (route) => {
    switch (route.request().url()) {
      case origin:
        return route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas width="1536" height="864"></canvas><script src="/frame.js"></script>',
        });
      case origin + "frame.js":
        return route.fulfill({ contentType: "application/javascript", body: bundle.code });
      default:
        errors.push("Unexpected capture resource (blocked)");
        return route.abort();
    }
  });
  await page.goto(origin);
  if (errors.length) throw Error(errors.join("\n"));
  const names = await page.evaluate(() => window.TempleReview.names);
  for (const name of selection)
    if (!names.includes(name)) throw Error("Use one of: " + names.join(", "));
  await mkdir(output);
  console.log("Chromium", browser.version());
  const selected = new Set(selection.length ? selection : names);
  for (const id of selected) {
    const { jpeg, ...cost } = await page.evaluate(async (id) => {
      let alarm;
      try {
        return await Promise.race([
          window.TempleReview.capture(id),
          new Promise((_, reject) => {
            alarm = setTimeout(() => reject(Error("Review camera did not settle: " + id)), 90000);
          }),
        ]);
      } finally {
        clearTimeout(alarm);
      }
    }, id);
    if (errors.length) throw Error(errors.join("\n"));
    await writeFile(resolve(output, id + ".jpg"), Buffer.from(jpeg, "base64"), { flag: "wx" });
    console.log(id, JSON.stringify(cost));
  }
  // Create the Gallery preset strip and matched LOD row only if this run
  // produced every panel. Don't read any existing screenshot or baseline.
  if (errors.length) throw Error(errors.join("\n"));
  for (const [sheet, ids] of Object.entries({ presets: ["temple", "evening", "study"] })) {
    if (!ids.every((id) => selected.has(id))) continue;
    const source = await Promise.all(
      ids.map((id) => readFile(resolve(output, id + ".jpg"), "base64")),
    );
    const data = await page.evaluate(async (panels) => {
      const canvas = document.createElement("canvas");
      canvas.width = panels.length * 704;
      canvas.height = 396;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("Unable to generate contact sheet");
      ctx.imageSmoothingQuality = "high";
      for (const [index, panel] of panels.entries()) {
        const image = new Image();
        image.src = "data:image/jpeg;base64," + panel;
        await image.decode();
        ctx.drawImage(image, 704 * index, 0, 704, 396);
      }
      return canvas.toDataURL("image/jpeg", 0.94).split(",")[1];
    }, source);
    await writeFile(resolve(output, sheet + ".jpg"), Buffer.from(data, "base64"), { flag: "wx" });
  }
} finally {
  await browser.close();
}
