import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as RoadOutletFixture from "./road-outlet-review.fixture";

test("reviews actual pavement from Continue without enabling a crossing writer", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "The isolated checkpoint fixture uses the development module server.",
  );
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const fixture =
    "/@fs/" + fileURLToPath(new URL("./road-outlet-review.fixture.ts", import.meta.url));
  await page.goto("/");
  const saved = await page.evaluate(async (source) => {
    const fixture = (await import(source)) as typeof RoadOutletFixture;
    return fixture.saveOutletFixture(true);
  }, fixture);
  await page.reload();
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  const world = page.locator("#status"),
    title = page.getByText("Review a signed road outlet", { exact: true });
  await expect(world).toHaveAttribute("data-visual-ready", "true", { timeout: 45_000 });
  await expect(world).toHaveAttribute("data-world-id", saved.world);
  await expect(world).not.toHaveAttribute("data-timeline", saved.timeline);
  await title.click();
  await expect(page.getByLabel("Road outlet", { exact: true })).toContainText(
    "North · station 11, 0",
  );
  await page.getByLabel("Maximum grade (‰)", { exact: true }).fill("35");
  await page.getByRole("button", { name: "Measure and review crossing", exact: true }).click();
  const result = page.getByRole("status", { name: "Road outlet result" });
  await expect(result).toContainText(/Verified paved outlet: [0-9]+\.[0-9]{2} m wide/);
  await expect(result).toContainText("Measured local 3 m traffic envelopes");
  await expect(result).toContainText("Request reviewed, not built.");
  await expect(page.locator(".signed-road-review pre")).toContainText(
    /Reviewed request [a-f0-9]{64}/,
  );
  await expect(page.locator(".signed-road-review pre")).toContainText(
    '"args":["road:11:0:0:-1",35]',
  );
  await expect(page.locator(".signed-road-review pre")).toContainText('"roads:crossing"');
  await page.screenshot({ path: info.outputPath("signed-road-outlet-review.png") });
  await page.getByLabel("Maximum grade (‰)", { exact: true }).fill("31");
  await expect(page.locator(".signed-road-review pre")).toBeHidden();
  await expect(page.getByRole("button", { name: /Apply reviewed|Save checkpoint/ })).toHaveCount(0);
  await expect(world).toHaveAttribute("data-world-revision", "1");
  expect(
    await page.evaluate(async (source) => {
      const fixture = (await import(source)) as typeof RoadOutletFixture;
      return fixture.readPlayerSlot();
    }, fixture),
  ).toEqual(saved.stamp);

  // The same exact catalog alone must never create an empty review panel.
  await page.getByRole("button", { name: "Close world", exact: true }).click();
  await expect(title).toHaveCount(0);
  await page.goto("/");
  await page.evaluate(async (source) => {
    const fixture = (await import(source)) as typeof RoadOutletFixture;
    return fixture.saveOutletFixture(false);
  }, fixture);
  await page.reload();
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(world).toHaveAttribute("data-visual-ready", "true", { timeout: 45_000 });
  await expect(page.getByRole("button", { name: "Close world", exact: true })).toBeVisible();
  await expect(title).toHaveCount(0);
});
