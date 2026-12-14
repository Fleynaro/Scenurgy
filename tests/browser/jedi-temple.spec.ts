import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test, type Page, type TestInfo } from "@playwright/test";

const templeModules = [
  "jedi-temple-window-gallery",
  "jedi-temple-processional-stair",
  "jedi-temple-gilded-arcade",
  "jedi-temple-lantern-passage",
  "jedi-archives",
  "jedi-temple-skylight-hall",
  "jedi-temple-processional-hall",
  "jedi-temple-high-council-chamber",
  "jedi-temple-star-map-rotunda",
] as const;

async function built(page: Page) {
  const preview = page.getByRole("region", { name: "Model preview" });
  await expect(preview.getByRole("status")).toContainText("triangles", { timeout: 40_000 });
  await expect(page.getByLabel("3D model")).toHaveAttribute("data-ready", "true", {
    timeout: 40_000,
  });
}

async function capture(page: Page, info: TestInfo, name: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save PNG" }).click();
  const path = info.outputPath(name + ".png");
  await (await pending).saveAs(path);
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(bytes.length).toBeGreaterThan(10_000);
  return createHash("sha256").update(bytes).digest("hex");
}

for (const id of templeModules) {
  test("Jedi Temple independent Models card: " + id, async ({ page }, info) => {
    await page.addInitScript({
      path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
    });
    await page.goto("/models.html?model=star-wars%2F" + id);
    await expect(page).toHaveURL((u) => u.searchParams.get("model") === "star-wars/" + id);
    await built(page);
    const normal = await capture(page, info, id + "-default");
    await page.getByRole("button", { name: "Parameters", exact: true }).click();
    const live = page.getByLabel("Live update");
    if (await live.isChecked()) await live.uncheck();
    const presets = page.getByLabel("Preset", { exact: true });
    const selected = await presets.inputValue();
    const choices = await presets
      .locator("option")
      .evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
    const different = choices.find((value) => value !== selected);
    if (different === undefined) throw Error("No editable variant for " + id);
    await presets.selectOption(different);
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    await built(page);
    expect(await capture(page, info, id + "-alternate")).not.toBe(normal);
  });
}
