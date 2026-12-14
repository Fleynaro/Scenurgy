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
    await page.getByText("Light and mist", { exact: true }).click();
    const response = page.getByRole("slider", { name: "Passing cloud shade" });
    await response.press("End");
    await expect(response).toHaveValue("1");
    await page.getByRole("button", { name: "Reset sky" }).click();
    await expect(response).toHaveValue("0");
    await expect(page.getByLabel("Clouds", { exact: true })).toHaveValue("mixed");
    await page.getByLabel("Day length").selectOption("0");
    await sky.click();
    const day = await viewport.screenshot({ path: info.outputPath("day.png") });
    // A cursor or a changing clock can make two PNGs unequal with a completely
    // broken sky. Check the actual radiance change over almost the whole interior
    // and reject a clear-colour-only daytime view without matching a fixed palette.
    const light = await page.evaluate(
      async ({ day, night }) => {
        const sample = async (source: string) => {
          const image = new Image();
          image.src = "data:image/png;base64," + source;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = 64;
          canvas.height = 40;
          const painter = canvas.getContext("2d");
          if (!painter) throw Error("Cannot read the composed daylight surface");
          // Leave the outer controls, outlines and shadows out of the measurement.
          painter.drawImage(
            image,
            image.width * 0.15,
            image.height * 0.15,
            image.width * 0.7,
            image.height * 0.7,
            0,
            0,
            canvas.width,
            canvas.height,
          );
          const px = painter.getImageData(0, 0, canvas.width, canvas.height).data;
          const values: number[] = [];
          for (let i = 0; i < px.length; i += 4) {
            values.push(
              0.2126 * Number(px[i]) + 0.7152 * Number(px[i + 1]) + 0.0722 * Number(px[i + 2]),
            );
          }
          return values;
        };
        const dayLight = await sample(day);
        const midnight = await sample(night);
        const lifted =
          dayLight.filter((v, i) => v > Number(midnight[i]) + 45).length / dayLight.length;
        dayLight.sort((a, b) => a - b);
        const spread =
          Number(dayLight[Math.floor(0.95 * dayLight.length)]) -
          Number(dayLight[Math.floor(0.05 * dayLight.length)]);
        return { lifted, spread };
      },
      { day: day.toString("base64"), night: night.toString("base64") },
    );
    await info.attach("daylight-contrast.json", {
      body: JSON.stringify(light),
      contentType: "application/json",
    });
    expect(light.lifted).toBeGreaterThan(0.65);
    expect(light.spread).toBeGreaterThan(12);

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
