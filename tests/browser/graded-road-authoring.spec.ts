import { expect, test, type Page } from "@playwright/test";
import { archive } from "./player-checkpoint";

const action = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const status = (page: Page) => page.getByRole("status", { name: "World status" });

/** Only read the package-independent production save slot after a human action. */
async function saved(page: Page) {
  const pack = await archive(page);
  const checkpoint = new Map(pack.entries).get(pack.slot.digest)?.checkpoint;
  if (!checkpoint) throw Error("Expected a real saved World checkpoint");
  return { slot: pack.slot, checkpoint };
}

test("reviews, builds, saves and continues an actual signed grade from the ordinary editor", async ({
  page,
  context,
}, info) => {
  test.setTimeout(140_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html?type=site");
  const tool = page.getByLabel("World composer tool");
  await expect(tool).toHaveValue("Standard");
  await expect(tool.getByRole("option", { name: "Signed road survey", exact: true })).toHaveCount(
    1,
  );
  await tool.selectOption("Graded road survey");
  await action(page, "Start empty").click();
  await field(page, "World seed").fill("71004217");
  await page.getByText("Landscape & appearance", { exact: true }).click();
  for (const [name, value] of [
    ["Grid width (cells)", "19"],
    ["Cell size (m)", "6.25"],
    ["Relief (m)", "0"],
    ["Vegetation density (0–1)", "0"],
    ["Generated rivers", "0"],
    ["Generated lakes", "0"],
  ] as const) {
    await field(page, name).fill(value);
    await field(page, name).blur();
  }
  await action(page, "Draw course").click();
  await field(page, "Shape name").fill("lane");
  await field(page, "Course layer").selectOption("road");
  await page.locator("#site-cell-8-0").click();
  await page.locator("#site-cell-8-5").click();
  await action(page, "Save shape").click();
  await action(page, "Generate world").click();
  const world = status(page);
  await expect(world).toHaveAttribute("data-visual-ready", "true", { timeout: 45_000 });
  await expect(world).toHaveAttribute("data-world-revision", "1");
  await action(page, "Save checkpoint").click();
  const checks = page.getByRole("status", { name: "Checkpoint status" });
  await expect(checks).toHaveText("Checkpoint saved.");
  const original = await saved(page);

  await page.getByText("Plan a free road terminal", { exact: true }).click();
  const terminalStatus = page.getByRole("status", { name: "Terminal status" });
  // This real road also meets the boundary at (8, 0); that signed through
  // mouth does not give approval to replace an existing street owner.
  await field(page, "Terminal column (optional)").fill("8");
  await field(page, "Terminal row (optional)").fill("0");
  await action(page, "Review terminal").click();
  await expect(terminalStatus).toContainText("No free interior terminal was verified.");
  await expect(action(page, "Apply reviewed terminal")).toBeHidden();
  await field(page, "Terminal column (optional)").fill("");
  await field(page, "Terminal row (optional)").fill("");
  await action(page, "Review terminal").click();
  await expect(terminalStatus).toContainText("Verified terminal 8, 5");
  await expect(page.locator(".world-amendment pre")).toContainText('"roadjoin:connect"');
  await expect(world).toHaveAttribute("data-world-revision", "1");
  expect((await saved(page)).slot).toEqual(original.slot);
  await action(page, "Apply reviewed terminal").click();
  await expect(world).toHaveAttribute("data-road-attachment", "prefix", { timeout: 45_000 });
  await expect(world).toHaveAttribute("data-world-revision", "2");
  expect((await saved(page)).slot).toEqual(original.slot);
  await action(page, "Replace checkpoint").click();
  await expect(checks).toHaveText("Checkpoint saved.");
  const prefix = await saved(page);
  expect(prefix.checkpoint.batches.slice(0, 1)).toEqual(original.checkpoint.batches);
  const prefixBindings = prefix.checkpoint.batches[1]?.events.flatMap((row) =>
    row.kind === "Asset.Bind" ? [row.binding.owner] : [],
  );
  expect(prefixBindings).toHaveLength(2);
  expect(prefix.checkpoint.head.world).toBe(original.checkpoint.head.world);

  const continuation = await context.newPage();
  try {
    await continuation.goto("/");
    await continuation.getByRole("link", { name: "Continue", exact: true }).click();
    await expect(status(continuation)).toHaveAttribute("data-road-attachment", "prefix", {
      timeout: 45_000,
    });
    await expect(continuation.getByText("Plan an elevated approach", { exact: true })).toHaveCount(
      0,
    );
    await expect(action(continuation, "Replace checkpoint")).toBeHidden();
  } finally {
    await continuation.close();
  }

  await page.getByText("Plan an elevated approach", { exact: true }).click();
  await field(page, "Rise (m)").fill("3");
  await action(page, "Review grade").click();
  const gradeStatus = page.getByRole("status", { name: "Grade status" });
  await expect(gradeStatus).toContainText("24 m ramp");
  await field(page, "Rise (m)").fill("3.25");
  await expect(action(page, "Apply reviewed grade")).toBeHidden();
  await action(page, "Review grade").click();
  await expect(gradeStatus).toContainText("Verified 3.25 m rise, 26 m ramp, 8 m upper road");
  await expect(page.locator(".world-amendment pre")).toContainText('"gradejoin:extend"');
  await expect(world).toHaveAttribute("data-world-revision", "2");
  expect((await saved(page)).slot).toEqual(prefix.slot);
  await action(page, "Apply reviewed grade").click();
  await expect(world).toHaveAttribute("data-road-attachment", "grade", { timeout: 45_000 });
  await expect(world).toHaveAttribute("data-world-revision", "3");
  await expect(world).toHaveAttribute("data-world-source", "amended");
  await expect(action(page, "Review grade")).toHaveCount(0);
  expect((await saved(page)).slot).toEqual(prefix.slot);

  await action(page, "Replace checkpoint").click();
  await expect(checks).toHaveText("Checkpoint saved.");
  const complete = await saved(page);
  expect(complete.checkpoint.batches.slice(0, 2)).toEqual(prefix.checkpoint.batches);
  const append = complete.checkpoint.batches[2];
  expect(append?.events.filter((e) => e.kind === "Asset.Bind")).toHaveLength(6);
  expect(append?.events.find((e) => e.kind === "Constraint.Append")).toMatchObject({
    constraint: { type: "gradejoin:Approach.v2" },
  });
  await action(page, "Close world").click();
  await page.goto("/");
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(world).toHaveAttribute("data-road-attachment", "grade", { timeout: 45_000 });
  await expect(world).toHaveText("Verified road grade · Visual inspection only.");
  await expect(world).toHaveAttribute("data-world-source", "restored");
  await expect(world).not.toHaveAttribute("data-timeline", complete.checkpoint.head.timeline);
  await expect(action(page, "Review grade")).toHaveCount(0);
  await expect(action(page, "Walk on ground")).toHaveCount(0);
  const canvas = page.getByLabel("Generated site", { exact: true });
  await canvas.screenshot({ path: info.outputPath("graded-road-authoring-continued.png") });
  expect((await saved(page)).slot).toEqual(complete.slot);
  await action(page, "Close world").click();
  await expect.poll(() => page.workers().length).toBe(0);
});
