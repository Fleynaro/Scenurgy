import { expect } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";

const views = ["Perspective", "Front", "Back", "Left", "Right"] as const;

interface Subject {
  readonly id: "spindle-chair" | "leaf-table";
  readonly name: string;
  readonly part: "seat" | "leaf";
  readonly samples: readonly [string, string];
}

/** @param page - Real Studio page. @param info - The current capture scope.
 * @param s - Authored production builder and two installed examples.
 * @returns Only after both cameras and the chosen far level have painted.
 * Check actual hits and material binding, not decorative context pixels. */
export async function reviewFurniture(page: Page, info: TestInfo, s: Subject) {
  await page.goto("/studio.html");
  await page.getByLabel("Preview object").selectOption(s.id);
  const open = page.getByRole("button", { name: "Open isolated preview" });
  const ready = page.getByRole("status", { name: s.name + " preview status" });
  const view = page.getByLabel("Camera view");
  const canvas = page.getByLabel("Generated " + s.id + " preview");
  const release = page.getByRole("button", { name: "Release probe resources" });
  const observations = [];

  /** @returns A native pick on the expected physical part; no catalog inference. */
  async function pickPart() {
    const box = await canvas.boundingBox();
    if (!box) throw Error("Missing painted furniture canvas");
    const report = page.getByLabel("Probe diagnostics");
    // A chair seat and table leaf have different heights and perspective
    // margins. Walk the central part of a front view at one fixed X until
    // the narrow horizontal surface is hit. Avoid the table's split seam.
    const x = box.x + box.width * (s.part === "leaf" ? 0.55 : 0.5);
    for (let y = 0.24; y <= 0.64; y += 0.01) {
      await page.mouse.click(x, box.y + box.height * y);
      const text = await report.textContent();
      if (text?.includes('"type":"furniture:part.' + s.part + '"')) {
        const data: unknown = JSON.parse(text);
        expect(data).toMatchObject({
          type: "furniture:part." + s.part,
          appearance: "furniture:finish.inset",
          surface: {
            metallic: 0,
            linearAlbedo: [expect.any(Number), expect.any(Number), expect.any(Number)],
          },
        });
        return data;
      }
    }
    throw Error("Front view did not hit the expected visible " + s.part);
  }
  const example = page.getByLabel("Editable example");
  for (const [i, family] of s.samples.entries()) {
    await example.selectOption(String(i));
    await open.click();
    await expect(ready).toHaveText(s.name + " preview ready", { timeout: 45_000 });
    await expect(ready).toHaveAttribute("data-recipe", /^[0-9a-f]{64}$/u);
    expect(page.workers()).toHaveLength(1);
    let front: unknown;
    for (const camera of views) {
      await view.selectOption(camera);
      await expect(ready).toHaveAttribute("data-view", camera);
      const name = family + "-" + camera.toLowerCase();
      const image = await canvas.screenshot({ path: info.outputPath(name + ".png") });
      await info.attach(name, { body: image, contentType: "image/png" });
      if (camera === "Front") front = await pickPart();
    }
    const recipe = await ready.getAttribute("data-recipe");
    const triangles = Number(await ready.getAttribute("data-triangles"));
    expect(triangles).toBeGreaterThan(0);
    observations.push({ family, recipe, triangles, front });
    await release.click();
    await expect.poll(() => page.workers().length).toBe(0);
  }
  const last = observations[1];
  if (!last || !observations[0]) throw Error("Missing authored examples");
  expect(last.recipe).not.toBe(observations[0].recipe);
  await page.getByLabel("Geometry level").selectOption("2");
  await open.click();
  await expect(ready).toHaveText(s.name + " preview ready", { timeout: 45_000 });
  expect(await ready.getAttribute("data-recipe")).toBe(last.recipe);
  const triangles = Number(await ready.getAttribute("data-triangles"));
  expect(triangles).toBeGreaterThan(0);
  expect(triangles).toBeLessThan(last.triangles);
  const farName = last.family + "-far";
  const farImage = await canvas.screenshot({ path: info.outputPath(farName + ".png") });
  await info.attach(farName, { body: farImage, contentType: "image/png" });
  await view.selectOption("Front");
  await expect(ready).toHaveAttribute("data-view", "Front");
  const front = await pickPart();
  await release.click();
  await expect.poll(() => page.workers().length).toBe(0);
  await info.attach(s.id + "-report", {
    body: JSON.stringify(
      {
        schemaVersion: 1,
        seed: 1729,
        profile: info.project.name,
        observations,
        far: { recipe: last.recipe, triangles, front },
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
}
