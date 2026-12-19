import { expect, test } from "@playwright/test";

test("Models equips and removes original Ara shorts without losing the shirt or boots", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=characters%2Fhuman");
  const canvas = page.getByLabel("3D model", { exact: true });
  const viewer = page.locator(".model-viewer");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const shirt = "wardrobe.ara-male-casual01-shirt";
  const jeans = "wardrobe.ara-male-casual01-jeans";
  const shorts = "wardrobe.ara-casual02-shorts";
  const boots = "wardrobe.ara-shoes01";
  const state = (expected: readonly string[]) =>
    expect.poll(async () => (await viewer.getAttribute("data-equipped") ?? "").split(" ").sort(),
      { timeout: 30000 }).toEqual([...expected].sort());

  await expect(viewer).toHaveAttribute("data-model", "characters/human", { timeout: 30000 });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await state([shirt, jeans, boots]);
  await button("Outfit").click();
  const select = page.getByLabel("Wearable or outfit");
  await expect(select.locator("option").filter({ hasText: "Ara · tailored shorts · Original Ara" })).toHaveCount(1);
  await expect(select.locator("option").filter({ hasText: "Ara · tailored knee skirt" })).toHaveCount(0);
  await select.selectOption({ label: "Ara · tailored shorts · Original Ara" });
  await button("Replace & equip").click();
  await state([shirt, boots, shorts]);
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await canvas.screenshot({ path: info.outputPath("ara-shorts-models.png") });
  await button("Remove Ara · tailored shorts").click();
  await state([shirt, boots]);
  await button("Clear outfit").click();
  await state([""]);
  await button("Restore starter outfit").click();
  await state([shirt, jeans, boots]);
});
