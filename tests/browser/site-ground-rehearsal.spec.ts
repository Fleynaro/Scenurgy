import { test, expect } from "@playwright/test";
import { route, draftRoad, watchRoad } from "./ground-control";

test("a rendered grounded walk is incomplete when its signed support is absent", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  const source = await draftRoad(page);
  const observer = await watchRoad(page);
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  const status = page.locator("#status");
  await expect(status).toContainText("1 plot planned beyond", { timeout: 60000 });
  await page.getByRole("button", { name: "Walk on ground" }).click();
  await expect(status).toHaveAttribute("data-view", "walking", { timeout: 25000 });
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(page.locator("#viewport")).toBeFocused();
  const stage = () => observer.evaluate((m) => m.progress());
  await expect.poll(async () => (await stage()).opened, { timeout: 15000 }).toBeDefined();
  await page.keyboard.down("s");
  try {
    await expect
      .poll(async () => (await stage()).refusedFrames, { timeout: 64000, intervals: [300] })
      .toBeGreaterThanOrEqual(6);
  } finally {
    await page.keyboard.up("s");
  }
  await page.screenshot({ path: info.outputPath("grounded-stop.png") });
  await page.keyboard.down("w");
  try {
    await expect
      .poll(async () => (await stage()).progressM, { timeout: 32000, intervals: [180] })
      .toBeLessThan(6);
  } finally {
    await page.keyboard.up("w");
  }
  const report = await observer.evaluate((m) => m.finish());
  await info.attach("desktop-ground-rehearsal.json", {
    body: JSON.stringify(
      {
        profile: "desktop-only",
        seed: 127,
        lock: source.catalog,
        commandedMps: 3.15,
        route,
        report,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
  expect(report.issue).toBeUndefined();
  expect(report.entryMs).toBeGreaterThan(0);
  expect(report.first?.[0]).toBeCloseTo(-21.5, 5);
  expect(report.first?.[2]).toBeCloseTo(0, 5);
  expect(report.visitsMs).toHaveLength(2);
  expect(report.complete).toBe(false);
  expect(report.firstHold?.support).toBe("survey:land");
  expect(report.firstHold?.reason).toBe("Blocked:transition");
  expect(report.furthestM).toBeLessThan(10.75);
  expect(report.intervals.hold.count).toBeGreaterThanOrEqual(5);
  expect(report.intervals.retreat.count).toBeGreaterThan(0);
  expect(report.totalHoldMs).toBeGreaterThan(0);
  expect(report.held).toBe(false);
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).not.toHaveAttribute("data-frontier-active", "true");
  await page.getByRole("button", { name: "Return to orbit" }).click();
  expect(errors).toEqual([]);
});
