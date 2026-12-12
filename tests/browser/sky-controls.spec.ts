import { test, expect } from "@playwright/test";

/** Select the real gateway, then vary a camera profile independently of
 * its committed recipe and of the displayed renderer implementation. */
for (const title of ["Upland traverse", "Two roofs"]) {
  test("edit daylight without regenerating " + title, async ({ page }, info) => {
    test.slow();
    await page.setViewportSize({ width: 780, height: 580 });
    await page.goto("/world.html");
    await page.getByText("Ready-made examples", { exact: true }).click();
    await page.getByRole("button", { name: title, exact: true }).click();
    const status = page.getByRole("status", { name: "World status" });
    await expect(status).toContainText(title + " ready");
    await page.getByRole("button", { name: "Generate world", exact: true }).click();
    await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
    const sky = page.getByRole("button", { name: "Sky settings" });
    await expect(sky).toBeVisible({ timeout: 15000 });
    const identity = () =>
      status.evaluate((node) => {
        const { worldId, worldSeed, worldRevision, timeline } = node.dataset;
        return { worldId, worldSeed, worldRevision, timeline };
      });
    const initial = await identity();
    const viewport = page.locator("#viewport");
    await viewport.screenshot({ path: info.outputPath("afternoon.png") });
    await sky.click();
    const clock = page.getByRole("slider", { name: "Solar time" });
    await clock.press("Home");
    await expect(clock).toHaveAttribute("aria-valuetext", "00:00");
    await expect(page.getByLabel("Day length")).toHaveValue("0");
    await page.getByLabel("Clouds", { exact: true }).selectOption("cirrus");
    await page.getByRole("slider", { name: "Cloud cover" }).press("Home");
    await sky.click();
    const night = await viewport.screenshot({ path: info.outputPath("midnight.png") });
    await sky.click();
    await page.getByRole("button", { name: "Reset sky" }).click();
    await page.getByLabel("Day length").selectOption("0");
    await sky.click();
    const day = await viewport.screenshot({ path: info.outputPath("day.png") });
    expect(night.equals(day)).toBe(false);
    await page.getByRole("button", { name: "Free flight" }).click();
    await expect(page.getByRole("dialog", { name: "Free flight" })).toBeVisible();
    await expect(viewport).toBeFocused();
    // Lift the line of sight from a downward inspection orbit until the sky
    // and distant ground can be assessed together through the real input path.
    await page.mouse.move(360, 465);
    await page.mouse.down();
    await page.mouse.move(360, 302);
    await page.mouse.up();
    await viewport.screenshot({ path: info.outputPath("horizon.png") });
    await sky.click();
    await expect(clock).toBeVisible();
    await page.getByLabel("Day length").selectOption("60");
    const before = await clock.getAttribute("aria-valuetext");
    await expect.poll(() => clock.getAttribute("aria-valuetext")).not.toBe(before);
    await page.setViewportSize({ width: 390, height: 780 });
    await expect(page.getByRole("complementary", { name: "Sky and atmosphere" })).toBeInViewport();
    await page.screenshot({ path: info.outputPath("controls-phone.png") });
    await sky.click();
    await expect(viewport).toBeFocused();
    await page.getByRole("button", { name: "Exit flight" }).click();
    expect(await identity()).toEqual(initial);
    await page.getByRole("button", { name: "Close world" }).click();
    await expect(sky).toHaveCount(0);
    await expect.poll(() => page.workers().length).toBe(0);
  });
}
