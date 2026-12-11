import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("Arclight cruiser renders seven gallery views and rebuilds a 1,500 m survey variant", async ({
  page,
}, info) => {
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption({ label: "Star Wars" });
  const card = page.getByRole("link", { name: "Arclight cruiser", exact: true });
  await expect(card).toHaveAttribute("href", "/models.html?model=star-wars%2Farclight-cruiser");
  await card.click();
  await expect(page).toHaveURL(/\/models\.html\?model=star-wars%2Farclight-cruiser$/u);
  await expect(page.getByRole("heading", { name: "Arclight cruiser", exact: true })).toBeVisible({
    timeout: 30_000,
  });
  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const detail = page.getByLabel("Geometry detail");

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
  // Save the native gallery export so the light switches and camera toolbar do not cover the hull.
  async function capture(view: string, variant: string) {
    await page.getByLabel("Camera angle").selectOption(view);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save PNG" }).click();
    const name = variant + "-" + view + ".png";
    const path = info.outputPath(name);
    await (await pending).saveAs(path);
    await info.attach(name, { path, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(path))
      .digest("hex");
  }

  await triangles();
  await expect(preset.locator("option:checked")).toHaveText("Fleet standard");
  const frames = new Set<string>();
  for (const view of ["perspective", "front", "back", "left", "right", "top", "bottom"])
    frames.add(await capture(view, "fleet"));
  expect(frames.size).toBe(7);

  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Deep survey" });
  await expect(page.getByLabel("Livery")).toHaveValue("cobalt");
  await expect(detail).toHaveValue("mid");
  const length = page.getByRole("slider", { name: "Hull length", exact: true });
  await length.press("End");
  await expect(length).toHaveValue("1500");
  const surveyTriangles = await rebuild();
  await capture("perspective", "survey-1500m-mid");
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  const bounds = page
    .locator(".model-details dl > div")
    .filter({ hasText: "Width × height × depth" });
  const extents = (await bounds.locator("dd").innerText()).split(" × ").map(parseFloat);
  expect(Math.max(...extents)).toBeCloseTo(1500, 2);

  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(surveyTriangles);
  await capture("perspective", "survey-1500m-far");
});
