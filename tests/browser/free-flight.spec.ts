import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** @param page - Real player route with a renderer installed after public admission.
 * @returns The inspector and live position readout after the full-screen layout settles. */
async function startFlight(page: Page) {
  const enter = page.getByRole("button", { name: "Free flight" });
  await expect(enter).toBeVisible({ timeout: 45_000 });
  await enter.click();
  const viewport = page.locator("#viewport");
  await expect(page.getByRole("dialog", { name: "Free flight" })).toBeVisible();
  await expect
    .poll(
      () =>
        viewport.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return (
            rect.x === 0 &&
            rect.y === 0 &&
            rect.width === window.innerWidth &&
            rect.height === window.innerHeight
          );
        }),
      { timeout: 20_000 },
    )
    .toBe(true);
  await expect(viewport).toBeFocused();
  const position = page.locator("[data-position]");
  const inspector = page.getByLabel("Object inspector");
  return { viewport, position, inspector, enter };
}

test("one document opens the composer, history, demo and menu and retires a busy launch", async ({
  page,
}) => {
  await page.goto("/");
  const origin = await page.evaluate(() => performance.timeOrigin);
  await page.getByRole("link", { name: "World composer" }).click();
  await expect(page.getByLabel("World type")).toHaveValue("site");
  await page.goBack();
  await expect(page.getByRole("navigation", { name: "Main menu" })).toBeVisible();
  await page.goForward();
  await expect(page.getByLabel("World type")).toHaveValue("site");
  await page.evaluate(() => {
    document.querySelector<HTMLFormElement>("#world-form")?.requestSubmit();
    document.querySelector<HTMLAnchorElement>(".workspace-back")?.click();
  });
  await page.getByRole("link", { name: "Explore terrain demo" }).click();
  await expect(page.getByRole("status", { name: "Terrain status" })).toHaveText("Terrain ready", {
    timeout: 45_000,
  });
  await expect(page.getByRole("button", { name: "Free flight" })).toBeVisible();
  await page.getByRole("link", { name: "Main menu" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page.getByRole("status", { name: "World status" })).toContainText("No saved world");
  await expect(page.getByLabel("World type")).toHaveValue("terrain");
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
});

test("free flight selects a real table, clears misses, moves, resets and restores one World", async ({
  page,
}, info) => {
  await page.goto("/");
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  await page.getByRole("link", { name: "New world" }).click();
  await page.getByLabel("World type").selectOption("furnishing");
  await page.getByLabel("World seed").fill("41001");
  await page.screenshot({ path: info.outputPath("generator.png") });
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.locator("#status");
  await expect(status).toHaveAttribute("data-lod-ready", "true", { timeout: 45_000 });
  const identity = () =>
    status.evaluate((node) => {
      const { worldId, timeline, recipe, worldRevision } = node.dataset;
      return { worldId, timeline, recipe, worldRevision };
    });
  const initial = await identity();
  expect(initial.worldRevision).toBe("1");
  const worker = page.workers()[0];
  const { viewport, position, inspector, enter } = await startFlight(page);
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.fullscreenElement?.contains(document.querySelector("#viewport")),
      ),
    )
    .toBe(true);
  await expect(inspector).toContainText("Select a surface");
  const origin = await position.getAttribute("data-position");
  if (!origin) throw Error("Missing flight origin");
  await viewport.click();
  await expect(inspector).toContainText("layout:worktop");
  await expect(inspector).toContainText("interior:Tabletop");
  await expect(inspector).toContainText("interior:oakOil");
  await expect(inspector.locator(".hit-point dd").nth(1)).toHaveText("0.75");
  // A press on an overlaid control must never forward a second pick into the world.
  const toggle = page.getByRole("button", { name: "Toggle inspector" });
  await toggle.click();
  await expect(inspector).toBeHidden();
  await toggle.click();
  await expect(inspector).toContainText("layout:worktop");
  await page.screenshot({ path: info.outputPath("flight-inspector.png") });
  await viewport.click({ position: { x: 30, y: 130 } });
  await expect(inspector).toContainText("Select a surface");
  await page.mouse.move(630, 390);
  await page.mouse.down();
  await page.mouse.move(710, 410, { steps: 4 });
  await page.mouse.up();
  await expect(inspector).toContainText("Select a surface");
  await page.keyboard.down("w");
  try {
    await expect(position).not.toHaveAttribute("data-position", origin);
  } finally {
    await page.keyboard.up("w");
  }
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(position).toHaveAttribute("data-position", origin);
  await viewport.click();
  await expect(inspector).toContainText("layout:worktop");
  await page.getByRole("button", { name: "Clear selection" }).click();
  await expect(inspector).toContainText("Select a surface");
  await page.keyboard.press("Escape");
  await expect(enter).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await viewport.click();
  await expect(status).toContainText("Assigned seats");
  await startFlight(page);
  await page.evaluate(async () => {
    await document.exitFullscreen();
  });
  await expect(enter).toBeVisible();
  expect(await identity()).toEqual(initial);
  expect(page.workers()).toHaveLength(1);
  expect(page.workers()[0]).toBe(worker);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
});

test("denied fullscreen keeps site inspection usable and resumes the original walker", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    HTMLElement.prototype.requestFullscreen = () =>
      Promise.reject(new TypeError("Embedded document"));
  });
  await page.goto("/world.html?type=site");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByLabel("New object name").fill("drafting-bench");
  await page.getByLabel("Goal or object").selectOption("table");
  await page.getByRole("button", { name: "Add to sketch" }).click();
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.locator("#status");
  await expect(status).toHaveText("1 object ready", { timeout: 45_000 });
  await page.getByLabel("Camera target").selectOption("drafting-bench");
  const { viewport, inspector } = await startFlight(page);
  await viewport.click();
  await expect(inspector).toContainText("drafting-bench");
  await expect(inspector).toContainText("Placement");
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  await page.screenshot({ path: info.outputPath("site-inspector.png") });
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(status).toHaveAttribute("data-focus-target", "drafting-bench");
  await page.getByRole("button", { name: "Walk on ground" }).click();
  await expect(status).toHaveAttribute("data-view", "walking", { timeout: 15000 });
  const { position } = await startFlight(page);
  const start = await position.getAttribute("data-position");
  if (!start) throw Error("Missing flight origin");
  await page.keyboard.press("e");
  await expect(position).not.toHaveAttribute("data-position", start);
  await page.keyboard.press("Escape");
  await expect(status).toHaveAttribute("data-view", "walking");
  const again = await startFlight(page);
  await expect(again.position).toHaveAttribute("data-position", start);
  await page.getByRole("button", { name: "Exit flight" }).click();
  await page.getByRole("button", { name: "Return to orbit" }).click();
  await expect(status).toHaveAttribute("data-view", "perspective");
});

test.describe("touch flight", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("terrain tap resolves the installed layer and movement uses the on-screen controls", async ({
    page,
  }, info) => {
    await page.goto("/world.html");
    await page.getByRole("button", { name: "Generate world", exact: true }).tap();
    const { inspector, position, viewport } = await startFlight(page);
    await expect(inspector).toBeHidden();
    await viewport.tap();
    await expect(inspector).toContainText("Cell");
    await expect(inspector).toContainText("Material");
    await page.screenshot({ path: info.outputPath("mobile-terrain.png") });
    const start = await position.getAttribute("data-position");
    if (!start) throw Error("Missing flight origin");
    await page.getByRole("button", { name: "Fly up" }).tap();
    await expect(position).not.toHaveAttribute("data-position", start);
    await page.getByRole("button", { name: "Exit flight" }).tap();
    await expect(page.locator("#status")).toHaveAttribute("data-resident-tiles", "2");
  });
});

test("a passage can be inspected in flight without installing native contacts", async ({
  page,
}) => {
  await page.route(/\.wasm(?:\?|$)/u, (route) => route.abort("failed"));
  await page.goto("/world.html?type=terrain-portal");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const { viewport, inspector } = await startFlight(page);
  await viewport.click();
  await expect(inspector).toContainText("rock:section");
  await expect(inspector).toContainText("rock:stone");
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(page.locator("#status")).toHaveAttribute("data-walk-mode", "unavailable");
  await expect(page.getByRole("button", { name: "Walk on ground" })).toHaveCount(0);
});
