import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as ShiftedFieldFixture from "./director-shifted-field.fixture";
import { archive } from "./player-checkpoint";

test("keeps a shifted hard raster in linked review while ordinary paint and a pin stay editable", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "The offline portable file fixture uses the development module server.",
  );
  test.setTimeout(130_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.getByRole("status", { name: "World status" });
  const fixture =
    "/@fs/" + fileURLToPath(new URL("./director-shifted-field.fixture.ts", import.meta.url));
  await page.goto("/world.html?type=site");
  const preset = await page.evaluate(async (source) => {
    const module = (await import(source)) as typeof ShiftedFieldFixture;
    return module.coarsePreset();
  }, fixture);
  const load = async (pin: string) => {
    await page.locator("#preset-file").setInputFiles({
      name: "exact-shifted-raster.json",
      mimeType: "application/json",
      buffer: Buffer.from(preset),
    });
    await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
      timeout: 30000,
    });
    await action("Edit spatial sketch").click();
    await expect(status).toHaveText("Spatial sketch and linked requirements are both active.");
    await page.getByText("Linked requirements (2)", { exact: true }).click();
    await expect(page.locator(".linked-requirements")).toContainText("field.exclude · site:paint");
    await expect(page.locator(".linked-requirements")).toContainText('"cellSize":10.5');
    await expect(page.locator(".linked-requirements")).toContainText(
      '"origin":[14.000000000000000000001,7]',
    );
    await action("Forest").click();
    await page.locator("#site-cell-16-12").click();
    await page.getByLabel("Selected object", { exact: true }).selectOption("marker");
    await action("Place pin").click();
    await page.locator("#site-cell-" + pin).click();
  };

  await load("6-12");
  const build = action("Build JSON draft");
  if (!(await build.isVisible())) await page.getByText("Director JSON", { exact: true }).click();
  await build.click();
  const json = page.getByLabel("World.Generate JSON");
  await expect(json).toBeEnabled();
  const raw = await json.inputValue();
  expect(raw).toContain('"origin":[14.000000000000000000001,7]');
  expect(raw).toContain("[16,12,1]");
  await action("Generate from JSON").click();
  await expect(status).toHaveText("3 objects ready", { timeout: 70_000 });
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  const saved = await archive(page);
  const checkpoint = new Map(saved.entries).get(saved.slot.digest)?.checkpoint;
  if (!checkpoint) throw Error("Expected the actual saved map");
  expect(checkpoint.batches[0]?.events).toContainEqual(
    expect.objectContaining({
      kind: "Asset.Bind",
      binding: expect.objectContaining({
        owner: "site:marker",
        pose: expect.objectContaining({ position: [22.75, 0, 43.75] }),
      }),
    }),
  );
  await page.locator("#viewport").screenshot({ path: info.outputPath("shifted-raster-world.png") });

  await action("Close world").click();
  await load("8-9");
  await action("Generate world").click();
  await expect(status).toContainText("World generation stopped (RejectedAssignment)", {
    timeout: 45000,
  });
  await expect(action("Replace checkpoint")).toBeHidden();
  expect(await archive(page)).toEqual(saved);
});
