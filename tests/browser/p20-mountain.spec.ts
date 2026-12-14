import { expect, test } from "@playwright/test";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists/input";
import type { WorldGenesis } from "@scenurgy/world";

const mountain: SiteSketch = {
  size: 24,
  cellSize: 4,
  relief: 21,
  vegetation: 0.64,
  rivers: 0,
  lakes: 0,
  style: { period: 0.36, richness: 0.18, hue: 115 },
  samples: [],
  links: [],
  items: [{ id: "deep", form: "fold:LowerGallery" }],
};

test("ordinary Composer builds a forested highland, reopens it and renders the same World", async ({
  page,
  context,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html?type=site");
  await expect(page.getByLabel("World composer tool")).toHaveValue("Standard");
  await page.getByLabel("World seed").fill("88031");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const json = page.getByLabel("World.Generate JSON");
  await expect(json).toBeEnabled();
  const initial = JSON.parse(await json.inputValue()) as WorldGenesis & { commandId: string };
  await json.fill(
    JSON.stringify({ ...siteDraft(initial, mountain), commandId: initial.commandId }),
  );
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 60000 });
  const world = await status.getAttribute("data-world-id");
  if (!world) throw Error("No visible World identity");
  await expect(page.locator("#viewport")).toBeVisible();
  await expect(status).toHaveAttribute("data-view", "perspective");
  await page.locator("#viewport").screenshot({ path: info.outputPath("highland-perspective.jpg") });
  await page.getByRole("button", { name: "Save checkpoint", exact: true }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.close();

  const cold = await context.newPage();
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue", exact: true }).click();
  const state = cold.getByRole("status", { name: "World status" });
  await expect(state).toHaveAttribute("data-world-id", world, { timeout: 60000 });
  await expect(state).toHaveAttribute("data-world-revision", "1");
  await expect(state).toHaveAttribute("data-world-source", "restored");
});
