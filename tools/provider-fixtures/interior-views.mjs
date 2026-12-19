import { renderContactSheet } from "./contact-sheet.ts";
import { chromium } from "@playwright/test";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";

// Use the running Vite workspace so the actual lazy cards, shaders and
// renderer resolve through the same module graph as the Models workbench.
const [pack, model, index = "0"] = process.argv.slice(2);
if (![pack, model].every((v) => v && /^[a-z0-9-]+$/u.test(v)) || !/^\d+$/u.test(index))
  throw Error("Expected pack, model and optional preset index");
const out = resolve("test-results", "interiors", pack, model, index);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  page.on("pageerror", (error) => console.error(error));
  page.on("console", (event) => {
    if (event.type() === "error") console.error(event.text());
  });
  await page.route("**/interior-fixture.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<body style="margin:0"><canvas style="width:800px;height:500px"></canvas></body>',
    }),
  );
  await page.goto("http://127.0.0.1:5186/interior-fixture.html");
  // Some building programmes are explicit native vector providers without
  // a Models card. Load their ordinary request and camera stations as data.
  const fixture = process.argv.includes("--pins")
    ? JSON.parse(
        await readFile(resolve("asset-packs", pack, model, "interior-views.json"), "utf8"),
      )[Number(index)]
    : undefined;
  const resolver = "/@fs/" + resolve("asset-packs", "generation", "index.ts").replaceAll("\\", "/");
  const source = "/@fs/" + resolve("asset-packs", pack, model, "gallery.ts").replaceAll("\\", "/");
  await page.evaluate(
    async ({ source, index, model, resident, fixture, resolver }) => {
      const [{ createViewer }, provider] = await Promise.all([
        import("/gallery/rendering/index.ts"),
        import(fixture ? resolver : source),
      ]);
      const canvas = document.querySelector("canvas");
      const viewer = createViewer(canvas, () => {});
      viewer.setOptions({
        light: "studio",
        grid: false,
        wireframe: false,
        rotate: false,
        isolate: false,
        intensity: 1,
        quality: "hd",
      });
      const card = provider.default?.[0];
      const build = fixture ? provider.createResolver([], { domain: "exterior" }) : undefined;
      const native = async (lod) => {
        const { asset, issue } = await build({
          ...fixture.request,
          lod: ["near", "mid", "far"].indexOf(lod),
        });
        if (!asset) throw Error(JSON.stringify(issue));
        return { meshes: asset.meshes, cameraLocations: fixture.views };
      };
      window.install = async (lod) => {
        const values = { ...card?.presets[Number(index)].values, interior: true, lod };
        const { seed, lod: distance, cutaway, ...pins } = values;
        const m = fixture
          ? await native(lod)
          : resident
            ? await (
                await import(source.replace("/" + model + "/gallery.ts", "/gallery.ts"))
              ).residentInteriors[model](pins, seed, ["near", "mid", "far"].indexOf(distance))
            : await card.build(values);
        viewer.setModel(m, true);
        await viewer.draw();
        return {
          locations: viewer.cameraLocations.map((x) => x.id),
          triangles: m.meshes.reduce((n, b) => n + b.indices.length / 3, 0),
          bytes: m.meshes.reduce(
            (n, b) =>
              n +
              b.positions.byteLength +
              b.normals.byteLength +
              b.indices.byteLength +
              (b.colors?.byteLength ?? 0),
            0,
          ),
          draws: viewer.reviewStats().drawCalls,
        };
      };
      window.paint = async (view) => {
        if (viewer.cameraLocations.some((x) => x.id === view)) viewer.cameraLocation(view);
        else viewer.camera(view);
        await viewer.draw();
        return canvas.toDataURL("image/png").split(",")[1];
      };
      window.release = () => viewer.dispose();
    },
    { source, index, model, fixture, resolver, resident: process.argv.includes("--resident") },
  );
  const images = [];
  for (const lod of ["near", "mid", "far"]) {
    const stats = await page.evaluate((lod) => window.install(lod), lod);
    console.log(lod, stats);
    for (const view of ["front", "back", "left", "right", "perspective", ...stats.locations]) {
      const bytes = await page.evaluate((view) => window.paint(view), view);
      const file = lod + "-" + view + ".png",
        data = Buffer.from(bytes, "base64");
      await writeFile(resolve(out, file), data);
      images.push({
        file,
        provider: model,
        family: lod,
        view,
        width: data.readUInt32BE(16),
        height: data.readUInt32BE(20),
      });
    }
  }
  await page.evaluate(() => window.release());
  await renderContactSheet(out, images, pack + " / " + model + " / " + index + " / HD studio");
} finally {
  await browser.close();
}
