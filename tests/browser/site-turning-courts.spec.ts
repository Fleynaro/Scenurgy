import { expect, test } from "@playwright/test";
import type { GroundFrame } from "../../apps/client/diagnostics/ground-samples";

// The gallery, import dialog and an injected camera never participate.
// Drive a reopened world from the public street with a normal key press.
test("edit and revisit The turning courts, then climb from the signed approach", async ({
  page,
  context,
}, info) => {
  test.setTimeout(215_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("/world.html");
  await page.getByText("Ready-made examples", { exact: true }).click();
  await page.getByRole("button", { name: "The turning courts", exact: true }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toContainText("The turning courts ready", { timeout: 30_000 });
  await expect(page.getByLabel("World seed")).toHaveValue("9171");
  const edit = page.getByRole("button", { name: "Edit spatial sketch", exact: true });
  if (!(await edit.isVisible())) await page.getByText("Director JSON", { exact: true }).click();
  await edit.click({ timeout: 10_000 });
  await expect(page.getByLabel("World composer tool")).toHaveValue("Walkable interiors");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  await expect(status).toHaveText("3 objects ready", { timeout: 60_000 });
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  const original = await status.getAttribute("data-world-id");
  if (!original) throw Error("No authored world");
  await page
    .locator("#viewport")
    .screenshot({ path: info.outputPath("overview.jpg"), quality: 92 });
  await page.getByRole("button", { name: "Save checkpoint", exact: true }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.close();

  const recovered = await context.newPage();
  recovered.on("pageerror", (e) => errors.push(e));
  // The native lease reads this flag only once, while mounting.
  // Arm before Continue; a post-render observer would see no frames.
  await recovered.addInitScript(() => {
    const arm = new MutationObserver(() => {
      const viewport = document.querySelector("canvas#viewport");
      if (!viewport) return;
      viewport.setAttribute("data-measure-ground", "");
      arm.disconnect();
    });
    arm.observe(document, { childList: true, subtree: true });
  });
  await recovered.goto("/");
  await recovered.getByRole("link", { name: "Continue", exact: true }).click();
  const cold = recovered.getByRole("status", { name: "World status" });
  await expect(cold).toHaveText("3 objects ready", { timeout: 60_000 });
  await expect(cold).toHaveAttribute("data-world-source", "restored");
  await expect(cold).toHaveAttribute("data-world-id", original);
  await expect(cold).toHaveAttribute("data-world-revision", "1");
  await expect(cold).toHaveAttribute("data-visual-ready", "true");

  const canvas = recovered.locator("#viewport");
  // Read-only public benchmark evidence from the real native controller.
  // The observer cannot place the avatar, settle a step or supply a mesh.
  const observer = await canvas.evaluateHandle((element) => {
    if (!element.hasAttribute("data-measure-ground")) throw Error("Missing ground measurement");
    const pose = { x: Infinity, y: 0, firstX: NaN, firstY: NaN, previous: NaN, rises: 0 };
    element.addEventListener("scenurgy:ground-frame", (event) => {
      const { centre, attempts } = (event as CustomEvent<GroundFrame>).detail;
      if (Number.isNaN(pose.firstX)) {
        pose.firstX = centre[0];
        pose.firstY = centre[1];
      }
      pose.x = centre[0];
      pose.y = centre[1];
      for (const attempt of attempts) {
        if (attempt.centre[1] - pose.previous > 0.02) pose.rises++;
        pose.previous = attempt.centre[1];
      }
    });
    return pose;
  });
  await recovered.getByRole("button", { name: "Walk on ground" }).click();
  await expect(cold).toHaveAttribute("data-view", "walking", { timeout: 35_000 });
  await expect(cold).toHaveAttribute("data-collision-ready", "true");
  await expect(canvas).toBeFocused();
  await expect
    .poll(() => observer.evaluate((p) => Number.isFinite(p.x)), { timeout: 10_000 })
    .toBe(true);
  const walkTo = async (x: number) => {
    await recovered.keyboard.down("w");
    try {
      await expect
        .poll(() => observer.evaluate((p) => p.x), { timeout: 100_000, intervals: [250] })
        .toBeLessThan(x);
    } finally {
      await recovered.keyboard.up("w");
    }
  };
  await walkTo(-13.3);
  await canvas.screenshot({ path: info.outputPath("stairs.jpg"), quality: 94 });
  await walkTo(-28.3);
  await canvas.screenshot({ path: info.outputPath("landing.jpg"), quality: 94 });
  const pose = await observer.jsonValue();
  expect(pose.firstX).toBeGreaterThan(30);
  expect(pose.y - pose.firstY).toBeGreaterThan(3);
  expect(pose.rises).toBe(31);
  expect(errors).toEqual([]);
});
