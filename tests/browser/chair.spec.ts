import { expect, test } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const views = ["Perspective", "Front", "Back", "Left", "Right"] as const;

test("Studio reviews the actual chair families from canonical cameras and releases each preview", async ({
  page,
  browser,
}, testInfo) => {
  await page.goto("/studio.html");
  await page.getByLabel("Preview object").selectOption("chair");
  const open = page.getByRole("button", { name: "Open isolated preview" });
  const observations: {
    readonly style: string;
    readonly wood: string;
    readonly recipe: string | null;
    readonly figures: readonly string[];
    readonly reportedGeometry: unknown;
  }[] = [];
  for (const [style, wood] of [
    ["ladder", "oak"],
    ["upholstered", "walnut"],
  ] as const) {
    await page.getByLabel("Construction").selectOption(style);
    await page.getByLabel("Wood").selectOption(wood);
    await open.click();
    const status = page.getByRole("status", { name: "Chair preview status" });
    await expect(status).toHaveText(/Chair preview (ready|failed)/, { timeout: 45000 });
    await expect(status).toHaveText("Chair preview ready");
    await expect(status).toHaveAttribute("data-recipe", /^[a-f0-9]{64}$/u);
    expect(page.workers()).toHaveLength(1);
    const report = page.getByLabel("Probe diagnostics");
    await page.getByRole("button", { name: "Measure probe" }).click();
    const data: unknown = JSON.parse((await report.textContent()) ?? "null");
    expect(data).toMatchObject({
      parts: 14,
      triangles: 8232,
      finishes: style === "ladder" ? 1 : 2,
    });
    const canvas = page.getByLabel("Generated chair preview");
    const figures: string[] = [];
    for (const view of views) {
      // Acknowledgement comes from the actual Babylon render loop after it
      // observes the selected camera, rather than an arbitrary screenshot delay.
      await page.getByLabel("Camera view").selectOption(view);
      await expect(status).toHaveAttribute("data-view", view);
      const figure = `${style}-${view.toLowerCase()}.png`;
      figures.push(figure);
      const evidence = await canvas.screenshot({ path: testInfo.outputPath(figure) });
      await testInfo.attach(`${style}-${view.toLowerCase()}`, {
        body: evidence,
        contentType: "image/png",
      });
    }
    observations.push({
      style,
      wood,
      recipe: await status.getAttribute("data-recipe"),
      figures,
      reportedGeometry: data,
    });
    await page.getByRole("button", { name: "Release probe resources" }).click();
    await expect(status).toHaveText("Resources released");
    await expect.poll(() => page.workers().length).toBe(0);
    await expect(open).toBeEnabled();
  }
  // Reopen the same upholstered recipe with the provider-owned cheap level.
  // The level changes emitted buffers, not the pinned chair construction.
  const recipe = await page
    .getByRole("status", { name: "Chair preview status" })
    .getAttribute("data-recipe");
  await page.getByLabel("Geometry level").selectOption("1");
  await open.click();
  const far = page.getByRole("status", { name: "Chair preview status" });
  await expect(far).toHaveText("Chair preview ready");
  expect(await far.getAttribute("data-recipe")).toBe(recipe);
  await expect(far).toHaveAttribute("data-triangles", "168");
  await expect(far).toHaveAttribute("data-parts", "14");
  const image = await page
    .getByLabel("Generated chair preview")
    .screenshot({ path: testInfo.outputPath("upholstered-far.png") });
  await testInfo.attach("upholstered-far", { body: image, contentType: "image/png" });
  await page.getByRole("button", { name: "Release probe resources" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
  // Keep reproducibility pins beside the rendered pixels. Captures describe
  // visual readiness in these profiles and carry no mobile or physics result.
  const reportPath = testInfo.outputPath("chair-report.json");
  await writeFile(
    reportPath,
    JSON.stringify(
      {
        schemaVersion: 1,
        seed: 1729,
        profile: testInfo.project.name,
        source: {
          revision: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
          lockSha256: createHash("sha256")
            .update(await readFile("package-lock.json"))
            .digest("hex"),
        },
        browser: { version: browser.version(), viewport: page.viewportSize() },
        observations,
        far: {
          style: "upholstered",
          wood: "walnut",
          recipe,
          triangles: 168,
          figure: "upholstered-far.png",
        },
      },
      null,
      2,
    ),
  );
  await testInfo.attach("chair-report", { path: reportPath, contentType: "application/json" });
});
