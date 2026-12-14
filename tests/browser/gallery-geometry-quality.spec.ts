import { expect, test } from "@playwright/test";

test("motorcycle geometry quality retains a live wheel pose and an unrelated draft", async ({ page }) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=vehicles%2Fmotorcycle&preset=Apex+%C2%B7+Supersport");
  const canvas = page.getByLabel("3D model", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  const lod = page.getByLabel("Mesh LOD", { exact: true });
  const mat = page.getByLabel("Rendering quality", { exact: true });
  const geometry = page.getByLabel("Geometry quality", { exact: true });
  await expect(lod).toHaveValue("near");
  await expect(mat).toHaveValue("standard");
  await expect(geometry).toHaveValue("standard");
  await page.getByLabel("Live update", { exact: true }).uncheck();
  const wheelbase = page.getByLabel("Wheelbase value", { exact: true });
  await wheelbase.fill("1.72");
  await wheelbase.press("Tab");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(button("Flight mode")).toBeDisabled();
  await button("Interact").click();
  await page.getByLabel("Control", { exact: true }).selectOption({ label: "front / spindle / Turn front wheel" });
  await page.getByLabel("Target position").fill("50");
  const pose = page.getByLabel("Current position");
  await expect(pose).toHaveAttribute("data-current", "0.5", { timeout: 20000 });
  const count = page.locator(".stage-info[data-triangles]");
  const standard = Number(await count.getAttribute("data-triangles"));
  await geometry.selectOption("ultra");
  await expect.poll(async () => Number(await count.getAttribute("data-triangles")), { timeout: 25000 }).toBeGreaterThan(standard);
  await expect(pose).toHaveAttribute("data-current", "0.5");
  await expect(lod).toHaveValue("near");
  await expect(mat).toHaveValue("standard");
  await expect(button("Flight mode")).toBeDisabled();
  await button("Parameters").click();
  await expect(wheelbase).toHaveValue("1.72");
});
