import { expect, test } from "@playwright/test";
import { reportEcho } from "../../packages/test-harness/report";

test("real browser initializes PBR, Havok and traced worker; captures and disposes", async ({ page }, testInfo) => {
  const seed = 1729;
  await page.goto("/?seed=" + String(seed));
  const status = page.getByRole("status", { name: "Foundation status" });
  // Readiness is explicit; the deadline is only a failure bound.
  await expect(status).toHaveText(/Foundation ready|Foundation failed/, { timeout: 45_000 });
  await expect(status).toHaveText("Foundation ready");
  await expect(status).toHaveAttribute("data-trace-id", /^[0-9a-f]{32}$/);
  await expect(status).toHaveAttribute("data-transfer-bytes", "8192");
  const actual = Number(await status.getAttribute("data-echo-seed"));
  const positive = reportEcho({ id: "foundation-browser", seed }, actual);
  const negative = reportEcho({ id: "foundation-negative-control", seed }, seed ^ 1);
  await testInfo.attach("echo-report", { body: JSON.stringify(positive, null, 2), contentType: "application/json" });
  await testInfo.attach("negative-control-report", { body: JSON.stringify(negative, null, 2), contentType: "application/json" });
  expect(positive.oracle.passed).toBe(true);
  expect(negative.oracle.passed).toBe(false);

  const measure = page.getByRole("button", { name: "Measure probe" });
  const diagnostics = page.getByLabel("Probe diagnostics");
  // The independent analytic contact height is sphere radius + floor surface.
  // Poll actual mesh pose rather than assuming Havok initialization proves collision.
  await expect.poll(async () => {
    await measure.click();
    const raw: unknown = JSON.parse((await diagnostics.textContent()) ?? "{}");
    return typeof raw === "object" && raw !== null && "sphereY" in raw &&
      typeof raw.sphereY === "number" && Math.abs(raw.sphereY - 0.7) < 0.08;
  }, { timeout: 20_000 }).toBe(true);
  await testInfo.attach("performance", { body: (await diagnostics.textContent()) ?? "", contentType: "application/json" });

  const canvas = page.getByLabel("Physics and PBR reference scene");
  await expect(canvas).toBeVisible();
  const image = await canvas.screenshot({ path: testInfo.outputPath("foundation.png") });
  await testInfo.attach("foundation", { body: image, contentType: "image/png" });
  await page.getByRole("button", { name: "Release probe resources" }).click();
  await expect(status).toHaveText("Resources released");
  await expect(measure).toBeDisabled();
});

// Regression: a malformed request must fail explicitly, not silently choose a seed.
test("rejects non-decimal fixture seed", async ({ page }) => {
  await page.goto("/?seed=bad");
  await expect(page.getByRole("status", { name: "Foundation status" })).toHaveText("Foundation failed");
});
