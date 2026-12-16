import { expect, test } from "@playwright/test";

test("Models opens Human with original Ara clothes and keeps the legacy performer accessible", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=characters%2Fhuman");
  const canvas = page.getByLabel("3D model", { exact: true });
  const viewer = page.locator(".model-viewer");
  await expect(viewer).toHaveAttribute("data-model", "characters/human", { timeout: 45000 });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await expect(viewer).toHaveAttribute(
    "data-equipped",
    "wardrobe.ara-male-casual01-shirt wardrobe.ara-male-casual01-jeans wardrobe.ara-shoes01",
    { timeout: 45000 },
  );
  await expect(viewer).not.toHaveAttribute("data-deprecated", "true");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Outfit").click();
  await expect(page.getByRole("group", { name: "Equipped items" })).toContainText("Original Ara");
  await expect(
    page.getByLabel("Wearable or outfit").locator("option").filter({ hasText: /deprecated/u }),
  ).toHaveCount(0);
  await button("Clear outfit").click();
  await expect(viewer).toHaveAttribute("data-equipped", "", { timeout: 45000 });
  await button("Restore starter outfit").click();
  await expect(viewer).toHaveAttribute(
    "data-equipped",
    "wardrobe.ara-male-casual01-shirt wardrobe.ara-male-casual01-jeans wardrobe.ara-shoes01",
    { timeout: 45000 },
  );
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await expect(page.getByLabel("Muscle value", { exact: true })).toBeAttached();
  await canvas.screenshot({ path: info.outputPath("ara-human.png") });
  await page.goto("/models.html?model=characters%2Fhuman-procedural");
  await expect(viewer).toHaveAttribute("data-character", "characters-deprecated/human-procedural", {
    timeout: 45000,
  });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await expect(viewer).toHaveAttribute("data-deprecated", "true");
  await expect(page.getByRole("heading", { name: /deprecated/u })).toBeVisible();
  await expect(page.getByRole("button", { name: "Outfit", exact: true })).toBeVisible();
});
