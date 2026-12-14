import { expect, test } from "@playwright/test";

// selectOption() emits input and change back-to-back inside one script. Native
// selection lets React flush discrete input updates *before* the change event.
test("native detail selection reaches the worker in manual and live previews", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=buildings%2Fapartments");
  const canvas = page.getByLabel("3D model");
  const detail = page.getByLabel("Geometry detail");
  const status = page.locator(".stage-info");
  const live = page.getByLabel("Live update");
  const rendered = async (name: string) => {
    await expect(status).toContainText("triangles", { timeout: 30000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    await detail.scrollIntoViewIfNeeded();
    const path = info.outputPath(name + ".png");
    await page.screenshot({ path });
    await info.attach(name + ": " + String(count) + " triangles", {
      path,
      contentType: "image/png",
    });
    return count;
  };
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await expect(live).not.toBeChecked();
  await expect(page.getByLabel("Preset", { exact: true }).locator("option:checked")).toHaveText(
    "Amber Avenue",
  );
  await page.getByLabel("Parameter group").selectOption("Representation");
  await expect(detail).toHaveValue("near");
  const near = await rendered("near");
  await detail.press("ArrowDown");
  await expect(detail).toHaveValue("mid");
  await expect(status).toContainText("Draft not applied");
  await expect(status).toHaveAttribute("data-triangles", String(near));
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  const mid = await rendered("mid");
  expect(mid).toBeLessThan(near);
  await live.check();
  await detail.press("End");
  await expect(detail).toHaveValue("far");
  await expect(status).not.toHaveAttribute("data-triangles", String(mid), { timeout: 30000 });
  const far = await rendered("far");
  expect(far).toBeLessThan(mid);
  await detail.press("Home");
  await expect(detail).toHaveValue("near");
  await expect(status).toHaveAttribute("data-triangles", String(near), { timeout: 30000 });
});

test("a native non-LOD choice is one undoable edit in another pack", async ({ page }) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=interior%2Fjoinery-chair");
  await expect(page.getByLabel("3D model")).toHaveAttribute("data-ready", "true", {
    timeout: 30000,
  });
  const wood = page.getByLabel("Wood finish");
  await page.getByLabel("Live update").uncheck();
  await expect(wood).toHaveValue("oak");
  await wood.press("ArrowDown");
  await expect(wood).toHaveValue("walnut");
  await expect(page.locator(".stage-info")).toHaveText("Draft not applied");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(wood).toHaveValue("oak");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(wood).toHaveValue("walnut");
});
