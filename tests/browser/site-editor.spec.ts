import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

/** @param page - Normal player route. @param x - Zero-based column. @param z - Zero-based row. */
const cell = (page: Page, x: number, z: number) =>
  page.getByRole("gridcell", { name: new RegExp("^Cell " + String(x) + ", " + String(z) + " ·") });

test("site sketch turns painted overlaps, named pins and relationships into reviewed public JSON", async ({
  page,
}, info) => {
  await page.goto("/world.html");
  await page.getByLabel("World type").selectOption("site");
  const grid = page.getByRole("grid", { name: "Site grid" });
  await expect(grid).toHaveAttribute("aria-rowcount", "25");
  await page.locator("#sketch").screenshot({ path: info.outputPath("site-composer-desktop.png") });
  await page.getByRole("button", { name: "Start empty" }).click();
  await cell(page, 2, 3).scrollIntoViewIfNeeded();
  const a = await cell(page, 2, 3).boundingBox(),
    b = await cell(page, 6, 3).boundingBox();
  if (!a || !b) throw Error("Missing site cells");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 1 });
  await page.mouse.up();
  for (let x = 2; x <= 6; x++) await expect(cell(page, x, 3)).toHaveAccessibleName(/Water 1/);
  await page.getByRole("button", { name: "Undo edit" }).click();
  for (let x = 2; x <= 6; x++) await expect(cell(page, x, 3)).toHaveAccessibleName(/Unpainted/);
  await cell(page, 4, 4).click();
  await page.getByRole("button", { name: "Road", exact: true }).click();
  await grid.focus();
  await grid.press("Space");
  await expect(cell(page, 4, 4)).toHaveAccessibleName(/Water 1.*Road 1/);
  await page.getByLabel("Goal or object").selectOption("trade");
  await page.getByLabel("New object name").fill("harbour");
  await page.getByRole("button", { name: "Add to sketch" }).click();
  await page.getByRole("button", { name: "Place pin" }).click();
  await grid.press("ArrowRight");
  await grid.press("ArrowDown");
  await grid.press("Enter");
  await expect(cell(page, 5, 5)).toHaveAccessibleName(/Pin harbour/);
  await page.getByRole("button", { name: "Footprint area" }).click();
  await grid.press("Space");
  await grid.press("ArrowLeft");
  await grid.press("ArrowUp");
  await grid.press("Space");
  await expect(page.locator(".site-area")).toBeVisible();
  await page.getByLabel("Goal or object").selectOption("rest");
  await page.getByLabel("New object name").fill("porch");
  await page.getByLabel("Quantity").fill("2");
  await page.getByRole("button", { name: "Add to sketch" }).click();
  await page.getByText("Relationships (0)", { exact: true }).click();
  await page.getByLabel("From object").selectOption("harbour");
  await page.getByLabel("To object").selectOption("porch-2");
  await page.getByLabel("Relationship", { exact: true }).selectOption("near");
  await page.getByLabel("Distance (cells)").fill("5");
  await page.getByRole("button", { name: "Add relationship" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled();
  const wire: unknown = JSON.parse(await input.inputValue());
  expect(wire).toMatchObject({
    op: "World.Generate",
    entities: expect.arrayContaining([
      { id: "harbour", type: "site:Trade", reuse: "new" },
      { id: "porch-2", type: "site:Rest", reuse: "new" },
    ]),
    constraints: expect.arrayContaining([
      {
        id: "link0",
        op: "site:near",
        args: [{ ref: "harbour" }, { ref: "porch-2" }, 5],
      },
    ]),
    shapes: {
      pin0: { kind: "point", position: [22, 0, 22] },
      area0: { kind: "volume", min: [16, -64, 16], max: [24, 256, 24] },
      water: { kind: "field", samples: [[4, 4, 1]] },
      road: { kind: "field", samples: [[4, 4, 1]] },
    },
  });
  expect(page.workers()).toHaveLength(0);
  await input.fill((await input.inputValue()) + " ");
  await page.getByRole("button", { name: "Edit spatial sketch" }).click();
  await expect(cell(page, 5, 5)).toHaveAccessibleName(/Pin harbour/);
  await expect(cell(page, 4, 4)).toHaveAccessibleName(/Water 1.*Road 1/);
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  await expect(input).toBeEnabled();
  // Changing the brush or a staging field leaves admitted bytes intact. A physical edit retires them.
  await page.getByRole("button", { name: "Eraser" }).click();
  await expect(input).toBeEnabled();
  await cell(page, 4, 4).click();
  await expect(input).toBeDisabled();
});

test.describe("touch sketch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("site sketch paints on a phone and preserves an earlier draft after a rejected crop", async ({
    page,
  }, info) => {
    await page.goto("/world.html");
    await page.getByLabel("World type").selectOption("site");
    await page.getByRole("button", { name: "Start empty" }).tap();
    await page.getByRole("button", { name: "Forest", exact: true }).tap();
    await page.getByLabel("Brush value").fill("0.75");
    await cell(page, 23, 4).tap();
    await expect(cell(page, 23, 4)).toHaveAccessibleName(/Forest 0.75/);
    await page.getByText("Landscape & appearance", { exact: true }).tap();
    const width = page.getByLabel("Grid width (cells)");
    await width.fill("10");
    await width.blur();
    await expect(page.getByRole("status", { name: "Sketch status" })).toContainText("outside");
    await expect(width).toHaveValue("25");
    await expect(cell(page, 23, 4)).toHaveAccessibleName(/Forest 0.75/);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.locator("#sketch").screenshot({ path: info.outputPath("site-composer-mobile.png") });
    expect(page.workers()).toHaveLength(0);
  });
});

test("site sketch generates a new arrangement, cycles its real camera and reopens its saved plan", async ({
  page,
}, info) => {
  await page.goto("/world.html");
  await page.getByLabel("World type").selectOption("site");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByLabel("Goal or object").selectOption("work");
  await page.getByLabel("New object name").fill("night-desk");
  await page.getByRole("button", { name: "Add to sketch" }).click();
  await page.getByRole("button", { name: "Place pin" }).click();
  await cell(page, 9, 11).click();
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText("2 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  expect(Number(await status.getAttribute("data-triangles"))).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Walk on ground" }).click();
  await expect(status).toHaveAttribute("data-view", "walking", { timeout: 15000 });
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await page.getByRole("button", { name: "Inspect ahead" }).click();
  await expect(page.getByLabel("Selected site part")).not.toBeEmpty();
  await page.getByRole("button", { name: "Return to orbit" }).click();
  await page.getByRole("button", { name: "View top" }).click();
  await expect(status).toHaveAttribute("data-view", "top");
  await page
    .getByLabel("Generated site")
    .screenshot({ path: info.outputPath("composed-worksite.png") });
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toContainText("saved", {
    ignoreCase: true,
  });
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
  await page.goto("/world.html?continue=1");
  await expect(status).toHaveText("2 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-source", "restored");
});
