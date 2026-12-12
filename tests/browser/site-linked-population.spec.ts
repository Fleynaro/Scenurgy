import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { preciseDensity } from "../integration/player/linked-population-input";
import type * as Fixture from "./site-linked-population.fixture";
import { archive } from "./player-checkpoint";

test("keeps a counted named member linked while ordinary map edits generate and save", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "Portable input uses the dev module server.",
  );
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.getByRole("status", { name: "World status" });
  await page.goto("/world.html?type=site");
  const source =
    "/@fs/" + fileURLToPath(new URL("./site-linked-population.fixture.ts", import.meta.url));
  const preset = await page.evaluate(
    async (path) => ((await import(path)) as typeof Fixture).populationPreset(),
    source,
  );
  await page.locator("#preset-file").setInputFiles({
    name: "workshop-population.json",
    mimeType: "application/json",
    buffer: Buffer.from(preset),
  });
  await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
    timeout: 30000,
  });
  await action("Edit spatial sketch").click();
  await expect(status).toHaveText("Spatial sketch and linked requirements are both active.");
  await expect(page.getByRole("grid", { name: "Site grid" })).toHaveAttribute(
    "aria-rowcount",
    "19",
  );
  await page.getByText("Linked requirements (2)", { exact: true }).click();
  await expect(page.getByText("market-density · site:density", { exact: true })).toBeVisible();
  await expect(page.getByText("include.0.0 · site:include", { exact: true })).toBeVisible();
  await page.getByLabel("Selected object", { exact: true }).selectOption("counter");
  await action("Remove object").click();
  await expect(page.getByRole("status", { name: "Sketch status" })).toContainText(
    "Edit the linked population",
  );
  await expect(page.getByLabel("Selected object", { exact: true })).toHaveValue("counter");

  await page.getByText("Landscape & appearance", { exact: true }).click();
  const hue = page.getByLabel("Palette hue (°)");
  await hue.fill("143");
  await hue.press("Tab");
  const build = action("Build JSON draft");
  if (!(await build.isVisible())) await page.getByText("Director JSON", { exact: true }).click();
  await build.click();
  const command = page.getByLabel("World.Generate JSON");
  await expect(command).toBeEnabled();
  const raw = await command.inputValue();
  expect(raw).toContain(preciseDensity);
  expect(raw).toContain('"id":"include.0.0"');
  await action("Generate from JSON").click();
  await expect(status).toHaveText("5 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  const { slot, entries } = await archive(page);
  expect(slot.generation).toBe(1);
  expect(entries).toHaveLength(1);
  expect(entries[0]?.[1].checkpoint.batches).toHaveLength(1);
  await page.locator("#viewport").screenshot({
    path: info.outputPath("linked-workshop.jpg"),
    type: "jpeg",
    quality: 80,
  });
});
