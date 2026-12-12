import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("keeps one Composer, separate drafts and the original undo across the three tools", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // An address can select the installed world type, never opt in to a
  // different generation or contact contract on the user's behalf.
  await page.goto("/world.html?type=site&tool=Measured%20walks");
  const tool = page.getByLabel("World composer tool");
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const cell = page.getByRole("gridcell", { name: /^Cell 4, 4 ·/u });
  const input = page.getByLabel("New object name");
  await expect(page.getByLabel("World type").locator('option[value="site"]')).toHaveCount(1);
  await expect(tool).toHaveValue("Standard");
  await expect(page.locator(".site-bridges")).toHaveCount(0);
  await action("Start empty").click();
  await cell.click();
  await expect(cell).toHaveAccessibleName(/Water 1/u);
  await input.fill("drawbridge");
  await tool.selectOption("Measured walks");
  await expect(page.locator(".site-bridges")).toHaveCount(1);
  await expect(cell).not.toHaveAccessibleName(/Water 1/u);
  await expect(input).toHaveValue("");
  await input.fill("lantern");
  await action("Start empty").click();
  await action("Road").click();
  await cell.click();
  await expect(cell).toHaveAccessibleName(/Road 1/u);
  await expect(page.locator("#sketch")).toHaveCount(1);
  await tool.selectOption("Layered regions");
  await expect(page.getByLabel("Default layer")).toHaveCount(1);
  await expect(input).toHaveValue("");
  await input.fill("cedar");
  await action("Start empty").click();
  await action("Forest").click();
  await cell.click();
  await expect(cell).toHaveAccessibleName(/Forest 1/u);
  await expect(page.locator("#sketch")).toHaveCount(1);
  await tool.selectOption("Standard");
  await expect(page.getByLabel("Default layer")).toHaveCount(0);
  await expect(cell).toHaveAccessibleName(/Water 1/u);
  await expect(cell).not.toHaveAccessibleName(/Road 1/u);
  await expect(input).toHaveValue("drawbridge");
  await action("Undo edit").click();
  await expect(cell).toHaveAccessibleName(/Unpainted/u);
  await tool.selectOption("Measured walks");
  await expect(input).toHaveValue("lantern");
  await expect(cell).toHaveAccessibleName(/Road 1/u);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.locator(".authoring-tools").evaluate((node) => {
    node.scrollIntoView();
  });
  await page.screenshot({ path: info.outputPath("composer-choice.png") });
  await action("Undo edit").click();
  await expect(cell).toHaveAccessibleName(/Unpainted/u);

  await tool.selectOption("Layered regions");
  await expect(input).toHaveValue("cedar");
  await expect(cell).toHaveAccessibleName(/Forest 1/u);
  await action("Undo edit").click();
  await expect(cell).toHaveAccessibleName(/Unpainted/u);

  // A historical portable request legitimately selects a retained reader.
  // That is not permission to silently migrate the draft to any active tool.
  await page.locator("#preset-file").setInputFiles({
    name: "prior.json",
    mimeType: "application/json",
    buffer: await readFile(new URL("../integration/player/reach-v1.json", import.meta.url)),
  });
  await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.");
  await action("Edit spatial sketch").click();
  await expect(page.getByRole("grid", { name: "Site grid" })).toHaveAttribute(
    "aria-rowcount",
    "33",
  );
  await expect(tool).toHaveCount(0);
  await expect(page.locator(".site-bridges")).toHaveCount(0);
  expect(page.workers()).toHaveLength(0);
});

test("draws a two-turn walk from scratch, refuses blocked ground and commits precisely the corrected draft", async ({
  page,
  context,
}, info) => {
  test.setTimeout(180000);
  await page.goto("/world.html?type=site");
  const tool = page.getByLabel("World composer tool"),
    action = (name: string) => page.getByRole("button", { name, exact: true }),
    status = page.getByRole("status", { name: "World status" });
  const cell = (x: number, z: number) =>
    page.getByRole("gridcell", {
      name: new RegExp("^Cell " + String(x) + ", " + String(z) + " ·", "u"),
    });
  await tool.selectOption("Measured walks");
  await action("Start empty").click();
  await page.getByLabel("World seed").fill("7621365");
  await page.getByText("Landscape & appearance", { exact: true }).click();
  for (const [label, value] of [
    ["Grid width (cells)", "19"],
    ["Cell size (m)", "1.67"],
    ["Relief (m)", "0.6"],
    ["Vegetation density (0–1)", "0.21"],
  ] as const) {
    const parameter = page.getByLabel(label, { exact: true });
    await parameter.fill(value);
    await parameter.blur();
  }
  for (const [id, role, x, z] of [
    ["pump", "waterSource", 3, 5],
    ["oak", "rest", 15, 11],
  ] as const) {
    await page.getByLabel("Goal or object").selectOption(role);
    await page.getByLabel("New object name").fill(id);
    await action("Add to sketch").click();
    await action("Place pin").click();
    await cell(x, z).click();
  }
  await action("Draw course").click();
  await page.getByLabel("Shape name").fill("wharf");
  await page.getByLabel("Course layer").selectOption("road");
  for (const [x, z] of [
    [4, 5],
    [8, 5],
    [8, 11],
    [14, 11],
  ] as const)
    await cell(x, z).click();
  await action("Save shape").click();
  await page.getByText("Relationships (0)", { exact: true }).click();
  await page.getByLabel("From object", { exact: true }).selectOption("pump");
  await page.getByLabel("Relationship", { exact: true }).selectOption("connect");
  await page.getByLabel("To object", { exact: true }).selectOption("oak");
  await action("Add relationship").click();
  await page.getByLabel("First vertex").selectOption("0");
  await page.getByLabel("Last vertex").selectOption("3");
  await action("Require road section").click();
  await expect(page.getByRole("status", { name: "Road section" })).toContainText("wharf · 1 → 4");
  await expect(page.locator(".trip-road")).toHaveAttribute(
    "points",
    /^4\.5,5\.5 .*8\.5,11\.5 .*14\.5,11\.5$/u,
  );

  // One forbidden station contradicts coverage. It may not be deleted,
  // exchanged for a detour or published as a successful measured walk.
  await action("Road").click();
  await page.getByLabel("Brush value").fill("0");
  await cell(8, 7).click();
  await expect(page.getByRole("status", { name: "Map conflicts" })).toContainText(
    "Conflicting road",
  );
  await action("Generate world").click();
  await expect(status).toContainText("World generation stopped (RejectedAssignment)", {
    timeout: 45000,
  });
  await expect(status).not.toHaveAttribute("data-world-revision", /./u);
  await expect(action("Save checkpoint")).toBeHidden();
  await expect.poll(() => page.workers().length).toBe(0);
  await expect(tool).toHaveValue("Measured walks");
  await action("Undo edit").click();
  await expect(page.getByRole("status", { name: "Map conflicts" })).toBeHidden();
  await page.getByText("Director JSON", { exact: true }).click();
  await action("Build JSON draft").click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled();
  const source = await input.inputValue();
  expect(source.match(/"promenade:along"/gu)).toHaveLength(1);
  expect(source).toContain('"course.wharf"');
  expect(source).not.toContain("regional:");
  await action("Generate world").click();
  await expect(status).toHaveText("2 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  const key = await status.getAttribute("data-world-id");
  if (!key) throw Error("No corrected world");
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await action("Close world").click();
  await page.close();
  const cold = await context.newPage();
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const resumed = cold.getByRole("status", { name: "World status" });
  await expect(resumed).toHaveText("2 objects ready", { timeout: 45000 });
  await expect(resumed).toHaveAttribute("data-world-id", key);
  await expect(resumed).toHaveAttribute("data-world-source", "restored");
  await expect(resumed).toHaveAttribute("data-world-revision", "1");
  const photo = await cold
    .locator("canvas:visible")
    .screenshot({ path: info.outputPath("composer-route-cold.png") });
  expect(photo.byteLength).toBeGreaterThan(4000);
  await cold.close();
});

test("distinguishes a roadside marker from a dormant service without changing the selected route", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/world.html?type=site");
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("World composer tool").selectOption("Measured walks");
  await action("Start empty").click();
  for (const [id, role] of [
    ["tap", "waterSource"],
    ["signal", "light"],
    ["pause", "bench"],
  ] as const) {
    await page.getByLabel("Goal or object").selectOption(role);
    await page.getByLabel("New object name").fill(id);
    await action("Add to sketch").click();
  }
  await action("Draw course").click();
  await page.getByLabel("Shape name").fill("grove");
  await page.getByLabel("Course layer").selectOption("road");
  for (const point of ["3, 4", "7, 4", "7, 9"])
    await page.getByRole("gridcell", { name: new RegExp("^Cell " + point + " ·", "u") }).click();
  await action("Save shape").click();
  await page.getByText("Relationships (0)", { exact: true }).click();
  for (const target of ["signal", "pause"]) {
    await page.getByLabel("From object", { exact: true }).selectOption("tap");
    await page.getByLabel("Relationship", { exact: true }).selectOption("connect");
    await page.getByLabel("To object", { exact: true }).selectOption(target);
    await action("Add relationship").click();
  }
  const route = page.getByLabel("Walk to constrain");
  const note = page.getByRole("status", { name: "Road section", exact: true });
  await route.selectOption("0");
  await expect(note).toContainText("No measured entrance for signal");
  await expect(action("Require road section")).toBeDisabled();
  await expect(page.getByText("Relationships (2)", { exact: true })).toBeVisible();
  await route.selectOption("1");
  await page.getByLabel("First vertex").selectOption("1");
  await expect(note).toContainText("functional use (Rest)");
  await expect(action("Require road section")).toBeEnabled();
  await page.locator(".site-journey").evaluate((node) => {
    node.scrollIntoView({ block: "center" });
  });
  await page.screenshot({ path: info.outputPath("journey-use.png") });
  await page.getByLabel("Selected object", { exact: true }).selectOption("pause");
  await page.getByText("Object settings", { exact: true }).click();
  await page.getByText("Functional uses", { exact: true }).click();
  await page.getByLabel("Request Rest", { exact: true }).check();
  await action("Apply object settings").click();
  await expect(note).not.toContainText("functional use");
  await expect(route).toHaveValue("1");
  await expect(page.getByLabel("First vertex")).toHaveValue("1");
  await action("Require road section").click();
  await expect(note).toContainText("Required: grove · 2 → 3");
  await action("Undo edit").click();
  await action("Undo edit").click();
  await expect(note).toContainText("functional use (Rest)");
  await expect(page.getByLabel("Request Rest", { exact: true })).not.toBeChecked();
  expect(page.workers()).toHaveLength(0);
});
