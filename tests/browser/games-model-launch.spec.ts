import { test, expect } from "./render-test";

test("a built modern car opens in Games, without losing the selected geometry budget", async ({
  page,
}) => {
  await page.goto("/models.html?model=vehicles%2Fmodern-car");
  const drive = page.getByRole("button", { name: "Test drive", exact: true });
  await expect(drive).toBeEnabled({ timeout: 45000 });
  await page.getByLabel("Geometry quality").selectOption("high");
  await expect(drive).toBeEnabled({ timeout: 45000 });
  const before = page.waitForEvent("popup");
  await drive.click();
  const garage = await before;
  await expect(garage.getByLabel("Car", { exact: true })).toHaveValue("-1");
  await expect(garage.getByLabel("Car geometry")).toHaveValue("high");
  await expect(page.getByRole("heading", { name: "Modern car" })).toBeVisible();
  await garage.close();
});
