import { expect, test } from "@playwright/test";

/** The browser must fetch both pinned GLBs and draw their real geometry via
 * the shared worker. Counters are independent of the captured camera image;
 * neither a screenshot alone nor a declared triangle budget passes this test. */
test("Studio renders the Meridian Tidemark on the shared worker and releases both levels", async ({
  page,
}, info) => {
  await page.goto("/studio.html");
  await page.getByLabel("Preview object").selectOption("tidemark");
  const status = page.getByRole("status", { name: "Tidemark preview status" });
  const canvas = page.getByLabel("Generated tidemark preview");
  for (const [level, count, finish] of [
    ["0", "556", "postal"],
    ["1", "268", "harbor"],
  ] as const) {
    await page.getByLabel("Livery").selectOption(finish);
    await page.getByLabel("Geometry level").selectOption(level);
    await page.getByRole("button", { name: "Open isolated preview" }).click();
    await expect(status).toHaveText("Tidemark preview ready", { timeout: 45_000 });
    await expect(status).toHaveAttribute("data-triangles", count);
    await expect(status).toHaveAttribute("data-parts", "5");
    expect(page.workers()).toHaveLength(1);
    for (const camera of ["Perspective", "Front", "Back", "Left", "Right"] as const) {
      await page.getByLabel("Camera view").selectOption(camera);
      await expect(status).toHaveAttribute("data-view", camera);
      const filename = finish + "-" + camera.toLowerCase() + ".png";
      await info.attach(filename, {
        body: await canvas.screenshot({ path: info.outputPath(filename) }),
        contentType: "image/png",
      });
    }
    await page.getByRole("button", { name: "Release probe resources" }).click();
    await expect.poll(() => page.workers().length).toBe(0);
  }
});
