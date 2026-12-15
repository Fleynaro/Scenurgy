import { test, expect } from "./render-test";

for (const [model, label, name] of [
  ["star-wars/juggernaut", "HAVw A6 Juggernaut", /Juggernaut/u],
  ["vehicles/modern-car", "Car", "Modern car"],
  ["russia/vaz-2105", "VAZ classics · 2104–2107", /2104.*2105.*2106.*2107/],
  ["russia/vaz-2105-survey", "VAZ-2105 · Survey", /2105.*Survey/],
  ["russia/vaz-2108", "VAZ-2108 · Самара", /2108/],
  ["russia/vaz-2110", "VAZ-2110 / 2111 / 2112", /2110.*2111.*2112/],
  ["russia/vaz-2114", "VAZ-2114 / 2115 · Самара II", /2114.*2115/],
  ["russia/lada-niva", "Lada Niva · Нива 4×4", /Niva/],
  ["russia/zil", "ЗИЛ · ЗИС и ЗИЛ", /ЗИЛ · грузовые/u],
] as const) {
  test(`a built ${model} opens in Games, without losing its provider or geometry budget`, async ({
    page,
  }) => {
    const source = "/models.html?model=" + encodeURIComponent(model);
    await page.goto(source);
    const drive = page.getByRole("button", { name: "Test drive", exact: true });
    await expect(drive).toBeEnabled({ timeout: 45000 });
    await page.getByLabel("Geometry quality").selectOption("high");
    await expect(drive).toBeEnabled({ timeout: 45000 });
    if (model === "russia/vaz-2105") {
      // Choosing the family isn't enough: launch a different dashboard
      // from the shared sheet, and refuse the old recipe while it's a draft.
      await page.getByLabel("Live update").uncheck();
      await page.getByRole("button", { name: /^Browse [0-9]+ presets$/u }).click();
      const tile = page
        .getByRole("group", { name: "Preset previews" })
        .getByRole("button", { name: /VAZ-2107/u })
        .first();
      await tile.click();
      await expect(tile).toHaveAttribute("aria-pressed", "true");
      await expect(drive).toBeDisabled();
      await page.getByRole("button", { name: "Regenerate", exact: true }).click();
      await expect(drive).toBeEnabled({ timeout: 45_000 });
    }
    const heading = page.getByRole("heading", { name });
    await expect(heading).toBeVisible();
    const before = page.waitForEvent("popup");
    await drive.click();
    const garage = await before;
    await expect(garage.getByLabel("Vehicle type", { exact: true })).toHaveValue(model);
    await expect(garage.getByLabel(label, { exact: true })).toHaveValue("-1");
    await expect(garage.getByLabel(label + " geometry")).toHaveValue("high");
    await expect(garage.getByRole("link", { name: /Customize/ })).toHaveAttribute("href", source);
    await expect(heading).toBeVisible();
    await garage.close();
  });
}
