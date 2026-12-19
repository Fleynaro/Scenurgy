import { expect, test } from "@playwright/test";
test("the unmounted Venator command bridge opens from Models with measured fore, aft, pit and cutaway views", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const faults: string[] = [];
  page.on("pageerror", (e) => faults.push(e.message));
  await page.goto("/models.html?model=star-wars%2Fvenator-replacement-bridge");
  const canvas = page.getByLabel("3D model");
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 90000 });
  await ready();
  await expect(
    page.getByRole("heading", { name: "Venator: Surveyed Command Bridge", exact: true }),
  ).toBeVisible();
  const loc = page.getByLabel("Camera locations", { exact: true });
  for (const id of ["forward-glazing", "aft-holotable", "operator-pit"]) {
    await loc.selectOption(id);
    await ready();
    await expect(canvas).toHaveAttribute("data-camera-location", id);
    await canvas.screenshot({ path: info.outputPath(id + ".png") });
  }
  const preset = page.getByLabel("Preset", { exact: true });
  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Open-roof survey" });
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await expect(loc.locator("option[value='overhead-section']")).toHaveCount(1, { timeout: 45000 });
  await loc.selectOption("overhead-section");
  await ready();
  await expect(canvas).toHaveAttribute("data-camera-location", "overhead-section");
  await canvas.screenshot({ path: info.outputPath("overhead-section.png") });
  expect(faults).toEqual([]);
});
