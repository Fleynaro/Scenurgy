import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

const [file, id, order, ...coordinates] = process.argv.slice(2);
const preset = Number(order);
const camera = coordinates.length ? coordinates.map(Number) : undefined;
if (
  !file?.endsWith(".jpg") ||
  !id ||
  !Number.isSafeInteger(preset) ||
  preset < 0 ||
  (camera &&
    (camera.length !== 7 ||
      !camera.every(Number.isFinite) ||
      camera[6] <= 0.01 ||
      camera[6] >= Math.PI))
)
  throw Error(
    "Usage: node tools/provider-fixtures/venator-render.mjs NEW.jpg MODEL PRESET_0 [eyeXYZ targetXYZ fov]",
  );
const built = await build({
  configFile: false,
  envFile: false,
  publicDir: false,
  logLevel: "error",
  build: {
    target: "es2022",
    minify: false,
    write: false,
    lib: {
      entry: resolve("tools/provider-fixtures/venator-render.ts"),
      name: "VenatorReview",
      formats: ["iife"],
    },
  },
});
const bundle = (Array.isArray(built) ? built[0] : built).output.find(
  (entry) => entry.type === "chunk" && entry.isEntry,
);
if (!bundle) throw Error("Missing fixture bundle");

const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1536, height: 864 },
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  // The loopback origin is served entirely in-memory, including bundled
  // provider sources. No host config, server, or additional URL is exposed.
  const origin = "http://127.0.0.1/";
  await page.route("**/*", (route) => {
    if (route.request().url() === origin)
      return route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas width="1536" height="864"></canvas><script src="/frame.js"></script>',
      });
    if (route.request().url() === origin + "frame.js")
      return route.fulfill({ contentType: "application/javascript", body: bundle.code });
    return route.abort();
  });
  await page.goto(origin);
  let handle;
  const { jpeg, ...facts } = await Promise.race([
    page.evaluate(({ id, preset, camera }) => window.VenatorReview.capture(id, preset, camera), {
      id,
      preset,
      camera,
    }),
    new Promise((_, reject) => {
      handle = setTimeout(() => reject(Error("Native capture reached its time budget")), 90000);
    }),
  ]).finally(() => clearTimeout(handle));
  if (errors.length || !jpeg) throw Error(errors.join("\n") || "Missing Babylon framebuffer bytes");
  await writeFile(resolve(file), Buffer.from(jpeg, "base64"), { flag: "wx" });
  console.log(browser.version(), id, preset, JSON.stringify(facts));
} finally {
  await browser.close();
}
