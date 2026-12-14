import { expect, test } from "@playwright/test";
import { archive } from "./player-checkpoint";

test("selects and saves a verified outlet or keeps the exact pinned crossing unresolved", async ({
  page,
}, info) => {
  test.setTimeout(140_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const status = page.getByRole("status", { name: "World status" });
  const slotStatus = page.getByRole("status", { name: "Checkpoint status" });
  const title = page.getByText("Plan an upper road crossing", { exact: true });
  const survey = async (east: boolean) => {
    await page.goto("/world.html?type=site");
    const edition = page.getByLabel("World composer tool");
    await expect(edition).toHaveValue("Standard");
    await expect(title).toHaveCount(0);
    await edition.selectOption("Signed road survey");
    await button("Start empty").click();
    await field("World seed").fill(east ? "5710831" : "2597140");
    await page.getByText("Landscape & appearance", { exact: true }).click();
    for (const [label, value] of [
      ["Grid width (cells)", "19"],
      ["Cell size (m)", east ? "4.88" : "6.25"],
      ["Relief (m)", east ? "1" : "0"],
      ["Vegetation density (0–1)", "0"],
      ["Palette hue (°)", "44"],
      ["Era · traditional to advanced (0–1)", "0.7"],
      ["Finish · plain to ornate (0–1)", "0.42"],
    ] as const) {
      await field(label).fill(value);
      await field(label).blur();
    }
    await button("Draw course").click();
    await field("Shape name").fill("avenue");
    await field("Course layer").selectOption("road");
    const stations = east
      ? ([
          [18, 10],
          [11, 10],
        ] as const)
      : ([
          [11, 0],
          [11, 7],
        ] as const);
    for (const [x, z] of stations)
      await page.locator("#site-cell-" + String(x) + "-" + String(z)).click();
    await button("Save shape").click();

    if (!east) {
      // Both roads yield genuine signed outlets. The canonical first is
      // tight against its signed page's lateral margin; no complete deck
      // with two legal seats fits there. The north outlet remains viable.
      await button("Draw course").click();
      await field("Shape name").fill("edgebound");
      await field("Course layer").selectOption("road");
      await page.locator("#site-cell-0-7").click();
      await page.locator("#site-cell-7-7").click();
      await button("Save shape").click();
    }
    if (east) {
      // A real sloped substrate, not merely fractional spacing, must still
      // refuse a flat footing. Preserve the exact Director pitch and permissions.
      await page.getByText("Director JSON", { exact: true }).click();
      await button("Build JSON draft").click();
      const editor = field("World.Generate JSON");
      await expect(editor).toBeEnabled();
      const draft = JSON.parse(await editor.inputValue()) as {
        scope: { max: [number, number, number] };
        constraints: { op: string; args: number[] }[];
        shapes: Record<string, { vertices: number[][] }>;
      };
      const resolution = draft.constraints.find(({ op }) => op === "site:resolution");
      const course = draft.shapes["course.avenue"];
      if (!resolution || !course) throw Error("Missing authored spacing or course");
      const spacing = 4.875;
      draft.scope.max[0] = draft.scope.max[2] = 19 * spacing;
      resolution.args[0] = spacing;
      course.vertices = stations.map(([x, z]) => [(x + 0.5) * spacing, (z + 0.5) * spacing]);
      await editor.fill(JSON.stringify(draft));
      await button("Generate from JSON").click();
    } else await button("Generate world").click();
    await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45_000 });
    await expect(status).toHaveAttribute("data-world-revision", "1");
    await expect(status).not.toHaveAttribute("data-committed-road");
    await title.click();
    await expect(field("Road outlet")).toContainText(east ? "East · station" : "North · station");
  };
  const review = async (grade: string) => {
    await field("Maximum grade (‰)").fill(grade);
    await button("Review crossing").click();
    await expect(button("Apply reviewed crossing")).toBeVisible();
    const raw = await page.locator(".world-amendment pre").innerText();
    expect(raw).toContain('"roads:crossing"');
    expect(raw).toContain("," + grade + "]");
    return raw;
  };
  const save = async (name: "Save checkpoint" | "Replace checkpoint") => {
    await button(name).click();
    await expect(slotStatus).toHaveText("Checkpoint saved.");
    const stored = await archive(page);
    const checkpoint = new Map(stored.entries).get(stored.slot.digest)?.checkpoint;
    if (!checkpoint) throw Error("Expected an actual checkpoint");
    return { slot: stored.slot, checkpoint };
  };

  await survey(false);
  const original = await save("Save checkpoint");
  const reviewStatus = page.getByRole("status", { name: "Crossing status" });
  const outlet = field("Road outlet");
  await expect(outlet).toHaveValue("automatic");
  await expect(outlet.locator("option")).toHaveText([
    "Choose a verified outlet automatically",
    "West · station 0, 7",
    "North · station 11, 0",
  ]);
  // A pin is never silently replaced by the better outlet.
  await outlet.selectOption("road:0:7:-1:0");
  await button("Review crossing").click();
  await expect(reviewStatus).toContainText("could not be reviewed");
  await expect(button("Apply reviewed crossing")).toBeHidden();
  await outlet.selectOption("automatic");
  expect(await review("35")).toContain('"args":["road:11:0:0:-1",35]');
  await expect(reviewStatus).toContainText("Verified option: North · station 11, 0");
  await field("Maximum grade (‰)").fill("44");
  await expect(button("Apply reviewed crossing")).toBeHidden();
  await expect(status).toHaveAttribute("data-world-revision", "1");
  expect(await review("44")).toContain('"args":["road:11:0:0:-1",44]');
  await expect(reviewStatus).toContainText("Verified option: North · station 11, 0");
  expect((await archive(page)).slot).toEqual(original.slot);
  await button("Apply reviewed crossing").click();
  await expect(status).toHaveAttribute("data-committed-road", "visible", { timeout: 45_000 });
  await expect(status).toHaveAttribute("data-world-source", "amended");
  await expect(status).toHaveAttribute("data-world-revision", "2");
  const lane = await status.getAttribute("data-committed-road-owner");
  if (!lane) throw Error("Expected a committed lane draw");
  await expect(title).toHaveCount(0);
  expect((await archive(page)).slot).toEqual(original.slot);
  const crossed = await save("Replace checkpoint");
  expect(crossed.checkpoint.head.world).toBe(original.checkpoint.head.world);
  expect(crossed.checkpoint.head.timeline).toBe(original.checkpoint.head.timeline);
  expect(crossed.checkpoint.head.revision).toBe(2);
  expect(crossed.checkpoint.batches[1]?.events).toContainEqual(
    expect.objectContaining({
      kind: "Asset.Bind",
      binding: expect.objectContaining({ owner: lane }),
    }),
  );

  await button("Close world").click();
  await page.goto("/");
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(status).toHaveAttribute("data-committed-road-owner", lane, { timeout: 45_000 });
  await expect(status).not.toHaveAttribute("data-timeline", crossed.checkpoint.head.timeline);
  await expect(title).toHaveCount(0);
  await expect(button("Replace checkpoint")).toBeHidden();
  await page.getByLabel("Generated site", { exact: true }).screenshot({
    path: info.outputPath("authored-saved-upper-crossing.png"),
  });
  expect((await archive(page)).slot).toEqual(crossed.slot);
  await button("Close world").click();

  await survey(true);
  await field("Maximum grade (‰)").fill("52");
  await button("Review crossing").click();
  await expect(reviewStatus).toContainText("This bounded review did not rule out a crossing.");
  await expect(button("Apply reviewed crossing")).toBeHidden();
  await expect(status).toHaveAttribute("data-world-revision", "1");
  expect((await archive(page)).slot).toEqual(crossed.slot);
  // The explicit pin still admits its exact request and gets the ordinary
  // independent terminal refusal when the user chooses to try it regardless.
  await outlet.selectOption("road:18:10:1:0");
  expect(await review("52")).toContain('"args":["road:18:10:1:0",52]');
  await expect(reviewStatus).toContainText("Pinned outlet: East · station 18, 10");
  await button("Apply reviewed crossing").click();
  await expect(status).toContainText("No verified crossing was found within the search bounds.", {
    timeout: 45_000,
  });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  await expect(status).not.toHaveAttribute("data-committed-road");
  await expect(title).toBeVisible();
  await expect(button("Retry same crossing")).toHaveCount(0);
  await expect(button("Replace checkpoint")).toBeEnabled();
  expect((await archive(page)).slot).toEqual(crossed.slot);
  const unavailable = await save("Replace checkpoint");
  expect(unavailable.checkpoint.batches).toHaveLength(1);
  expect(unavailable.checkpoint.receipts.map(({ kind }) => kind)).toEqual([
    "Committed",
    "Cancelled",
  ]);
});
