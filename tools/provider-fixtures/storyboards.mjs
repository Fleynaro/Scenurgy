import { chromium } from "playwright";
import { createServer, runnerImport } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

/** Capture the real Asset Browser. Native gamepad probing crashes libudev
 * in some minimal Linux containers. Disable only that peripheral when the
 * caller opts in. Rendering, pose sampling and worker execution stay native. */
async function render(page, url, queue, output, angle) {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "getGamepads", { value: () => [] });
      const on = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (type, ...args) {
        if (type !== "gamepadconnected" && type !== "gamepaddisconnected")
          return on.call(this, type, ...args);
      };
    });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + "models.html?model=characters%2Fhuman&motion=1&capture=1");
  await page
    .waitForFunction(() => !!window.motionPreview, undefined, { timeout: 60000 })
    .catch(async (err) => {
      console.error(errors, (await page.locator("body").innerText()).slice(0, 600));
      throw err;
    });
  while (queue.length) {
    const id = queue.shift();
    const begin = Date.now();
    const data = await page.evaluate(
      async ({ id, angle }) => {
        const preview = window.motionPreview;
        await preview.load(id, "animations:human");
        const src = await preview.sheet(angle);
        const image = new Image();
        image.src = src;
        await image.decode();
        // The editor exports lossless PNG. Re-encode that same grid to bound
        // repository size. Each tile must contain a nonuniform framebuffer.
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0);
        const w = canvas.width / 5,
          h = canvas.height / 4;
        for (let i = 0; i < 20; i++) {
          const data = ctx.getImageData((i % 5) * w, Math.floor(i / 5) * h, w - 1, h - 24).data;
          let min = 255,
            max = 0;
          for (let j = 0; j < data.length; j += 64) {
            min = Math.min(min, data[j]);
            max = Math.max(max, data[j]);
          }
          if (max - min < 18) throw Error("Empty framebuffer at tile " + i);
        }
        return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
      },
      { id, angle },
    );
    if (errors.length) throw Error(errors.join("\n"));
    const name = id + (angle === "perspective" ? "" : "-" + angle) + ".jpg";
    await writeFile(resolve(output, name), Buffer.from(data, "base64"));
    console.log(name, Date.now() - begin, "ms");
  }
}
const {
  module: { presets },
} = await runnerImport(resolve("asset-packs/animations/catalog/index.ts"));
const ids = process.argv.slice(2);
const queue = ids.length ? ids : presets.map((p) => p.id);
for (const id of queue) if (!presets.some((p) => p.id === id)) throw Error("Unknown preset " + id);
const angle = process.env.SCENURGY_ANGLE ?? "perspective";
if (!["front", "right", "back", "left", "portrait", "perspective", "top", "bottom"].includes(angle))
  throw Error("Unknown view");
const output = resolve("asset-packs/animations/previews/storyboards");
await mkdir(output, { recursive: true });
const server = await createServer({
  server: { watch: null, hmr: false, port: 5179, host: "127.0.0.1" },
});
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
  try {
    const count = Math.min(
      queue.length,
      Math.max(1, Math.min(3, Number(process.env.SCENURGY_PAGES) || 1)),
    );
    await Promise.all(
      Array.from({ length: count }, async () => {
        const page = await browser.newPage({
          viewport: { width: 292, height: 324 },
          deviceScaleFactor: 1,
          reducedMotion: "reduce",
        });
        await render(page, url, queue, output, angle);
      }),
    );
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
