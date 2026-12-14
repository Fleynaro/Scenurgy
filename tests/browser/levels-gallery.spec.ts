import { expect, test } from "@playwright/test";

test("editable passage and joined graph use the real model viewer and worker", async ({
  page,
  context,
}, info) => {
  test.setTimeout(120000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const canvas = page.getByLabel("3D model");
  const triangles = async () =>
    Number(await page.locator(".stage-info").getAttribute("data-triangles"));
  const submit = page.getByRole("button", { name: "Regenerate", exact: true });
  await page.goto("/models.html?model=levels%2Fcorridor");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  const initial = await triangles();
  expect(initial).toBeGreaterThan(1000);
  await page.screenshot({ path: info.outputPath("passage.png") });
  await page.getByLabel("Live update", { exact: true }).uncheck();
  const pipes = page.getByLabel("Pipes on each wall value");
  await pipes.fill("0");
  await pipes.press("Enter");
  await submit.click();
  await expect.poll(triangles, { timeout: 25000 }).toBeLessThan(initial);
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.goto("/models.html?model=levels%2Flayout");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  const before = await triangles();
  await page.screenshot({ path: info.outputPath("joined.png") });
  await page.getByLabel("Live update", { exact: true }).uncheck();
  await page
    .getByLabel("Director intent")
    .fill('{"count":2,"seed":119,"profile":"vault","finish":{"pipes":0}}');
  await page.getByRole("button", { name: "Apply JSON" }).click();
  await submit.click();
  await expect.poll(triangles, { timeout: 25000 }).toBeLessThan(before);
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await expect(page.getByRole("alert")).toHaveCount(0);
});
