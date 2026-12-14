import { test, expect } from "./render-test";

for (const [model, label, name] of [
  ["vehicles/modern-car", "Car", "Modern car"],
  ["russia/vaz-2105", "VAZ-2105", /2105/],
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
