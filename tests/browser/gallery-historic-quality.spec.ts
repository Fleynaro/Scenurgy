import { expect, test } from "@playwright/test";

test("historical facade loads and independently downgrades Geometry, Rendering and LOD", async ({
  page,
}) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/models.html?model=russia%2Fhistoric");
  const canvas = page.getByLabel("3D model", { exact: true });
  const lod = page.getByLabel("Mesh LOD", { exact: true });
  const geometry = page.getByLabel("Geometry quality", { exact: true });
  const rendering = page.getByLabel("Rendering quality", { exact: true });
  const summary = page.locator(".stage-info[data-triangles]");
  const wait = { timeout: 45000 };
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", wait);
  const triangles = async () => Number(await summary.getAttribute("data-triangles"));
  await ready();
  await expect(lod).toHaveValue("near");
  const baseline = await triangles();
  expect(baseline).toBeGreaterThan(100);
  await rendering.selectOption("hd");
  await expect(canvas).toHaveAttribute("data-quality", "hd", wait);
  await ready();
  expect(await triangles()).toBe(baseline);
  await geometry.selectOption("ultra");
  await expect.poll(triangles, wait).toBeGreaterThan(baseline);
  await ready();
  await expect(lod).toHaveValue("near");
  await geometry.selectOption("eco");
  await expect.poll(triangles, wait).toBeLessThan(baseline);
  await ready();
  await expect(canvas).toHaveAttribute("data-quality", "hd");
  const nearEco = await triangles();
  await lod.selectOption("far");
  await expect.poll(triangles, wait).toBeLessThan(nearEco);
  await ready();
  await expect(geometry).toHaveValue("eco");
  const farEco = await triangles();
  await rendering.selectOption("eco");
  await expect(canvas).toHaveAttribute("data-quality", "eco", wait);
  await ready();
  expect(await triangles()).toBe(farEco);
  expect(errors).toEqual([]);
});
