import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as NativeFixture from "./native-connect-continue.fixture";
import { archive } from "./player-checkpoint";

const script =
  "/@fs/" + fileURLToPath(new URL("./native-connect-continue.fixture.ts", import.meta.url));

test("ordinary Continue verifies and inspects a pinned native Route without a writer", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "The test-only offline checkpoint producer uses the development module server.",
  );
  test.setTimeout(120_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });

  await page.goto("/world.html?type=site");
  const tool = page.getByLabel("World composer tool");
  await expect(tool.getByRole("option", { name: "Saved native connection" })).toHaveCount(0);
  await expect(tool.getByRole("option", { name: "Standard", exact: true })).toHaveCount(1);

  const issued = await page.evaluate(async (url) => {
    const { publishNativeRouteCheckpoint } = (await import(url)) as typeof NativeFixture;
    return publishNativeRouteCheckpoint();
  }, script);
  await page.goto("/");
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText(
    "Verified native road · Select a piece to inspect its solid surface.",
    { timeout: 45_000 },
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
  await page.getByRole("button", { name: "View top", exact: true }).click();
  const c = await canvas.boundingBox();
  if (!c) throw Error("Missing World canvas");
  const { min, max } = issued.extent;
  const aspect = c.width / c.height;
  const half = Math.max(max[2] - min[2], (max[0] - min[0]) / aspect) * 0.56;
  const center = (k: 0 | 1 | 2) => (max[k] + min[k]) / 2;
  const selected = page.getByLabel("Selected site part");
  for (const { id, point } of issued.targets) {
    const x = (point[0] - center(0)) / (2 * half * aspect);
    const z =
      ((point[2] - center(2)) * Math.cos(0.006) - (point[1] - center(1)) * Math.sin(0.006)) /
      (2 * half);
    await page.mouse.click(c.x + (0.5 + x) * c.width, c.y + (0.5 + z) * c.height);
    await expect(selected).toHaveText(
      issued.owner + " · " + id + " · Solid contact at " + point[1].toFixed(3) + " m",
    );
  }
  await page.getByRole("button", { name: "Frame selected object", exact: true }).click();
  await expect(status).toHaveAttribute("data-view", "perspective");
  await canvas.screenshot({ path: info.outputPath("native-route-v1-cold.png") });
  expect((await archive(page)).slot.digest).toBe(issued.slot);
  await page.getByRole("button", { name: "Close world", exact: true }).click();
  await expect.poll(() => page.workers().length).toBe(0);
});
