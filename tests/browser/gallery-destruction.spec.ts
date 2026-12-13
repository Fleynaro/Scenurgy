import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

// Exercise the real installed builder, worker picker and painted framebuffer.
// No script injection into the scene and no hardcoded surface identifiers.
test("flies, damages separate points, resets and exits without replacing the ordinary model", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const failures: string[] = [];
  page.on("pageerror", (err) => failures.push(err.message));
  await page.goto("/models.html?model=star-wars%2Fvenator");
  const canvas = page.getByLabel("3D model");
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 40000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const range = page.getByRole("group", { name: "Destruction range" });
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
  const enter = button("Destruction range");
  await enter.click();
  await expect(range).toHaveAttribute("data-hits", "0", { timeout: 30000 });
  await expect(page.getByRole("complementary", { name: "Model inspector" })).toBeHidden();
  await expect(canvas).toHaveAttribute("data-quality", "hd");
  const clean = await capture("intact");

  // A paused flight can be examined before contact. A hit may not be
  // reported at launch, and oblique motion must not trigger Inspect.
  await page.getByLabel("Freeze on hit").check();
  await button("Pause effects").click();
  await canvas.click();
  await expect(range).toHaveAttribute("data-phase", "In flight");
  await expect(range).toHaveAttribute("data-hits", "0");
  await button("Advance one frame").click();
  await button("Resume effects").click();
  await expect(range).toHaveAttribute("data-hits", "1", { timeout: 18000 });
  await expect(button("Resume effects")).toBeVisible({ timeout: 12000 });
  await expect(range).toHaveAttribute("data-pieces", /^[1-9]/);
  const first = Number(await range.getAttribute("data-removed"));
  expect(first).toBeGreaterThan(0);
  await capture("contact");
  await page.screenshot({ path: info.outputPath("flight.png") });

  await canvas.hover();
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -210);
  await capture("close");
  await button("Fit flight view").click();
  await page.getByLabel("Projectile").selectOption("pulse");
  await page.getByLabel("Impact power").press("End");
  await page.getByLabel("Impact radius").press("End");
  await page.getByLabel("Gravity").check();
  await button("Resume effects").click();
  const size = await canvas.boundingBox();
  if (!size) throw Error("Missing flight canvas");
  await canvas.click({
    position: { x: size.width * 0.5 - size.height * 0.146, y: size.height * 0.642 },
  });
  await expect(range).toHaveAttribute("data-hits", "2", { timeout: 18000 });
  expect(Number(await range.getAttribute("data-removed"))).toBeGreaterThan(first);
  await expect(button("Resume effects")).toBeVisible({ timeout: 12000 });
  await capture("pulse");
  await button("Resume effects").click();
  await expect(range).toHaveAttribute("data-pieces", "0", { timeout: 30000 });
  const scarred = await capture("persistent");
  expect(scarred).not.toBe(clean);
  await button("Move closer").click();
  await expect(range).toHaveAttribute("data-hits", "2");
  await button("Reset damage").click();
  await expect(range).toHaveAttribute("data-hits", "0", { timeout: 16000 });
  await expect(range).toHaveAttribute("data-pieces", "0");
  expect(await capture("reset")).toBe(clean);

  // No deferred arrival can mark the source after release.
  await button("Pause effects").click();
  await canvas.click();
  await expect(range).toHaveAttribute("data-phase", "In flight");
  await page.keyboard.press("Escape");
  await expect(enter).toBeVisible();
  await ready();
  await expect(page.locator(".stage-info")).toHaveAttribute("data-triangles", amount ?? "");
  expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
  await expect(button("Wireframe")).toHaveAttribute("aria-pressed", "false");
  await enter.click();
  await expect(range).toHaveAttribute("data-hits", "0", { timeout: 15000 });
  await button("Exit flight").click();
  await expect(enter).toBeVisible();
  expect(failures).toEqual([]);
});
