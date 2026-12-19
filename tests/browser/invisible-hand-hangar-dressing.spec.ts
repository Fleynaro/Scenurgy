import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("the fitted hangar opens with the original Levels dressing only when selected", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { preset, triangles } = await openShip(page, info, "invisible-hand", "Invisible Hand");
  const plain = await triangles();
  await preset.selectOption({ label: "Dressed main hangar" });
  await expect.poll(triangles, { timeout: 90_000 }).toBeGreaterThan(plain + 30_000);
  await expect(page.getByLabel("Original Levels hangar dressing")).toBeChecked();
  const path = info.outputPath("dressed-main-hangar.png");
  await page.getByLabel("3D model").screenshot({ path, timeout: 45_000 });
  await info.attach("original Levels dressing", { path, contentType: "image/png" });
  expect(errors).toEqual([]);
});
