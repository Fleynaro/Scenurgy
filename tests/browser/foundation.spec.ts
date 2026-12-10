import { expect, test } from "@playwright/test";

test("real browser initializes PBR, Havok and traced worker; captures and disposes", async ({ page }, testInfo) => {
  await page.goto("/");
  const status = page.getByRole("status");
  // Readiness is explicit; the deadline is only a failure bound.
  await expect(status).toHaveText("Foundation ready", { timeout: 45_000 });
  await expect(status).toHaveAttribute("data-trace-id", /^[0-9a-f]{32}$/);
  const canvas = page.getByLabel("Physics and PBR reference scene");
  await expect(canvas).toBeVisible();
  const image = await canvas.screenshot({ path: testInfo.outputPath("foundation.png") });
  await testInfo.attach("foundation", { body: image, contentType: "image/png" });
  await page.getByRole("button", { name: "Release probe resources" }).click();
  await expect(status).toHaveText("Resources released");
});
