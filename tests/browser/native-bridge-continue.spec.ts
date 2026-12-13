import { expect, test, type Locator } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as Fixture from "./native-bridge-continue.fixture";
import { archive } from "./player-checkpoint";

const script =
  "/@fs/" + fileURLToPath(new URL("./native-bridge-continue.fixture.ts", import.meta.url));
const toolbarClick = (locator: Locator) =>
  locator.evaluate((button) => {
    if (!(button instanceof HTMLButtonElement)) throw Error("Expected the ordinary Site toolbar");
    button.click();
  });

test("ordinary Continue inspects both native bridge approaches over optical-only water", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "The offline producer uses the development module server, not a deployed test endpoint.",
  );
  test.setTimeout(170_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });

  await page.goto("/world.html?type=site");
  const menu = page.getByLabel("World composer tool");
  await expect(menu.getByRole("option", { name: "Saved native bridge" })).toHaveCount(0);
  await expect(menu.getByRole("option", { name: "Standard", exact: true })).toHaveCount(1);
  const issued = await page.evaluate(async (url) => {
    const { publishWetBridgeCheckpoint } = (await import(url)) as typeof Fixture;
    return publishWetBridgeCheckpoint();
  }, script);
  await page.goto("/");
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText(
    "Verified native bridge · Select a piece to inspect its solid surface.",
    { timeout: 60_000 },
  );
  await expect(status).toHaveAttribute("data-world-id", issued.world);
  await expect(status).toHaveAttribute("data-timeline", /^player:resume-/u);
  await expect(status).not.toHaveAttribute("data-timeline", issued.root);
  await expect(status).toHaveAttribute("data-world-revision", "2");
  await expect(status).toHaveAttribute("data-world-source", "restored");
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(page.getByRole("button", { name: "Walk on ground", exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Save checkpoint|Replace checkpoint/u }),
  ).toBeHidden();

  const canvas = page.locator("#viewport");
  // Invoke the ordinary toolbar control directly, without a scroll-stability
  // wait while software WebGL is rendering. The tests below are real rays via
  // pointer coordinates and do not invoke the visible parts through a hook.
  await toolbarClick(page.getByRole("button", { name: "View top", exact: true }));
  await expect(status).toHaveAttribute("data-view", "top");
  const box = await canvas.boundingBox();
  if (!box) throw Error("No retained World canvas");
  const { min, max } = issued.extent;
  const aspect = box.width / box.height;
  const half = Math.max(max[2] - min[2], (max[0] - min[0]) / aspect) * 0.56;
  const middle = (k: 0 | 1 | 2) => (max[k] + min[k]) / 2;
  const select = async ([px, py, pz]: readonly [number, number, number]) => {
    const x = (px - middle(0)) / (2 * half * aspect);
    const z =
      ((pz - middle(2)) * Math.cos(0.006) - (py - middle(1)) * Math.sin(0.006)) / (2 * half);
    await page.mouse.click(box.x + (0.5 + x) * box.width, box.y + (0.5 + z) * box.height);
  };
  const part = page.getByLabel("Selected site part");
  await select(issued.water);
  await expect(part).toHaveText("water");
  for (const target of issued.chosen) {
    await select(target.point);
    const prefix = issued.owner + " · " + target.id + " · Solid contact at ";
    await expect.poll(async () => (await part.textContent())?.startsWith(prefix)).toBe(true);
    const measured = Number((await part.textContent())?.slice(prefix.length, -2));
    // The approaches slope: raster ray coordinates may be off the target
    // centroid by a pixel even when the two actual meshes agree at the pick.
    expect(Math.abs(measured - target.point[1])).toBeLessThan(0.03);
    if (target.id === "bridge") expect(measured).toBe(1.5);
  }
  await toolbarClick(page.getByRole("button", { name: "Frame selected object", exact: true }));
  await expect(status).toHaveAttribute("data-view", "perspective");
  await canvas.screenshot({ path: info.outputPath("native-wet-bridge-cold.png") });
  expect((await archive(page)).slot.digest).toBe(issued.slot);
  await toolbarClick(page.getByRole("button", { name: "Close world", exact: true }));
  await expect.poll(() => page.workers().length).toBe(0);
});
