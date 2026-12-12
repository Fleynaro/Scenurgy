import { expect, test } from "@playwright/test";
import type { GenerationDraft } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { archive } from "./player-checkpoint";

test("ordinary Composer authors separate region densities without choosing members or pins", async ({
  page,
}, info) => {
  test.setTimeout(125_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.getByRole("status", { name: "World status" });
  await page.goto("/world.html?type=site");
  await expect(page.getByLabel("World composer tool")).toHaveValue("Standard");
  await page.getByLabel("World seed").fill("89276");
  await action("Start empty").click();
  await page.getByText("Terrain features & groups", { exact: true }).click();
  const addGroups = action("Add one population per region");
  await expect(addGroups).toBeHidden();
  await page.getByText("Landscape & appearance", { exact: true }).click();
  for (const [name, value] of [
    ["Cell size (m)", "4.25"],
    ["Relief (m)", "0"],
    ["Vegetation density (0–1)", "0"],
  ] as const) {
    const field = page.getByLabel(name, { exact: true });
    await field.fill(value);
    await field.press("Tab");
  }
  const draw = async (name: string, vertices: readonly Cell[]) => {
    await action("Draw region").click();
    await page.getByLabel("Shape name").fill(name);
    for (const [x, z] of vertices)
      await page
        .locator("#site-cell-" + String(x) + "-" + String(z))
        .click({ position: { x: 2, y: 2 } });
    await action("Save shape").click();
  };
  await draw("forecourt", [
    [2, 2],
    [11, 2],
    [11, 12],
    [2, 12],
  ]);
  await draw("orchard", [
    [14, 2],
    [22, 2],
    [22, 22],
    [14, 22],
  ]);
  await expect(addGroups).toBeDisabled();
  const regions = page.getByLabel("Regions for separate populations");
  await page.getByLabel("Population type", { exact: true }).selectOption("shade");
  await regions.selectOption(["orchard", "forecourt"]);
  await page.getByLabel("Population measure", { exact: true }).selectOption("density");
  await page.getByLabel("Minimum", { exact: true }).fill("10.1");
  await page.getByLabel("Maximum", { exact: true }).fill("12.6");
  await addGroups.click();
  const groups = page.getByRole("list", { name: "Composition constraints" });
  await expect(groups).toContainText("shade-1 · density 10.1–12.6");
  await expect(groups).toContainText("shade-2 · density 10.1–12.6");
  await action("Undo edit").click();
  await expect(groups).not.toContainText("density 10.1–12.6");
  await addGroups.click();

  await page.getByText("Director JSON", { exact: true }).click();
  await action("Build JSON draft").click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled();
  const draft = JSON.parse(await input.inputValue()) as GenerationDraft;
  expect(draft.entities.map(({ id }) => id)).toEqual(["shade-1", "shade-2"]);
  expect(
    draft.constraints.filter(({ op }) => op === "site:inside").map(({ args }) => args),
  ).toEqual([
    [{ ref: "shade-1" }, { shape: "zone.forecourt" }],
    [{ ref: "shade-2" }, { shape: "zone.orchard" }],
  ]);
  expect(draft.constraints.some(({ op }) => op === "site:at" || op === "site:count")).toBe(false);
  await action("Generate from JSON").click();
  await expect(status).toHaveText("5 objects ready", { timeout: 65_000 });
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  const saved = await archive(page);
  const checkpoint = new Map(saved.entries).get(saved.slot.digest)?.checkpoint;
  expect(checkpoint?.head.revision).toBe(1);
  expect(
    checkpoint?.batches[0]?.events.filter(({ kind }) => kind === "Asset.Bind").length,
  ).toBeGreaterThanOrEqual(5);
  await page.locator("#viewport").screenshot({ path: info.outputPath("separate-populations.png") });
});
