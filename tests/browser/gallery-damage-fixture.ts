import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

// Exercise the real installed builder, worker picker and painted framebuffer.
// No script injection into the scene and no hardcoded surface identifiers.
export async function inspect(page: Page, info: TestInfo, key = "star-wars/venator") {
  test.setTimeout(150_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const failures: string[] = [];
  page.on("pageerror", (err) => failures.push(err.message));
  await page.goto("/models.html?model=" + encodeURIComponent(key));
  const canvas = page.getByLabel("3D model");
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 40000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const range = page.getByRole("group", { name: "Flight mode" });
  const capture = async (file: string) => {
    await ready();
    const pending = page.waitForEvent("download");
    await button("Save PNG").click();
    const path = info.outputPath(file + ".png");
    await (await pending).saveAs(path);
    await info.attach(file, { path, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(path))
      .digest("hex");
  };

  await ready();
  await page.getByLabel("Rendering quality", { exact: true }).selectOption("hd");
  await ready();
  const original = await canvas.elementHandle();
  const amount = await page.locator(".stage-info").getAttribute("data-triangles");
  const enter = button("Flight mode");
  await enter.click();
  await expect(range).toHaveAttribute("data-hits", "0", { timeout: 30000 });
  await expect(page.getByRole("complementary", { name: "Model inspector" })).toBeHidden();
  await expect(canvas).toHaveAttribute("data-quality", "hd");
  await expect(range).toHaveAttribute("data-damage", "safe");
  await expect(page.getByLabel("Impact tool")).toHaveCount(0);
  const toggle = page.getByRole("checkbox", { name: "Enable damage" });
  const arm = async () => {
    await toggle.check();
    await expect(range).toHaveAttribute("data-damage", "armed", { timeout: 30000 });
  };
  return { button, canvas, range, capture, ready, original, amount, enter, failures, arm, toggle };
}
