import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

async function open(page: Page, info: TestInfo, species: string) {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=animals%2F" + species);
  const canvas = page.getByLabel("3D model");
  await expect
    .poll(
      async () => {
        const alert = await page.getByRole("alert").allTextContents();
        return alert.length ? alert.join("\n") : await canvas.getAttribute("data-ready");
      },
      { timeout: 45000 },
    )
    .toBe("true");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const quality = page.getByLabel("Rendering quality", { exact: true });
  const snap = async (name: string) => {
    const save = page.waitForEvent("download");
    await button("Save PNG").click();
    const path = info.outputPath(name + ".png");
    await (await save).saveAs(path);
    return createHash("sha256")
      .update(await readFile(path))
      .digest("hex");
  };
  await button("Animate").click();
  return { canvas, button, quality, snap };
}

test("captures actual HD horse expressions and a return to the same neutral face", async ({
  page,
}, info) => {
  const { canvas, button, quality, snap } = await open(page, info, "horse");
  await quality.selectOption("hd");
  await expect(canvas).toHaveAttribute("data-quality", "hd");
  await button("Face close-up").click();
  const neutral = await snap("horse-neutral-hd");
  await button("Open").click();
  await expect(page.getByLabel("jawOpen", { exact: true })).toHaveValue("1");
  const opened = await snap("horse-jaw-open-hd");
  expect(opened).not.toBe(neutral);
  await button("Pant").click();
  await expect(page.getByLabel("tongueOut", { exact: true })).toHaveValue("0.96");
  expect(await snap("horse-jaw-tongue-hd")).not.toBe(opened);
  await page.getByRole("button", { name: "Reset expression" }).click();
  expect(await snap("horse-jaw-reset-hd")).toBe(neutral);
});

for (const species of ["horse", "imported-horse", "dog"]) {
  test(
    species + " can scrub the fitted walking clip in a retained HD canvas",
    async ({ page }, info) => {
      const { canvas, quality, snap } = await open(page, info, species);
      const stats = page.locator(".stage-info"),
        count = await stats.getAttribute("data-triangles");
      const before = await canvas.elementHandle();
      await quality.selectOption("hd");
      await expect(canvas).toHaveAttribute("data-quality", "hd");
      await page.getByLabel("Animation clip").selectOption("walk");
      const seek = page.getByLabel("Animation progress");
      await seek.fill("12.5");
      await expect(page.getByRole("button", { name: "Play animation" })).toBeVisible();
      const a = await snap(species + "-walk-start");
      await seek.fill("37.5");
      expect(await snap(species + "-walk-middle")).not.toBe(a);
      await seek.fill("75");
      expect(await snap(species + "-walk-late")).not.toBe(a);
      await seek.fill("12.5");
      expect(await snap(species + "-walk-seek-return")).toBe(a);
      expect(await before?.evaluate((node) => node.isConnected)).toBe(true);
      await expect(stats).toHaveAttribute("data-triangles", count ?? "");
    },
  );
}
