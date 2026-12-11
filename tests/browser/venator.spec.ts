import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("Venator-class Star Destroyer renders seven views and rebuilds its scarlet and open-hangar presets", async ({
  page,
}, info) => {
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption("star-wars");
  const name = "Venator-class Star Destroyer";
  const path = "/models.html?model=star-wars%2Fvenator";
  const card = page.getByRole("link", { name, exact: true });
  await expect(card).toHaveAttribute("href", path);
  await card.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === path);
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();

  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  async function triangles() {
    await expect(status).toContainText("triangles", { timeout: 30_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }
  async function rebuild() {
    await expect(status).toHaveText("Draft not applied");
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    return triangles();
  }

  const standard = await triangles();
  await expect(preset.locator("option:checked")).toHaveText("Republic fleet");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("1729");
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  const facts = page.locator(".model-details dl > div");
  await expect(facts.filter({ hasText: "Provider" }).locator("dd")).toHaveText(
    "star-wars:venatorCruiser",
  );
  const bounds = await facts
    .filter({ hasText: "Width × height × depth" })
    .locator("dd")
    .innerText();
  expect(Math.max(...bounds.split(" × ").map(parseFloat))).toBeCloseTo(1137, 2);

  // Export the camera framebuffer so neither the workbench controls nor the pointer cover the ship.
  const frames = new Set<string>();
  for (const view of ["perspective", "front", "back", "left", "right", "top", "bottom"]) {
    await page.getByLabel("Camera angle").selectOption(view);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save PNG" }).click();
    const file = "republic-" + view + ".png";
    const path = info.outputPath(file);
    await (await pending).saveAs(path);
    await info.attach(file, { path, contentType: "image/png" });
    frames.add(
      createHash("sha256")
        .update(await readFile(path))
        .digest("hex"),
    );
  }
  expect(frames.size).toBe(7);

  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Scarlet hull" });
  await expect(page.getByLabel("Livery")).toHaveValue("scarlet");
  await expect(page.getByLabel("Republic insignia")).not.toBeChecked();
  expect(await rebuild()).toBeLessThan(standard);

  await preset.selectOption({ label: "Open hangar" });
  await expect(page.getByLabel("Livery")).toHaveValue("cobalt");
  await expect(page.getByLabel("Hangar opening value")).toHaveValue("100");
  const open = await rebuild();
  await page.getByLabel("Geometry detail").selectOption("far");
  expect(await rebuild()).toBeLessThan(open);
});
