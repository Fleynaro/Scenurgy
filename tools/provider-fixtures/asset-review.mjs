import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build } from "vite";
import { readReviewPlan, reviewViewport } from "./asset-review-plan.mjs";

const [destination, source, filter, offset = "0", limit = "128", ...rest] = process.argv.slice(2);
const validPack = (p) => typeof p === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/u.test(p);
if (
  !destination ||
  !source ||
  rest.length ||
  (source === "--pack"
    ? !validPack(filter) ||
      !/^\d+$/u.test(offset) ||
      !/^\d+$/u.test(limit) ||
      !Number.isSafeInteger(Number(offset)) ||
      Number(limit) < 1 ||
      Number(limit) > 256
    : filter !== undefined)
)
  throw Error(
    "Usage: node tools/provider-fixtures/asset-review.mjs NEW_DIR plan.json | --list | --pack PACK [OFFSET] [LIMIT]",
  );
const viewport = reviewViewport(process.env.SCENURGY_REVIEW_WIDTH);
const dir = resolve(destination);
await mkdir(dir);
let explicit;
if (source !== "--list" && source !== "--pack") {
  if ((await stat(source)).size > 512 * 1024) throw Error("Review plan exceeds 512 KiB");
  explicit = readReviewPlan(JSON.parse(await readFile(source, "utf8")));
}

// Subset rendering avoids building unused geometry modules on constrained hosts.
// Keep the entire equipped-body dependency closure when any requested pack
// supplies equipment; use --list for authoritative all-pack enumeration.
const scope =
  process.env.SCENURGY_REVIEW_SCOPED === "1" && source !== "--list"
    ? [...new Set(explicit?.map((row) => row.pack) ?? [filter])]
    : undefined;
const fixture = resolve("tools/provider-fixtures/asset-review.ts");
const gallery = scope
  ? [...new Set([...scope, "characters"])]
      .sort()
      .map((pack) => `../../asset-packs/${pack}/gallery.ts`)
  : undefined;
const built = await build({
  ...(gallery && {
    plugins: [
      {
        name: "scenurgy-review-pack-scope",
        enforce: "pre",
        transform(code, id) {
          if (id !== fixture) return;
          const wildcard = JSON.stringify("../../asset-packs/*/gallery.ts");
          if (!code.includes(wildcard)) throw Error("Catalog review glob changed");
          return { code: code.replace(wildcard, JSON.stringify(gallery)), map: null };
        },
      },
    ],
  }),
  configFile: false,
  envFile: false,
  publicDir: false,
  logLevel: "error",
  build: {
    target: "es2022",
    minify: false,
    write: false,
    lib: {
      entry: fixture,
      name: "ScenurgyAssetReview",
      formats: ["iife"],
    },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const bundle = (Array.isArray(built) ? built[0] : built).output.find(
  (output) => output.type === "chunk" && output.isEntry,
);
if (!bundle) throw Error("Missing native inspection bundle");

const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
let page, errors;
async function open() {
  if (page && !page.isClosed()) await page.close();
  page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  // In-memory response only. Camera recipes cannot ask for another URL.
  const base = "http://127.0.0.1/";
  await page.route("**/*", (route) => {
    switch (route.request().url()) {
      case base:
        return route.fulfill({
          contentType: "text/html; charset=utf-8",
          body: `<!doctype html><meta charset="utf-8"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas width="${viewport.width}" height="${viewport.height}"></canvas><script src="/review.js"></script>`,
        });
      case base + "review.js":
        return route.fulfill({
          contentType: "application/javascript; charset=utf-8",
          body: bundle.code,
        });
      default:
        return route.abort();
    }
  });
  await page.goto(base);
}

async function bound(promise, message) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error(message)), 90000);
    }),
  ]).finally(() => clearTimeout(timer));
}

try {
  await open();
  const registry = await bound(
    page.evaluate(() => window.ScenurgyAssetReview.list()),
    "Catalog did not load in the capture budget",
  );
  if (errors.length) throw Error(errors.join("\n"));
  await writeFile(
    resolve(dir, "catalog.json"),
    JSON.stringify({ ...registry, scope: scope ?? null }, null, 2) + "\n",
    {
      flag: "wx",
    },
  );
  if (source !== "--list") {
    const cards = registry.cards
      .filter((card) => card.pack === filter)
      .sort((a, b) => a.model.localeCompare(b.model));
    const frames =
      explicit ??
      readReviewPlan({
        version: 1,
        frames: cards
          .slice(Number(offset), Number(offset) + Number(limit))
          .map(({ pack, model }) => ({
            pack,
            model,
            preset: 0,
            file: model + ".jpg",
          })),
      });
    const framesRead = [];
    const report = {
      revision: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      clean: !execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim(),
      renderer: "Babylon / Chromium " + browser.version(),
      viewport: [viewport.width, viewport.height],
      scope: scope ?? null,
      frames: framesRead,
    };
    const journal = resolve(dir, "progress.jsonl");
    for (const frame of frames) {
      errors.length = 0;
      try {
        const { encoded, ...result } = await bound(
          page.evaluate((value) => window.ScenurgyAssetReview.capture(value), frame),
          "Native capture reached 90 seconds",
        );
        if (errors.length || !encoded) throw Error(errors.join("\n") || "Empty native framebuffer");
        const bytes = Buffer.from(encoded, "base64");
        await writeFile(resolve(dir, frame.file), bytes, { flag: "wx" });
        framesRead.push({
          frame,
          ...result,
          imageSha256: createHash("sha256").update(bytes).digest("hex"),
          state: "captured-review-required",
        });
      } catch (error) {
        framesRead.push({ frame, state: "failed", error: String(error.message ?? error) });
      }
      const row = framesRead.at(-1);
      // Preserve the evidence even if Chromium or the host dies later.
      await appendFile(journal, JSON.stringify(row) + "\n");
      console.log(row.state, frame.pack, frame.model, frame.file);
      if (row.state === "failed") await open();
    }
    await writeFile(resolve(dir, "report.json"), JSON.stringify(report, null, 2) + "\n", {
      flag: "wx",
    });
    // A successful screenshot still requires visual inspection. Never
    // silently skip an unsupported pack/asset or overwrite a reviewed image.
    if (framesRead.some((row) => row.state === "failed")) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
