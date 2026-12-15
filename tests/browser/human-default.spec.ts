import { expect, test } from "@playwright/test";

test("Models opens Studio topology on Human and keeps procedural fitting explicit", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=characters%2Fhuman");
  const canvas = page.getByLabel("3D model", { exact: true });
  const viewer = page.locator(".model-viewer");
  await expect(viewer).toHaveAttribute("data-model", "characters/human", { timeout: 45000 });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await expect(page.getByRole("button", { name: "Outfit", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await expect(page.getByLabel("Muscle value", { exact: true })).toBeAttached();
  await canvas.screenshot({ path: info.outputPath("studio-human.png") });
  await page.goto("/models.html?model=characters%2Fhuman-procedural");
  await expect(viewer).toHaveAttribute("data-character", "characters/human-procedural", {
    timeout: 45000,
  });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await expect(page.getByRole("button", { name: "Outfit", exact: true })).toBeVisible();
});
