import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as GradeFixture from "./literal-grade-continue.fixture";
import { archive } from "./player-checkpoint";

const script =
  "/@fs/" + fileURLToPath(new URL("./literal-grade-continue.fixture.ts", import.meta.url));

test("ordinary Continue draws the exact retained road grade without an authoring tool", async ({
  page,
  browser,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "The offline producer uses the development module server; shipped Continue itself has no test hooks.",
  );
  test.setTimeout(120_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const prepare = async (target: typeof page, rewrite = false) => {
    await target.goto("/world.html?type=site");
    await expect(
      target
        .getByLabel("World composer tool")
        .getByRole("option", { name: "Saved road grade", exact: true }),
    ).toHaveCount(0);
    const result = await target.evaluate(
      async ({ url, rewrite }) => {
        const { publishGradeCheckpoint } = (await import(url)) as typeof GradeFixture;
        return publishGradeCheckpoint(rewrite);
      },
      { url: script, rewrite },
    );
    await target.goto("/");
    await target.getByRole("link", { name: "Continue", exact: true }).click();
    return result;
  };
  const issued = await prepare(page);
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText("Verified road grade · Visual inspection only.", {
    timeout: 45_000,
  });
  await expect(status).toHaveAttribute("data-world-id", issued.world);
  await expect(status).toHaveAttribute("data-timeline", /^player:resume-/u);
  await expect(status).not.toHaveAttribute("data-timeline", issued.root);
  await expect(status).toHaveAttribute("data-world-revision", "3");
  await expect(status).toHaveAttribute("data-world-source", "restored");
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(page.getByRole("button", { name: "Walk on ground", exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Save checkpoint|Replace checkpoint/u }),
  ).toBeHidden();
  await expect(page.getByText("Plan an upper road crossing", { exact: true })).toHaveCount(0);

  // Inspect actual rendered geometry through the ordinary orthographic viewport
  // and pointer pick. The archive producer independently measured triangle centres.
  const canvas = page.locator("#viewport");
  await canvas.screenshot({ path: info.outputPath("restored-grade-perspective.png") });
  await page.getByRole("button", { name: "View top", exact: true }).click();
  await expect(status).toHaveAttribute("data-view", "top");
  const c = await canvas.boundingBox();
  if (!c) throw Error("Missing Site canvas");
  const { min, max } = issued.extent;
  const aspect = c.width / c.height;
  const half =
    Math.max(Number(max[2]) - Number(min[2]), (Number(max[0]) - Number(min[0])) / aspect) * 0.56;
  const center = (k: number) => (Number(max[k]) + Number(min[k])) / 2;
  const selected = page.getByLabel("Selected site part");
  for (const { point, expect: owner } of issued.targets) {
    const x = (point[0] - center(0)) / (2 * half * aspect);
    const z =
      ((point[2] - center(2)) * Math.cos(0.006) - (point[1] - center(1)) * Math.sin(0.006)) /
      (2 * half);
    await page.mouse.click(c.x + (0.5 + x) * c.width, c.y + (0.5 + z) * c.height);
    await expect(selected).toHaveText(owner);
  }
  await page.getByRole("button", { name: "Frame selected object", exact: true }).click();
  await expect(status).toHaveAttribute("data-view", "perspective");
  await canvas.screenshot({ path: info.outputPath("literal-road-seam-close.png") });
  expect((await archive(page)).slot.digest).toBe(issued.slot);
  await page.getByRole("button", { name: "Close world", exact: true }).click();
  await expect.poll(() => page.workers().length).toBe(0);

  const other = await browser.newContext();
  try {
    const forged = await other.newPage();
    const rejectedAtPhysicalProof = forged.waitForEvent("console", {
      predicate: (entry) =>
        entry.type() === "error" &&
        entry.text().includes("The saved road grade could not be completely verified."),
      timeout: 45_000,
    });
    const denied = await prepare(forged, true);
    const refusal = forged.getByRole("status", { name: "World status" });
    await expect(refusal).toHaveText("Could not open the saved world.", { timeout: 45_000 });
    await rejectedAtPhysicalProof;
    await expect(refusal).not.toHaveAttribute("data-visual-ready", "true");
    expect((await archive(forged)).slot.digest).toBe(denied.slot);
    await expect.poll(() => forged.workers().length).toBe(0);
  } finally {
    await other.close();
  }
});
