import { expect, test } from "@playwright/test";
test("opens the four-district preset from Ready-made examples", async ({ page, context }) => {
  test.setTimeout(90000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html");
  await page.getByText("Ready-made examples", { exact: true }).click();
  await page.getByRole("button", { name: "Four linked districts", exact: true }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toContainText("Four linked districts ready");
  await expect(page.getByLabel("World seed")).toHaveValue("41208");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 60000 });
  await expect(status).toContainText("110 plots planned beyond the map");
});
