import { expect, test, type Page } from "@playwright/test";
import { archive } from "./player-checkpoint";

const action = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const status = (page: Page, name: string) => page.getByRole("status", { name });

async function saved(page: Page) {
  const stored = await archive(page);
  const checkpoint = new Map(stored.entries).get(stored.slot.digest)?.checkpoint;
  if (!checkpoint) throw Error("Missing actual World in the production checkpoint slot");
  return { checkpoint, slot: stored.slot };
}

test("opts into an actual lower-road crossing, refuses 8 m and resumes the inferred grade", async ({
  page,
  context,
}, info) => {
  test.setTimeout(150_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html?type=site");
  await page.getByLabel("World composer tool").selectOption("Graded road survey");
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

  // Both are real independently authored dry courses. Neither an archive
  // fixture nor a feedback hook prepares an apron, deck or support for us.
  for (const [name, first, end] of [
    ["approach", [8, 0], [8, 5]],
    ["lower-street", [4, 11], [13, 11]],
  ] as const) {
    await action(page, "Draw course").click();
    await field(page, "Shape name").fill(name);
    await field(page, "Course layer").selectOption("road");
    for (const station of [first, end])
      await page.locator("#site-cell-" + station.join("-")).click();
    await action(page, "Save shape").click();
  }
  await action(page, "Generate world").click();
  const world = status(page, "World status");
  await expect(world).toHaveAttribute("data-visual-ready", "true", { timeout: 45_000 });
  await expect(world).toHaveAttribute("data-world-revision", "1");

  await page.getByText("Plan a free road terminal", { exact: true }).click();
  await field(page, "Terminal column (optional)").fill("8");
  await field(page, "Terminal row (optional)").fill("5");
  await action(page, "Review terminal").click();
  await expect(status(page, "Terminal status")).toContainText("Verified terminal 8, 5", {
    timeout: 15_000,
  });
  await action(page, "Apply reviewed terminal").click();
  await expect(world).toHaveAttribute("data-road-attachment", "prefix", { timeout: 40_000 });
  await expect(world).toHaveAttribute("data-world-revision", "2");
  await action(page, "Save checkpoint").click();
  await expect(status(page, "Checkpoint status")).toHaveText("Checkpoint saved.");
  const prefix = await saved(page);
  expect(prefix.checkpoint.batches).toHaveLength(2);

  await page.getByText("Plan an elevated approach", { exact: true }).click();
  const lower = field(page, "Lower road");
  const upperLength = field(page, "Upper length (m, optional)");
  const review = action(page, "Review grade");
  const apply = action(page, "Apply reviewed grade");
  const gradeStatus = status(page, "Grade status");
  await expect(lower).toHaveValue("separate");
  await lower.selectOption("protect");
  await upperLength.fill("8");
  await review.click();
  await expect(gradeStatus).toContainText("did not verify with the pinned dimensions", {
    timeout: 15_000,
  });
  await expect(upperLength).toHaveValue("8");
  await expect(apply).toBeHidden();
  await expect(world).toHaveAttribute("data-world-revision", "2");

  await upperLength.fill("");
  await review.click();
  await expect(gradeStatus).toContainText("10.75 m upper road and four supports", {
    timeout: 15_000,
  });
  await expect(gradeStatus).toContainText("Lower road clearance verified.");
  await expect(page.locator(".world-amendment pre")).toContainText(
    '"site-grade-crossing/1:3250:26000:10750"',
  );
  await expect(apply).toBeVisible();
  // Changing policy, even back to the same value, invalidates the review.
  await lower.selectOption("separate");
  await expect(apply).toBeHidden();
  await lower.selectOption("protect");
  await expect(apply).toBeHidden();
  await review.click();
  await expect(apply).toBeVisible({ timeout: 15_000 });
  await expect(world).toHaveAttribute("data-world-revision", "2");
  expect((await saved(page)).slot).toEqual(prefix.slot);

  await apply.click();
  await expect(world).toHaveAttribute("data-road-attachment", "grade", { timeout: 40_000 });
  await expect(world).toHaveAttribute("data-world-revision", "3");
  expect((await saved(page)).slot).toEqual(prefix.slot);
  await action(page, "Replace checkpoint").click();
  await expect(status(page, "Checkpoint status")).toHaveText("Checkpoint saved.");
  const complete = await saved(page);
  expect(complete.checkpoint.batches.slice(0, 2)).toEqual(prefix.checkpoint.batches);
  const append = complete.checkpoint.batches[2];
  const added = append?.events.filter((event) => event.kind === "Asset.Bind");
  expect(added).toHaveLength(6);
  expect(append?.events.find(({ kind }) => kind === "Constraint.Append")).toMatchObject({
    constraint: {
      data: {
        selection: { review: "site-grade-crossing/1:3250:26000:10750" },
        replay: { clearance: "retained-pavement/v1" },
      },
    },
  });
  const upperOwner = append?.outcome.bindings.upper;
  if (!upperOwner) throw Error("Missing the actual committed upper span");

  await action(page, "Close world").click();
  await page.goto("/");
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(world).toHaveAttribute("data-road-attachment", "grade", { timeout: 40_000 });
  await expect(world).toHaveAttribute("data-world-source", "restored");
  await expect(world).toHaveAttribute("data-world-revision", "3");
  await expect(world).not.toHaveAttribute("data-timeline", complete.checkpoint.head.timeline);
  await expect(lower).toHaveCount(0);
  await expect(apply).toHaveCount(0);

  // Inspect the actual top-rendered road faces. This sketch is a centred
  // 19 × 6.25 m survey; both drawn surfaces lie inside its original bounds.
  // Click the old street one cell west of the crossing, then the upper
  // deck at the crossing itself. No test code injects a selection.
  const canvas = field(page, "Generated site");
  await action(page, "View top").click();
  await expect(world).toHaveAttribute("data-view", "top");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw Error("Missing visible Site canvas");
  const aspect = box.width / box.height;
  const half = Math.max(19 * 6.25, (19 * 6.25) / aspect) * 0.56;
  const pick = (x: number, z: number) =>
    page.mouse.click(
      box.x + (0.5 + x / (2 * half * aspect)) * box.width,
      box.y + (0.5 + z / (2 * half)) * box.height,
    );
  await pick(-12.5, 12.5);
  await expect(field(page, "Selected site part")).toHaveText("path");
  await pick(-6.25, 12.5);
  await expect(field(page, "Selected site part")).toHaveText(upperOwner + " · pavement");
  await action(page, "Frame selected object").click();
  await expect(world).toHaveAttribute("data-focus-target", upperOwner);
  await canvas.screenshot({ path: info.outputPath("protected-crossing-continued.png") });
  expect((await saved(page)).slot).toEqual(complete.slot);
  await action(page, "Close world").click();
  await expect.poll(() => page.workers().length).toBe(0);
});
