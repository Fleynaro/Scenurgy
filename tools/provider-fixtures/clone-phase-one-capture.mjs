import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
const base = process.argv[2] ?? "http://127.0.0.1:4356",
  dir = resolve(process.argv[3] ?? "test-results/clone-phase-one");
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ["--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
});
const ctx = await browser.newContext({
  viewport: { width: 1512, height: 960 },
  deviceScaleFactor: 1,
});
const page = await ctx.newPage(),
  errors = [],
  foreignMeshes = [];
page.on("request", (r) => {
  if (/\.(?:glb|gltf)(?:$|[?#])/i.test(r.url())) foreignMeshes.push(r.url());
});
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error("PAGE", e.message);
});
page.on("console", (m) => {
  if (m.type() === "error") console.error("CONSOLE", m.text().slice(0, 350));
});
try {
  await page.goto(base + "/models.html?model=star-wars%2Fclone-trooper-phase-i-draa", {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  });
  const ready = async () => {
    await page.waitForSelector('canvas[aria-label="3D model"][data-ready="true"]', {
      timeout: 200000,
    });
    await page.waitForTimeout(300);
  };
  await ready();
  if (
    !(await page
      .getByRole("heading", { name: "Clone Trooper · Phase I · Draa", exact: true })
      .isVisible())
  )
    throw Error("Wrong selected model on route");
  const canvas = page.getByLabel("3D model", { exact: true }),
    camera = page.getByLabel("Camera locations", { exact: true });
  const shot = async (name) => {
    const wait = page.waitForEvent("download", { timeout: 30000 });
    await page.getByRole("button", { name: "Save PNG", exact: true }).click();
    await (await wait).saveAs(join(dir, name + ".png"));
  };
  const capture = async (id, name = id) => {
    await camera.selectOption(id);
    await page.waitForFunction(
      (id) =>
        document
          .querySelector('canvas[aria-label="3D model"]')
          ?.getAttribute("data-camera-location") === id,
      id,
    );
    await ready();
    await shot(name);
    console.log("CAPTURE", name);
  };
  for (const id of ["front", "helmet", "profile", "back", "left", "action"]) await capture(id);
  await page.getByRole("button", { name: "Animate", exact: true }).click();
  const clip = page.getByLabel("Animation clip", { exact: true }),
    seek = page.getByLabel("Animation progress", { exact: true });
  for (const [id, t] of [
    ["walk", "18"],
    ["run", "30"],
    ["squat", "47"],
    ["turn", "24"],
  ]) {
    await clip.selectOption(id);
    const pause = page.getByRole("button", { name: "Pause animation", exact: true });
    await pause.click();
    await seek.fill(t);
    await page.waitForTimeout(350);
    await shot(id);
    console.log("CAPTURE", id, t);
  }
  const stat = await page.locator(".stage-info").innerText();
  console.log("STAGE", stat, "ERRORS", JSON.stringify(errors));
  const triangleCount = await page.locator(".stage-info").getAttribute("data-triangles");
  await writeFile(
    join(dir, "evidence.json"),
    JSON.stringify(
      { route: page.url(), status: stat, triangleCount, errors, foreignMeshes },
      null,
      2,
    ),
  );
  if (triangleCount !== "9034")
    throw Error("Expected the complete near reference stock, got " + triangleCount);
  if (foreignMeshes.length)
    throw Error("Unexpected runtime GLB/GLTF requests: " + foreignMeshes.join("; "));
  if (errors.length) throw Error("Babylon page reported errors: " + errors.join("; "));
} catch (e) {
  console.error(
    "STATUS",
    String(e),
    await page
      .locator("body")
      .innerText({ timeout: 5000 })
      .catch(() => ""),
  );
  await page.screenshot({ path: join(dir, "diagnostic.png") }).catch(() => {});
  throw e;
} finally {
  await browser.close();
}
