import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { v2Checkpoint } from "./terrain-v2-source";
import { v3Checkpoint } from "./terrain-v3-source";

/** @param page - Live terrain UI.
 * @returns Actual offscreen instancing work per handoff. Pooled species
 * have different budgets: compare the complete effective index workload,
 * not a mesh multiplier or a proposed number of owners. */
async function depthPass(page: Page) {
  const probe = await page.locator("#viewport").evaluateHandle((node) => {
    if (!(node instanceof HTMLCanvasElement)) throw Error("Missing viewport");
    const gl = node.getContext("webgl2");
    if (!gl) throw Error("Missing WebGL 2");
    const original = gl.drawElementsInstanced.bind(gl);
    const passes: [number, number][] = [];
    let pages = 0,
      triangles = 0;
    gl.drawElementsInstanced = (mode, count, type, offset, instances) => {
      original(mode, count, type, offset, instances);
      if (mode !== gl.TRIANGLES || !gl.getParameter(gl.FRAMEBUFFER_BINDING)) return;
      if (!pages)
        queueMicrotask(() => {
          passes.push([pages, triangles]);
          pages = triangles = 0;
        });
      pages++;
      triangles += (count / 3) * instances;
    };
    return {
      passes,
      close() {
        gl.drawElementsInstanced = original;
      },
    };
  });
  return {
    async check() {
      const expected = await page
        .locator("#status")
        .evaluate((node) => [
          Number(node.getAttribute("data-tree-draw-meshes")),
          Number(node.getAttribute("data-tree-triangles")),
        ]);
      await expect
        .poll(() => probe.evaluate((p) => p.passes), { timeout: 10000 })
        .toContainEqual(expected);
      await probe.evaluate((p) => {
        p.passes.length = 0;
      });
    },
    async close() {
      await probe.evaluate((p) => {
        p.close();
      });
      await probe.dispose();
    },
  };
}

/** @param page - A fresh terrain or restored session after public generation.
 * @returns Its actual keyboard/gesture surface; fail rather than poking an internal scene. */
async function enter(page: Page) {
  const button = page.getByRole("button", { name: "Free flight" });
  await expect(button).toBeVisible({ timeout: 45000 });
  await button.click();
  await expect(page.locator("#viewport")).toBeFocused();
  const extension = page.getByRole("button", { name: "Extend terrain" });
  await expect(extension).toBeVisible();
  return extension;
}

for (const cover of [false, true]) {
  test(
    (cover ? "Optional ground cover: " : "") +
      "G follows signed motion with one worker, retains window overlap and recovers a verified spectator bookmark",
    async ({ page, context }, info) => {
      await context.addInitScript(() => {
        Object.defineProperty(navigator, "hardwareConcurrency", { value: 1 });
      });
      const errors: Error[] = [];
      page.on("pageerror", (e) => errors.push(e));
      await page.goto("/world.html");
      await page.getByLabel("World seed").fill("41017");
      await page.getByRole("button", { name: "Generate world", exact: true }).click();
      const status = page.locator("#status");
      await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
      const worker = page.workers()[0];
      const id = await status.getAttribute("data-world-id");
      const g = await enter(page);
      const depth = await depthPass(page);
      const detail = page.getByRole("checkbox", { name: "Ground cover" });
      await expect(detail).toBeVisible();
      await expect(detail).not.toBeChecked();
      if (cover) {
        await detail.press("Space");
        await expect(detail).toBeChecked();
        await expect(detail).toHaveAccessibleDescription("New terrain · view only");
        await page.screenshot({ path: info.outputPath("expansion-choice.png") });
      }
      await page.keyboard.press("Control+g");
      await expect(g).toHaveAttribute("data-expansion", "off");
      await page.keyboard.press("g");
      await expect(g).toHaveAttribute("data-expansion", "streaming", { timeout: 40000 });
      await expect(page.locator("#viewport")).toBeFocused();
      await expect(detail).toHaveCount(0);
      await expect(status).toHaveAttribute("data-flight-streaming", "true");
      await expect(status).toHaveAttribute("data-resident-tiles", "25");
      await expect(status).toHaveAttribute("data-flight-loads", "25");
      await expect(status).toHaveAttribute("data-flight-peak-preparing", "1");
      await expect(status).toHaveAttribute("data-world-revision", "1");
      await expect(status).toHaveAttribute("data-collision-ready", "false");
      await expect(status).toHaveAttribute("data-resident-bodies", "0");
      await expect(status).toHaveAttribute("data-flight-canopy", "full");
      await expect(status).toHaveAttribute(
        "data-flight-recipe",
        cover
          ? "053295d072b379d71c3319fbb93218a350260747282dec9993e4f0f294881a78"
          : "4d1329b5bd91482787fe3608c4d97a589b2379c53aa7c3207af167c11625d0d6",
      );
      await expect(status).toHaveAttribute("data-canopy-draws", "7");
      await expect(status).toHaveAttribute("data-canopy-instances", "198");
      await expect(status).toHaveAttribute("data-canopy-triangles", "46254");
      if (cover) {
        await expect(status).toHaveAttribute("data-cover-draws", "10");
        await expect(status).toHaveAttribute("data-cover-instances", "1255");
        await expect(status).toHaveAttribute("data-cover-triangles", "39918");
      } else expect(await status.getAttribute("data-cover-instances")).toBeNull();
      await depth.check();
      await page.screenshot({ path: info.outputPath("expansion-entry.png") });
      const initial = Number(await status.getAttribute("data-flight-x"));
      await page.keyboard.down("d");
      try {
        await expect
          .poll(async () => Number(await status.getAttribute("data-flight-x")), { timeout: 25000 })
          .toBeLessThan(initial);
        await expect(page.locator("[data-position]")).toHaveAttribute("data-position", /^-/, {
          timeout: 15000,
        });
      } finally {
        await page.keyboard.up("d");
      }
      await expect(g).toHaveAttribute("data-expansion", "streaming", { timeout: 25000 });
      expect(Number(await status.getAttribute("data-flight-loads"))).toBeGreaterThan(25);
      expect(Number(await status.getAttribute("data-flight-loads"))).toBeLessThan(
        Number(await status.getAttribute("data-flight-windows")) * 25,
      );
      expect(Number(await status.getAttribute("data-flight-units"))).toBe(25);
      expect(Number(await status.getAttribute("data-flight-bytes"))).toBeLessThanOrEqual(
        25 * 512 * 1024,
      );
      const position = page.locator("[data-position]");
      await expect(position).toHaveAttribute("data-position", /^-/, { timeout: 10000 });
      const saved = await position.getAttribute("data-position");
      const recipe = await status.getAttribute("data-flight-recipe");
      const focus = await status.evaluate((node) => [
        node.getAttribute("data-flight-x"),
        node.getAttribute("data-flight-z"),
      ]);
      if (!id || !saved || !recipe) throw Error("Missing signed frame or World");
      const covers = await status.getAttribute("data-cover-instances");
      const count = await status.getAttribute("data-canopy-instances");
      if (!count) throw Error("Missing active grove");
      await depth.check();
      await depth.close();
      await page.screenshot({ path: info.outputPath("expansion-west.png") });
      await page.getByRole("button", { name: "Exit flight" }).click();
      await expect(status).toHaveText("Terrain ready", { timeout: 20000 });
      await expect(status).toHaveAttribute("data-resident-tiles", "2");
      expect(await status.getAttribute("data-flight-canopy")).toBeNull();
      expect(await status.getAttribute("data-cover-instances")).toBeNull();
      await expect(status).toHaveAttribute("data-collision-ready", "true");
      expect(page.workers()).toHaveLength(1);
      expect(page.workers()[0]).toBe(worker);
      await page.getByRole("button", { name: "Save checkpoint" }).click();
      await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
        "Checkpoint saved.",
      );
      await page.getByRole("button", { name: "Close world" }).click();
      await expect.poll(() => page.workers().length).toBe(0);

      const cold = await context.newPage();
      cold.on("pageerror", (e) => errors.push(e));
      await cold.goto("/");
      await cold.getByRole("link", { name: "Continue" }).click();
      const resumed = await enter(cold);
      await expect(cold.getByRole("checkbox", { name: "Ground cover" })).toHaveCount(0);
      await resumed.click();
      await expect(resumed).toHaveAttribute("data-expansion", "streaming", { timeout: 40000 });
      await expect(cold.locator("#status")).toHaveAttribute("data-world-id", id);
      await expect(cold.locator("#status")).toHaveAttribute("data-flight-recipe", recipe);
      await expect(cold.locator("#status")).toHaveAttribute("data-flight-canopy", "full");
      await expect(cold.locator("#status")).toHaveAttribute("data-canopy-instances", count);
      expect(await cold.locator("#status").getAttribute("data-cover-instances")).toBe(covers);
      await expect(cold.locator("[data-position]")).toHaveAttribute("data-position", saved);
      expect(
        await cold
          .locator("#status")
          .evaluate((node) => [
            node.getAttribute("data-flight-x"),
            node.getAttribute("data-flight-z"),
          ]),
      ).toEqual(focus);
      await cold.screenshot({ path: info.outputPath("expansion-cold.png") });
      await cold.getByRole("button", { name: "Reset view" }).click();
      await expect(resumed).toHaveAttribute("data-expansion", "off");
      await cold.keyboard.press("g");
      await cold.keyboard.press("Escape");
      await expect(cold.locator("#status")).toHaveAttribute("data-flight-streaming", "false");
      await expect(cold.locator("#status")).toHaveAttribute("data-collision-ready", "true", {
        timeout: 20000,
      });
      expect(errors).toEqual([]);
    },
  );
}

test("G installs real cut-bank cave triangles outside the committed core and retires their projection on exit", async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("/world.html");
  await page.getByLabel("World seed").fill("50103");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.locator("#status");
  await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
  const extension = await enter(page);
  await page.keyboard.press("g");
  await expect(extension).toHaveAttribute("data-expansion", "streaming", { timeout: 40000 });
  await expect(status).toHaveAttribute("data-flight-cave-triangles", /^[1-9][0-9]+$/);
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-resident-bodies", "0");
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(status).toHaveAttribute("data-collision-ready", "true", { timeout: 20000 });
  expect(await status.getAttribute("data-flight-cave-triangles")).toBeNull();
  expect(errors).toEqual([]);
});

for (const [label, checkpoint] of [
  ["pre-canopy checkpoint on v2", v2Checkpoint],
  ["pre-cover checkpoint on v3", v3Checkpoint],
] as const) {
  const stock = checkpoint === v3Checkpoint;
  test(
    "Continue keeps an actual " + label + " including position and forest",
    async ({ page }, info) => {
      await page.goto("/");
      await page.evaluate(
        async (records) =>
          new Promise<void>((resolve, reject) => {
            const open = indexedDB.open("scenurgy.root-checkpoints", 1);
            open.onupgradeneeded = () => open.result.createObjectStore("checkpoints");
            open.onerror = () => {
              reject(open.error ?? Error("Fixture storage failed"));
            };
            open.onsuccess = () => {
              const db = open.result;
              const tx = db.transaction("checkpoints", "readwrite");
              for (const { key, value } of records)
                tx.objectStore("checkpoints").add(value, typeof key === "string" ? key : [...key]);
              tx.oncomplete = () => {
                db.close();
                resolve();
              };
              tx.onabort = () => {
                db.close();
                reject(tx.error ?? Error("Restore fixture aborted"));
              };
            };
          }),
        checkpoint,
      );
      await page.reload();
      await page.getByRole("link", { name: "Continue" }).click();
      const g = await enter(page);
      await expect(page.getByRole("checkbox", { name: "Ground cover" })).toHaveCount(0);
      await g.click();
      await expect(g).toHaveAttribute("data-expansion", "streaming", { timeout: 40000 });
      const status = page.locator("#status");
      await expect(status).toHaveAttribute(
        "data-world-id",
        checkpoint[0].value.checkpoint.head.world,
      );
      await expect(status).toHaveAttribute(
        "data-flight-recipe",
        checkpoint[1].value.viewpoint.witness,
      );
      expect(await status.getAttribute("data-flight-canopy")).toBe(stock ? "full" : null);
      expect(await status.getAttribute("data-cover-instances")).toBeNull();
      await expect(status).toHaveAttribute("data-flight-x", "-1");
      await expect(status).toHaveAttribute("data-flight-z", "-2");
      await expect(status).toHaveAttribute("data-flight-bytes", stock ? "2966080" : "1166784");
      await expect(status).toHaveAttribute("data-tree-instances", "257");
      await expect(status).toHaveAttribute("data-tree-triangles", stock ? "66368" : "32896");
      await expect(status).toHaveAttribute("data-tree-draw-meshes", stock ? "13" : "36");
      await expect(status).toHaveAttribute("data-triangles", "20898");
      await expect(status).toHaveAttribute("data-water-triangles", "1365");
      await expect(page.locator("[data-position]")).toHaveAttribute(
        "data-position",
        checkpoint[1].value.viewpoint.centre.join(","),
      );
      await page.screenshot({ path: info.outputPath("expansion-legacy.png") });
      await page.getByRole("button", { name: "Exit flight" }).click();
      await expect(status).toHaveAttribute("data-collision-ready", "true", { timeout: 20000 });
    },
  );
}

test("small viewport requests only real far stock and retires all counters", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 704, height: 456 });
  await page.goto("/world.html");
  await page.getByLabel("World seed").fill("41017");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.locator("#status");
  await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
  const g = await enter(page);
  const depth = await depthPass(page);
  await page.keyboard.press("g");
  await expect(g).toHaveAttribute("data-expansion", "streaming", { timeout: 40000 });
  await expect(status).toHaveAttribute("data-flight-canopy", "compact");
  await expect(status).toHaveAttribute(
    "data-flight-recipe",
    "4d1329b5bd91482787fe3608c4d97a589b2379c53aa7c3207af167c11625d0d6",
  );
  await expect(status).toHaveAttribute("data-canopy-instances", "198");
  await expect(status).toHaveAttribute("data-canopy-draws", "3");
  await expect(status).toHaveAttribute("data-canopy-triangles", "31152");
  await depth.check();
  await depth.close();
  await page.screenshot({ path: info.outputPath("expansion-compact.png") });
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(status).toHaveAttribute("data-collision-ready", "true", { timeout: 20000 });
  for (const key of ["flight-canopy", "canopy-instances", "canopy-draws", "canopy-triangles"])
    expect(await status.getAttribute("data-" + key)).toBeNull();
});

test.describe("Touch extension", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("tap ground cover before G on an independent seed without editing World", async ({
    page,
  }, info) => {
    await page.goto("/world.html");
    await page.getByLabel("World seed").fill("815219");
    await page.getByRole("button", { name: "Generate world", exact: true }).tap();
    const status = page.locator("#status");
    await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
    const hash = await status.getAttribute("data-request-hash");
    await page.getByRole("button", { name: "Free flight" }).tap();
    const box = page.getByRole("checkbox", { name: "Ground cover" });
    await expect(box).not.toBeChecked();
    await page.getByText("New terrain · view only").tap();
    await expect(box).toBeChecked();
    await page.screenshot({ path: info.outputPath("extension-choice-touch.png") });
    const extend = page.getByRole("button", { name: "Extend terrain" });
    await extend.tap();
    await expect(extend).toHaveAttribute("data-expansion", "streaming", { timeout: 45000 });
    await expect(box).toHaveCount(0);
    await expect(status).toHaveAttribute("data-flight-canopy", "compact");
    await expect(status).toHaveAttribute("data-cover-instances", /^[1-9][0-9]+$/);
    await expect(status).toHaveAttribute("data-cover-draws", /^[1-4]$/);
    expect(Number(await status.getAttribute("data-cover-triangles"))).toBeLessThanOrEqual(83200);
    expect(await status.getAttribute("data-request-hash")).toBe(hash);
    await expect(status).toHaveAttribute("data-world-revision", "1");
    await expect(status).toHaveAttribute("data-resident-bodies", "0");
    await page.screenshot({ path: info.outputPath("extension-ground-touch.png") });
    await page.getByRole("button", { name: "Exit flight" }).tap();
    await expect(status).toHaveAttribute("data-collision-ready", "true", { timeout: 20000 });
    expect(await status.getAttribute("data-cover-instances")).toBeNull();
  });
});
