import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { WorldGenesis } from "@scenurgy/world";
import type { SiteSample } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists/input";

/** A public authored command, not an adapter to private renderer controls.
 * @param page - Normal player. @param unsupported - Require an outward wet route with no bank. */
async function launch(page: Page, unsupported = false) {
  await page.goto("/world.html?type=site");
  await page.getByLabel("World seed").fill("127");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled({ timeout: 30000 });
  const source = JSON.parse(await input.inputValue()) as WorldGenesis & { commandId: string };
  const size = 15,
    samples: SiteSample[] = [];
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      if ((x === 0 || x === size - 1 || z === 0 || z === size - 1) && z !== 7)
        samples.push({ at: [x, z], layer: "water", value: 0 });
    }
  const sketch = siteDraft(source, {
    size,
    cellSize: 2,
    style: { period: 0.33, richness: 0.73, hue: 70 },
    relief: unsupported ? 0 : 2.3,
    vegetation: 0.36,
    rivers: 0,
    lakes: 0,
    samples,
    links: [],
    items: [{ id: "gate", form: "lamp", pin: [7, 12] }],
    features: [{ id: "spindle", kind: "river" }],
    courses: [
      {
        id: "public",
        layer: "road",
        vertices: unsupported
          ? [
              [0, 6],
              [0, 8],
            ]
          : [
              [0, 2],
              [4, 2],
            ],
      },
    ],
  });
  await input.fill(JSON.stringify({ ...sketch, commandId: source.commandId }));
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  await expect(page.locator("#status")).toHaveText("1 object ready", { timeout: 60000 });
}
/** @param page - Any verified site, initially created or cold-restored. */
async function expand(page: Page) {
  await page.getByRole("button", { name: "Free flight" }).click({ timeout: 60000 });
  await expect(page.locator("#viewport")).toBeFocused();
  await page.keyboard.press("g");
  return page.getByRole("button", { name: "Extend terrain" });
}
test("Composer continues a required road and named river, then cold-reopens the same fully charged native block set", async ({
  page,
  context,
}, info) => {
  test.setTimeout(180000);
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await launch(page);
  const status = page.locator("#status");
  const id = await status.getAttribute("data-world-id");
  const g = await expand(page);
  await expect(g).toHaveAttribute("data-expansion", "streaming", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-frontier-blocks", "25");
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-frontier-ports", "3");
  await expect(status).toHaveAttribute("data-frontier-signature", /^[a-f0-9]{64}$/);
  await page.screenshot({ path: info.outputPath("site-extension.png") });
  const start = Number(await status.getAttribute("data-frontier-x"));
  // Turn west, stay above the committed bank, then sight the signed river
  // and its companion road. Both angular changes use the public pointer gesture.
  const look = async (dx: number, dy: number) => {
    const v = await page.locator("#viewport").boundingBox();
    if (!v) throw Error("Inactive flight viewport");
    const x = v.x + v.width / 2,
      y = v.y + v.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 3 });
    await page.mouse.up();
  };
  await look(-145, -122);
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  try {
    // Aim for a physical waypoint rather than holding the key while the worker
    // proves coverage. Otherwise a faster machine would miss the authored seam.
    await expect
      .poll(
        async () =>
          Number(
            (await page.locator("[data-position]").getAttribute("data-position"))?.split(",")[0],
          ),
        { timeout: 45000, intervals: [80] },
      )
      .toBeLessThan(-18);
  } finally {
    await page.keyboard.up("w");
    await page.keyboard.up("Shift");
  }
  await expect(g).toHaveAttribute("data-expansion", "streaming", { timeout: 60000 });
  expect(Number(await status.getAttribute("data-frontier-x"))).toBeLessThan(start - 1);
  await expect(status).toHaveAttribute("data-frontier-signature", /^[a-f0-9]{64}$/);
  await look(210, 143);
  await page.screenshot({ path: info.outputPath("site-extension-next.png") });
  const attributes = await status.evaluate((n) => Object.fromEntries(Object.entries(n.dataset)));
  const position = await page.locator("[data-position]").getAttribute("data-position");
  expect(Number(attributes.frontierLoads)).toBeGreaterThan(25);
  expect(Number(attributes.frontierUnits)).toBe(25);
  expect(Number(attributes.frontierRoads)).toBeGreaterThan(0);
  expect(Number(attributes.frontierWater)).toBeGreaterThan(0);
  expect(Number(attributes.frontierJoined)).toBeGreaterThan(1);
  if (attributes.frontierWindowCutBytes !== undefined) {
    for (const k of [
      "frontierSurveyCutBytes",
      "frontierWindowCutBytes",
      "frontierSurveyCutFaces",
      "frontierWindowCutFaces",
    ])
      expect(Number(attributes[k]), k).toBeGreaterThan(0);
    expect(Number(attributes.frontierWindowCutBytes)).toBeLessThanOrEqual(25 * 512 * 1024);
    expect(Number(attributes.frontierSurveyCutBytes)).toBeLessThanOrEqual(512 * 1024);
  }
  expect(page.workers()).toHaveLength(1);
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(status).not.toHaveAttribute("data-frontier-active", "true");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  expect(await status.getAttribute("data-frontier-window-cut-bytes")).toBeNull();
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
  const resumed = await expand(cold);
  await expect(resumed).toHaveAttribute("data-expansion", "streaming", { timeout: 45000 });
  const after = cold.locator("#status");
  await expect(after).toHaveAttribute("data-frontier-signature", /^[a-f0-9]{64}$/);
  const recovered = await after.evaluate((n) => Object.fromEntries(Object.entries(n.dataset)));
  for (const k of [
    "frontierSource",
    "frontierSignature",
    "frontierRecipe",
    "frontierX",
    "frontierZ",
    "frontierWater",
    "frontierRoads",
    "frontierJoined",
    "frontierBodies",
    "frontierSurveyCutBytes",
    "frontierWindowCutBytes",
    "frontierSurveyCutFaces",
    "frontierWindowCutFaces",
  ]) {
    expect(recovered[k], k).toBe(attributes[k]);
  }
  expect(recovered.worldId).toBe(id);
  expect(recovered.worldRevision).toBe("1");
  expect(recovered.collisionReady).toBe("true");
  expect(await cold.locator("[data-position]").getAttribute("data-position")).toBe(position);
  await cold.screenshot({ path: info.outputPath("site-extension-reopened.png") });
  await cold.getByRole("button", { name: "Reset view" }).click();
  await expect(resumed).toHaveAttribute("data-expansion", "off");
  expect(errors).toEqual([]);
});

test("a wet outward route without a second bearing never becomes a partial extension", async ({
  page,
}) => {
  await launch(page, true);
  const g = await expand(page);
  await expect(g).toHaveAttribute("data-expansion", "blocked", { timeout: 30000 });
  await expect(g).toContainText("without a dry bearing");
  const status = page.locator("#status");
  await expect(status).toHaveAttribute("data-frontier-refusal", "MissingBearing");
  await expect(status).not.toHaveAttribute("data-frontier-active", "true");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await page.keyboard.press("Escape");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveText("1 object ready");
});
