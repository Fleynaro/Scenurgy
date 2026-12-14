import { test, expect } from "@playwright/test";

test("Games opens a cold catalogue, then a setup without starting the renderer", async ({
  page,
}) => {
  const scripts: string[] = [];
  page.on("request", (r) => scripts.push(r.url()));
  await page.goto("/");
  await page.getByRole("link", { name: "Games", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Games", exact: true })).toBeVisible();
  expect(scripts.filter((s) => /babylonjs|havok|\.wasm|vehicles-pack|\.worker\./i.test(s))).toEqual(
    [],
  );
  await page.getByRole("link", { name: "Test drive" }).click();
  await expect(page.getByRole("button", { name: "Start driving" })).toBeEnabled();
  for (const name of ["Field", "Forest", "City"]) {
    const choice = page.getByRole("radio", { name: new RegExp("^" + name) });
    await choice.check();
    await expect(choice).toBeChecked();
  }
  await page.setViewportSize({ width: 360, height: 770 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.goto("/games.html?game=drive&game=drive");
  await expect(page.getByRole("alert")).toContainText("Choose one");
});

test("an exterior draft can be driven without first publishing its geometry", async ({ page }) => {
  await page.goto("/generation.html");
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Test drive" }).click();
  const games = await popup;
  await expect(games.getByRole("radio", { name: /Editor map.*321/ })).toBeChecked();
  await expect(page.getByRole("heading", { name: "Vector world generator" })).toBeVisible();
  await games.reload();
  await expect(games.getByRole("radio", { name: /^City/ })).toBeChecked();
  await expect(games.getByRole("radio", { name: /Editor map/ })).toHaveCount(0);
});
