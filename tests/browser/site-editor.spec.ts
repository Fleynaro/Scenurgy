import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

/** @param page - Normal player route. @param x - Zero-based column. @param z - Zero-based row. */
const cell = (page: Page, x: number, z: number) =>
  page.getByRole("gridcell", { name: new RegExp("^Cell " + String(x) + ", " + String(z) + " ·") });

/** @param page - Player document with a reviewed Director draft. */
async function reopenSketch(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Edit spatial sketch" }).click();
  // Readmission replaces the original controls asynchronously. Wait for the
  // published sketch before reading or selecting anything in that new tree.
  await expect(page.getByRole("status", { name: "World status" })).toHaveText(
    "Spatial sketch opened with the reviewed requirements.",
  );
}

test("site sketch turns painted overlaps, named pins and relationships into reviewed public JSON", async ({
  page,
}, info) => {
  await page.goto("/world.html");
  await page.getByLabel("World type").selectOption("site");
  const grid = page.getByRole("grid", { name: "Site grid" });
  await expect(grid).toHaveAttribute("aria-rowcount", "25");
  await page.locator("#sketch").screenshot({ path: info.outputPath("site-composer-desktop.png") });
  await page.getByRole("button", { name: "Start empty" }).click();
  await cell(page, 2, 3).scrollIntoViewIfNeeded();
  const a = await cell(page, 2, 3).boundingBox(),
    b = await cell(page, 6, 3).boundingBox();
  if (!a || !b) throw Error("Missing site cells");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 1 });
  await page.mouse.up();
  for (let x = 2; x <= 6; x++) await expect(cell(page, x, 3)).toHaveAccessibleName(/Water 1/);
  await page.getByRole("button", { name: "Undo edit" }).click();
  for (let x = 2; x <= 6; x++) await expect(cell(page, x, 3)).toHaveAccessibleName(/Unpainted/);
  await cell(page, 4, 4).click();
  await page.getByRole("button", { name: "Road", exact: true }).click();
  await grid.focus();
  await grid.press("Space");
  await expect(cell(page, 4, 4)).toHaveAccessibleName(/Water 1.*Road 1/);
  await page.getByLabel("Goal or object").selectOption("trade");
  await page.getByLabel("New object name").fill("harbour");
  await page.getByRole("button", { name: "Add to sketch" }).click();
  await page.getByRole("button", { name: "Place pin" }).click();
  await grid.press("ArrowRight");
  await grid.press("ArrowDown");
  await grid.press("Enter");
  await expect(cell(page, 5, 5)).toHaveAccessibleName(/Pin harbour/);
  await page.getByRole("button", { name: "Footprint area" }).click();
  await grid.press("Space");
  await grid.press("ArrowLeft");
  await grid.press("ArrowUp");
  await grid.press("Space");
  await expect(page.locator(".site-area")).toBeVisible();
  await page.getByLabel("Goal or object").selectOption("rest");
  await page.getByLabel("New object name").fill("porch");
  await page.getByLabel("Quantity").fill("2");
  await page.getByRole("button", { name: "Add to sketch" }).click();
  await page.getByLabel("Goal or object").selectOption("light");
  await page.getByLabel("New object name").fill("beacon");
  await page.getByLabel("Quantity").fill("1");
  await page.getByRole("button", { name: "Add to sketch" }).click();
  await page.getByText("Relationships (0)", { exact: true }).click();
  await page.getByLabel("From object").selectOption("harbour");
  await page.getByLabel("To object").selectOption("porch-2");
  await page.getByLabel("Relationship", { exact: true }).selectOption("near");
  await page.getByLabel("Distance (cells)").fill("5");
  await page.getByRole("button", { name: "Add relationship" }).click();
  await page.getByLabel("To object").selectOption("beacon");
  await page.getByLabel("Relationship", { exact: true }).selectOption("servedBy");
  await expect(page.getByLabel("Distance (cells)")).toBeHidden();
  await page.getByRole("button", { name: "Add relationship" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled();
  const wire: unknown = JSON.parse(await input.inputValue());
  expect(wire).toMatchObject({
    op: "World.Generate",
    entities: expect.arrayContaining([
      { id: "harbour", type: "site:Trade", reuse: "new" },
      { id: "porch-2", type: "site:Rest", reuse: "new" },
    ]),
    constraints: expect.arrayContaining([
      {
        id: "link1",
        op: "site:servedBy",
        args: [{ ref: "harbour" }, { ref: "beacon" }],
      },
      {
        id: "link0",
        op: "site:near",
        args: [{ ref: "harbour" }, { ref: "porch-2" }, 5],
      },
    ]),
    shapes: {
      pin0: { kind: "point", position: [22, 0, 22] },
      area0: { kind: "volume", min: [16, -64, 16], max: [24, 256, 24] },
      water: { kind: "field", samples: [[4, 4, 1]] },
      road: { kind: "field", samples: [[4, 4, 1]] },
    },
  });
  expect(page.workers()).toHaveLength(0);
  await input.fill((await input.inputValue()) + " ");
  await reopenSketch(page);
  await expect(cell(page, 5, 5)).toHaveAccessibleName(/Pin harbour/);
  await expect(cell(page, 4, 4)).toHaveAccessibleName(/Water 1.*Road 1/);
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  await expect(input).toBeEnabled();
  // Changing the brush or a staging field leaves admitted bytes intact. A physical edit retires them.
  await page.getByRole("button", { name: "Eraser" }).click();
  await expect(input).toBeEnabled();
  await cell(page, 4, 4).click();
  await expect(input).toBeDisabled();
});

test("site sketch keeps the exact edited requirements after a refused launch and retries on a fresh root", async ({
  page,
}) => {
  await page.goto("/world.html?type=site");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const editor = page.getByLabel("World.Generate JSON");
  await expect(editor).toBeEnabled();
  const conflict = '{"id":"second-land","op":"site:land","args":[4,0.180000000000000001,0,0]}';
  const edited = (await editor.inputValue())
    .replace('"constraints":[', '"constraints":[' + conflict + ",")
    .replace('"world":', '"wor\\u006cd" : ')
    .replace('"schemaVersion":1', '"expectedRevision":0, "schemaVersion":1');
  await editor.fill(edited);
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toContainText("RejectedAssignment", { timeout: 30000 });
  await expect(editor).toBeVisible();
  await expect(editor).toBeEnabled();
  const retry = await editor.inputValue();
  type Envelope = { world: string; timeline: string; commandId: string };
  const from = JSON.parse(edited) as Envelope,
    to = JSON.parse(retry) as Envelope;
  let expected = edited;
  for (const field of ["world", "timeline", "commandId"] as const) {
    expect(to[field]).not.toBe(from[field]);
    expected = expected.replace(JSON.stringify(from[field]), JSON.stringify(to[field]));
  }
  expect(retry).toBe(expected);
  await editor.fill(retry.replace(conflict + ",", ""));
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  await expect(status).toHaveText("0 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-id", to.world);
  await expect(status).toHaveAttribute("data-timeline", to.timeline);
  await expect(status).toHaveAttribute("data-world-revision", "1");
});

test.describe("touch sketch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("site sketch paints on a phone and preserves an earlier draft after a rejected crop", async ({
    page,
  }, info) => {
    await page.goto("/world.html");
    await page.getByLabel("World type").selectOption("site");
    await page.getByRole("button", { name: "Start empty" }).tap();
    await page.getByRole("button", { name: "Forest", exact: true }).tap();
    await page.getByLabel("Brush value").fill("0.75");
    await cell(page, 23, 4).tap();
    await expect(cell(page, 23, 4)).toHaveAccessibleName(/Forest 0.75/);
    await page.getByText("Landscape & appearance", { exact: true }).tap();
    const width = page.getByLabel("Grid width (cells)");
    await width.fill("10");
    await width.blur();
    await expect(page.getByRole("status", { name: "Sketch status" })).toContainText("outside");
    await expect(width).toHaveValue("25");
    await expect(cell(page, 23, 4)).toHaveAccessibleName(/Forest 0.75/);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.locator("#sketch").screenshot({ path: info.outputPath("site-composer-mobile.png") });
    expect(page.workers()).toHaveLength(0);
  });
  test("site sketch keeps long targets, two-finger zoom and walking usable on a narrow touch viewport", async ({
    page,
  }) => {
    await page.goto("/world.html");
    await page.getByLabel("World type").selectOption("site");
    await page.getByRole("button", { name: "Start empty" }).tap();
    const id = "long-survey-object-name-" + "west-watershed-".repeat(5) + "table";
    await page.getByLabel("New object name").fill(id);
    await page.getByLabel("Goal or object").selectOption("table");
    await page.getByRole("button", { name: "Add to sketch" }).tap();
    await page.getByRole("button", { name: "Generate world", exact: true }).tap();
    const status = page.getByRole("status", { name: "World status" });
    await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
    await page.getByLabel("Camera target").selectOption(id);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 780 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(width);
    }
    const canvas = page.locator("#viewport");
    await canvas.scrollIntoViewIfNeeded();
    const before = await canvas.screenshot();
    const box = await canvas.boundingBox();
    if (!box) throw Error("Missing rendered touch viewport");
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    const points = (distance: number) => [
      { x: x - distance, y, id: 1 },
      { x: x + distance, y, id: 2 },
    ];
    const input = await page.context().newCDPSession(page);
    try {
      await input.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(25) });
      for (const distance of [32, 39, 46, 53, 60, 67, 74]) {
        await input.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: points(distance),
        });
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => {
                resolve();
              }),
            ),
        );
      }
      await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } finally {
      await input.detach();
    }
    // The camera changes the rendered pixels while the document keeps its original scale.
    await expect
      .poll(async () => Buffer.compare(before, await canvas.screenshot()) !== 0)
      .toBe(true);
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
    await page.getByRole("button", { name: "Walk on ground" }).tap();
    await expect(status).toHaveAttribute("data-view", "walking", { timeout: 15000 });
    const forward = page.getByRole("button", { name: "Walk forward" });
    const padButton = await forward.boundingBox();
    expect(padButton?.height).toBeGreaterThanOrEqual(44);
    await forward.tap();
    await page.getByRole("button", { name: "Inspect ahead" }).tap();
    await page.getByRole("button", { name: "Return to orbit" }).tap();
    await expect(status).toHaveAttribute("data-view", "perspective");
  });
});

test("site sketch generates a new arrangement, cycles its real camera and reopens its saved plan", async ({
  page,
}, info) => {
  await page.goto("/world.html");
  await page.getByLabel("World type").selectOption("site");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByLabel("Goal or object").selectOption("work");
  await page.getByLabel("New object name").fill("night-desk");
  await page.getByRole("button", { name: "Add to sketch" }).click();
  await page.getByRole("button", { name: "Place pin" }).click();
  await cell(page, 9, 11).click();
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText("2 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  expect(Number(await status.getAttribute("data-triangles"))).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Walk on ground" }).click();
  await expect(status).toHaveAttribute("data-view", "walking", { timeout: 15000 });
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await page.getByRole("button", { name: "Inspect ahead" }).click();
  await expect(page.getByLabel("Selected site part")).not.toBeEmpty();
  await page.getByRole("button", { name: "Return to orbit" }).click();
  await page.getByRole("button", { name: "View top" }).click();
  await expect(status).toHaveAttribute("data-view", "top");
  await page
    .getByLabel("Generated site")
    .screenshot({ path: info.outputPath("composed-worksite.png") });
  await page.getByLabel("Camera target").selectOption("night-desk");
  await expect(status).toHaveAttribute("data-focus-target", "night-desk");
  await expect(status).toHaveAttribute("data-view", "perspective");
  const viewport = page.getByLabel("Generated site");
  const box = await viewport.boundingBox();
  if (!box) throw Error("Missing rendered site");
  let hit = "";
  for (const relativeY of [0.35, 0.4, 0.46, 0.52, 0.58, 0.66]) {
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * relativeY);
    hit = await page.getByLabel("Selected site part").innerText();
    if (hit.includes("night-desk")) break;
  }
  expect(hit).toContain("night-desk");
  await viewport.screenshot({ path: info.outputPath("focused-worktable.png") });
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toContainText("saved", {
    ignoreCase: true,
  });
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
  await page.goto("/world.html?continue=1");
  await expect(status).toHaveText("2 objects ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-source", "restored");
  await page.getByText("World details", { exact: true }).click();
  const reasons = page.getByRole("list", { name: "Generation decisions" });
  await expect(reasons.getByRole("listitem")).toHaveCount(2);
  await expect(reasons).toContainText("night-desk · Work → table");
  await expect(reasons).toContainText("Served by");
  await expect(reasons).toContainText("Derived by require.work.rest (night-desk)");
});

test("site sketch preserves a named use across JSON and equips only the active table", async ({
  page,
}, info) => {
  await page.goto("/world.html?type=site");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByLabel("Goal or object").selectOption("table");
  await page.getByLabel("New object name").fill("study");
  await page.getByLabel("Quantity").fill("2");
  await page.getByRole("button", { name: "Add to sketch" }).click();
  const selection = page.getByLabel("Selected object", { exact: true });
  await selection.selectOption("study-2");
  await page.getByText("Object settings", { exact: true }).click();
  await page.getByText("Functional uses", { exact: true }).click();
  const work = page.getByRole("checkbox", { name: "Request Work", exact: true });
  await work.check();
  await page.getByRole("button", { name: "Apply object settings" }).click();
  await selection.selectOption("study-1");
  await expect(work).not.toBeChecked();
  await selection.selectOption("study-2");
  await expect(work).toBeChecked();
  await page.locator("#sketch").screenshot({ path: info.outputPath("site-use.png") });
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const editor = page.getByLabel("World.Generate JSON");
  await expect(editor).toBeEnabled();
  const command = await editor.inputValue();
  expect(JSON.parse(command)).toMatchObject({
    constraints: expect.arrayContaining([
      { id: "use.1.work", op: "site:use.work", args: [{ ref: "study-2" }] },
    ]),
  });
  await editor.fill(command + " ");
  await reopenSketch(page);
  await selection.selectOption("study-2");
  await page.getByText("Object settings", { exact: true }).click();
  await page.getByText("Functional uses", { exact: true }).click();
  const objectName = page.getByLabel("Object name", { exact: true });
  await expect(objectName).toHaveValue("study-2");
  await expect(work).toBeChecked();
  await selection.selectOption("study-1");
  await expect(objectName).toHaveValue("study-1");
  await expect(work).not.toBeChecked();
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  await expect(page.getByRole("status", { name: "World status" })).toHaveText("3 objects ready", {
    timeout: 45000,
  });
});

test("site sketch draws nested scopes, edits a course, explains conflicts and reopens one combined draft", async ({
  page,
}, info) => {
  await page.goto("/world.html?type=site");
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  await action("Start empty").click();
  const draw = async (name: string, points: readonly (readonly [number, number])[]) => {
    await action("Draw region").click();
    await page.getByLabel("Shape name").fill(name);
    for (const [x, z] of points) await cell(page, x, z).click({ position: { x: 2, y: 2 } });
    await action("Save shape").click();
  };
  await draw("ward", [
    [2, 2],
    [16, 2],
    [16, 7],
    [10, 7],
    [10, 16],
    [2, 16],
  ]);
  await draw("garden", [
    [4, 4],
    [12, 4],
    [12, 12],
    [4, 12],
  ]);
  await page.getByLabel("Goal or object").selectOption("light");
  await page.getByLabel("Add within").selectOption("garden");
  await page.getByLabel("New object name").fill("beacon");
  await action("Add to sketch").click();
  const selected = page.getByLabel("Selected shape", { exact: true });
  await selected.selectOption("zone.ward");
  await action("Require inside").click();
  await action("Edit shape").click();
  await page.getByLabel("Shape name").fill("block");
  await action("Save shape").click();
  await expect(action("Release from region")).toBeVisible();
  await action("Delete shape").click();
  await expect(page.getByRole("status", { name: "Sketch status" })).toContainText("Release beacon");
  await action("Place pin").click();
  await cell(page, 11, 10).click();
  const warnings = page.getByRole("status", { name: "Map conflicts" });
  await expect(warnings).toContainText("beacon is pinned outside");
  await expect(cell(page, 11, 10)).toHaveAccessibleName(/Conflict: beacon/);
  await cell(page, 7, 9).click();
  await expect(warnings).toBeHidden();
  await action("Draw course").click();
  await page.getByLabel("Shape name").fill("canal");
  await page.getByLabel("Course layer").selectOption("water");
  for (const [x, z] of [
    [18, 1],
    [18, 10],
    [21, 10],
    [21, 23],
  ] as const)
    await cell(page, x, z).click();
  await action("Save shape").click();
  await action("Edit shape").click();
  await page.getByLabel("Vertex to edit").selectOption("1");
  await cell(page, 17, 10).click();
  await action("Save shape").click();
  await action("Water").click();
  await page.getByLabel("Brush value").fill("0");
  await cell(page, 19, 10).click();
  await expect(warnings).toContainText("Conflicting water");
  await page.locator("#sketch").screenshot({ path: info.outputPath("vector-conflict.png") });
  await action("Undo edit").click();
  await expect(warnings).toBeHidden();
  await action("Select on map").click();
  await cell(page, 7, 9).click();
  await expect(selected).toHaveValue("zone.garden");
  await cell(page, 7, 9).click();
  await expect(selected).toHaveValue("zone.block");
  await page.getByRole("grid", { name: "Site grid" }).press("Escape");
  await action("Clearing").click();
  await page.getByLabel("Brush value").fill("1");
  await action("Fill with brush").click();
  await expect(cell(page, 7, 9)).toHaveAccessibleName(/Clearing 1/);
  await expect(cell(page, 11, 10)).not.toHaveAccessibleName(/Clearing/);
  await page.getByText("Director JSON", { exact: true }).click();
  await action("Build JSON draft").click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled();
  const command = await input.inputValue();
  expect(JSON.parse(command)).toMatchObject({
    shapes: {
      "zone.block": {
        kind: "region",
        vertices: [
          [8, 8],
          [64, 8],
          [64, 28],
          [40, 28],
          [40, 64],
          [8, 64],
        ],
      },
      "course.canal": {
        kind: "path",
        vertices: [
          [74, 6],
          [70, 42],
          [86, 42],
          [86, 94],
        ],
      },
    },
    constraints: expect.arrayContaining([
      { id: "inside.0.0", op: "site:inside", args: [{ ref: "beacon" }, { shape: "zone.garden" }] },
      { id: "inside.0.1", op: "site:inside", args: [{ ref: "beacon" }, { shape: "zone.block" }] },
    ]),
  });
  await input.fill(command + " ");
  await reopenSketch(page);
  await expect(cell(page, 7, 9)).toHaveAccessibleName(/Pin beacon.*zone.block.*zone.garden/);
  await expect(cell(page, 19, 10)).toHaveAccessibleName(/course.canal/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.locator("#sketch").screenshot({ path: info.outputPath("vector-phone.png") });
  expect(page.workers()).toHaveLength(0);
});

test("site sketch keyboard drawing rejects a self-intersection and never publishes a cancelled shape", async ({
  page,
}) => {
  await page.goto("/world.html?type=site");
  const grid = page.getByRole("grid", { name: "Site grid" });
  await page.getByRole("button", { name: "Draw region" }).click();
  await page.getByLabel("Shape name").fill("crossed");
  for (const key of [
    "Space",
    "ArrowRight",
    "ArrowDown",
    "Space",
    "ArrowUp",
    "Space",
    "ArrowLeft",
    "ArrowDown",
    "Space",
  ])
    await grid.press(key);
  await page.getByRole("button", { name: "Save shape" }).click();
  await expect(page.locator(".site-vector-stage")).toContainText("Self-intersecting");
  await grid.press("Escape");
  await expect(page.getByLabel("Selected shape")).toBeHidden();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const editor = page.getByLabel("World.Generate JSON");
  await expect(editor).toBeEnabled();
  expect(await editor.inputValue()).not.toContain("zone.crossed");
});

test("site sketch and structured requirements stay live together after adding local and global abstract predicates", async ({
  page,
}, info) => {
  await page.goto("/world.html?type=site");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Start empty").click();
  await button("Draw region").click();
  await page.getByLabel("Shape name").fill("harbor");
  for (const [x, z] of [
    [2, 2],
    [12, 2],
    [12, 12],
    [2, 12],
  ] as const)
    await cell(page, x, z).click({ position: { x: 2, y: 2 } });
  await button("Save shape").click();
  await page.getByLabel("Goal or object").selectOption("shelter");
  await page.getByLabel("New object name").fill("guest");
  await button("Add to sketch").click();
  const dialog = page.getByRole("dialog", { name: "Structured requirements" });
  const add = async (operation: string, id: string) => {
    await button("Edit structured requirements").click();
    await dialog.locator("#requirement-row").selectOption("");
    await dialog.getByLabel("Requirement ID").fill(id);
    const lookup = dialog.getByText("Find catalog operations", { exact: true });
    const search = dialog.getByLabel("Search operations");
    if (!(await search.isVisible())) await lookup.click();
    await search.fill(operation);
    await button("Search catalog").click();
    await dialog.getByLabel("Catalog operation").selectOption(operation);
  };
  await add("site:inside", "selected-spot");
  await dialog.getByLabel("Argument 1 · entity").selectOption('{"ref":"guest"}');
  await dialog.getByLabel("Argument 2 · geometry").selectOption('{"shape":"zone.harbor"}');
  await button("Apply requirement").click();
  const grid = page.getByRole("grid", { name: "Site grid" });
  await expect(grid).toBeVisible();
  await expect(page.getByText("Linked requirements (1)", { exact: true })).toBeVisible();
  await add("site:provide.work", "activity");
  await button("Apply requirement").click();
  await page.getByText("Linked requirements (2)", { exact: true }).click();
  await expect(grid).toBeVisible();
  await expect(page.locator(".linked-requirements")).toContainText("selected-spot · site:inside");
  await expect(page.locator(".linked-requirements")).toContainText("activity · site:provide.work");
  await expect(button("Linked in structured editor")).toBeDisabled();
  await expect(page.locator(".site-vector-manage")).toContainText("Required by guest");
  await button("Delete shape").click();
  await expect(page.getByLabel("Sketch status")).toContainText("linked requirement");
  await button("Place pin").click();
  await cell(page, 17, 17).click();
  await expect(page.getByLabel("Map conflicts")).toContainText("guest is pinned outside");
  await button("Undo edit").click();
  await expect(page.getByLabel("Map conflicts")).toBeHidden();
  await button("Forest").click();
  await cell(page, 15, 18).click();
  await page
    .locator("#basic-requirements")
    .screenshot({ path: info.outputPath("combined-editor.png") });
  await page.getByText("Director JSON", { exact: true }).click();
  await button("Build JSON draft").click();
  const editor = page.getByLabel("World.Generate JSON");
  await expect(editor).toBeEnabled();
  const command: unknown = JSON.parse(await editor.inputValue());
  expect(command).toMatchObject({
    shapes: {
      forest: { kind: "field", samples: [[15, 18, 1]] },
      "zone.harbor": { kind: "region" },
    },
    constraints: expect.arrayContaining([
      {
        id: "selected-spot",
        op: "site:inside",
        strength: "hard",
        args: [{ ref: "guest" }, { shape: "zone.harbor" }],
      },
      { id: "activity", op: "site:provide.work", args: [], strength: "hard" },
    ]),
  });
  await page.getByLabel("World type").selectOption("terrain");
  await page.getByLabel("World type").selectOption("site");
  await expect(page.locator(".linked-requirements")).toHaveCount(0);
  expect(page.workers()).toHaveLength(0);
});

test("site sketch links regional terrain, edits its crossing, and round-trips without assigning the course", async ({
  page,
}, info) => {
  await page.goto("/world.html?type=site");
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  await action("Start empty").click();
  await action("Draw region").click();
  await page.getByLabel("Shape name").fill("pass");
  for (const [x, z] of [
    [3, 4],
    [21, 4],
    [18, 19],
    [3, 19],
  ] as const)
    await cell(page, x, z).click({ position: { x: 2, y: 2 } });
  await action("Save shape").click();
  await page.getByLabel("Goal or object").selectOption("light");
  await page.getByLabel("Add within").selectOption("pass");
  await page.getByLabel("New object name").fill("beacon");
  await action("Add to sketch").click();
  const terrain = page.getByText("Terrain features & groups", { exact: true });
  await terrain.click();
  await page.getByLabel("Feature name").fill("opal");
  await page.getByLabel("Terrain kind").selectOption("river");
  await action("Add terrain feature").click();
  await expect(action("Require a bridge")).toBeDisabled();
  await action("Flow through region").click();
  await action("Require a bridge").click();
  await action("Release terrain region").click();
  await expect(page.getByText(/Release the bridge requirement/)).toBeVisible();
  await action("Release bridge").click();
  await expect(action("Require a bridge")).toBeEnabled();
  await action("Undo edit").click();
  await expect(action("Release bridge")).toBeEnabled();
  await page.getByLabel("Feature name").fill("canopy");
  await page.getByLabel("Terrain kind").selectOption("forest");
  await page.getByLabel("Patch area (cells)").fill("18");
  await page.getByLabel("Near another feature").selectOption("opal");
  await action("Add terrain feature").click();
  await expect(page.getByLabel("Terrain to locate")).toHaveValue("canopy");
  await action("Contain in region").click();
  await action("Edit shape").click();
  await page.getByLabel("Shape name").fill("gorge");
  await action("Save shape").click();
  await expect(page.getByLabel("Terrain region")).toHaveValue("gorge");
  await expect(page.getByText("Whole feature inside gorge.", { exact: true })).toBeVisible();
  await page.getByLabel("Terrain to locate").selectOption("opal");
  await expect(
    page.getByText("Bridge with both dry supports in gorge.", { exact: true }),
  ).toBeVisible();
  await page.locator("#sketch").screenshot({ path: info.outputPath("regional-terrain.png") });
  await page.getByText("Director JSON", { exact: true }).click();
  await action("Build JSON draft").click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled();
  const command = await input.inputValue();
  expect(JSON.parse(command)).toMatchObject({
    constraints: expect.arrayContaining([
      expect.objectContaining({ op: "district:cross", args: ["opal", { shape: "zone.gorge" }] }),
      expect.objectContaining({
        op: "district:contains",
        args: ["canopy", { shape: "zone.gorge" }],
      }),
      expect.objectContaining({
        op: "site:inside",
        args: [{ ref: "beacon" }, { shape: "zone.gorge" }],
      }),
    ]),
  });
  expect(command).not.toContain("site:at");
  expect(command).not.toContain("site:course");
  await input.fill(command + " ");
  await reopenSketch(page);
  await terrain.click();
  await expect(action("Release bridge")).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.locator("#sketch").screenshot({ path: info.outputPath("regional-phone.png") });
  // Change only a row identity. Recompiling it as a private field ID would lose
  // the Director's named requirement, so this edit must reopen a linked view.
  if (!(await action("Build JSON draft").isVisible()))
    await page.getByText("Director JSON", { exact: true }).click();
  await action("Build JSON draft").click();
  await expect(input).toBeEnabled();
  const raw = await input.inputValue();
  expect(raw).toContain("feature.0.zone.0");
  await input.fill(raw.replace("feature.0.zone.0", "chosen-span"));
  await action("Edit spatial sketch").click();
  await expect(page.getByRole("status", { name: "World status" })).toHaveText(
    "Spatial sketch and linked requirements are both active.",
  );
  await terrain.click();
  await expect(action("Bridge linked in catalog")).toBeDisabled();
  await expect(action("Region linked in catalog")).toBeDisabled();
  await expect(page.locator(".linked-requirements")).toContainText("chosen-span");
  expect(page.workers()).toHaveLength(0);
});

test("site links share a named crossing without pinning either bank", async ({ page }, info) => {
  await page.goto("/world.html?type=site");
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  await action("Start empty").click();
  await action("Draw region").click();
  await page.getByLabel("Shape name").fill("basin");
  for (const [x, z] of [
    [3, 5],
    [19, 3],
    [22, 21],
    [4, 20],
  ] as const)
    await cell(page, x, z).click({ position: { x: 1, y: 1 } });
  await action("Save shape").click();
  for (const name of ["blue", "mint", "rose"]) {
    await page.getByLabel("Goal or object").selectOption("light");
    await page.getByLabel("New object name").fill(name);
    await action("Add to sketch").click();
  }
  await page.getByText("Relationships (0)", { exact: true }).click();
  await page.getByLabel("Relationship", { exact: true }).selectOption("connect");
  const deck = page.getByLabel("Crossing on this route");
  await expect(deck).toBeDisabled();
  await page.getByText("Terrain features & groups", { exact: true }).click();
  await page.getByLabel("Feature name").fill("runoff");
  await page.getByLabel("Terrain kind").selectOption("river");
  await action("Add terrain feature").click();
  await action("Flow through region").click();
  await action("Require a bridge").click();
  await expect(deck).toBeEnabled();
  await deck.selectOption("runoff");
  for (const [a, b] of [
    ["blue", "mint"],
    ["mint", "rose"],
    ["rose", "blue"],
  ] as const) {
    await page.getByLabel("From object").selectOption(a);
    await page.getByLabel("To object").selectOption(b);
    await action("Add relationship").click();
  }
  await expect(page.getByText(/cannot alternate banks/)).toBeVisible();
  await expect(action("Remove crossing routes first")).toBeDisabled();
  await action("Undo edit").click();
  await expect(page.getByText(/cannot alternate banks/)).toHaveCount(0);
  await expect(page.locator(".site-links").filter({ hasText: "blue" })).toContainText(
    "across runoff",
  );
  await page.locator("#sketch").screenshot({ path: info.outputPath("route-bank.png") });
  await page.getByText("Director JSON", { exact: true }).click();
  await action("Build JSON draft").click();
  const json = page.getByLabel("World.Generate JSON");
  await expect(json).toBeEnabled();
  const source = await json.inputValue();
  expect(source.match(/"traverse:via"/g)).toHaveLength(2);
  expect(source).not.toContain("site:at");
  await json.fill(source + " ");
  await reopenSketch(page);
  await page.getByText("Relationships (2)", { exact: true }).click();
  await expect(page.locator(".site-links").filter({ hasText: "blue" })).toContainText(
    "across runoff",
  );
  expect(page.workers()).toHaveLength(0);
});

test("site sketch offers an explicit edge step without promising a working street", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/world.html?type=site");
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  await action("Start empty").click();
  await action("Draw course").click();
  await page.getByLabel("Shape name").fill("bend");
  await page.getByLabel("Course layer").selectOption("road");
  for (const [x, z] of [
    [9, 3],
    [11, 3],
    [11, 1],
  ] as const)
    await cell(page, x, z).click();
  await action("Save shape").click();
  await page.getByText("Street districts beyond the map", { exact: true }).click();
  const edges = page.getByRole("group", { name: "Roads at the edge" });
  const extend = action("Extend bend north to 11, 0");
  await action("North").click();
  await page.getByLabel("District name").fill("highlands");
  await action("Add district").click();
  await expect(edges).toContainText("No road requested");
  await expect(extend).toBeVisible();
  await action("Exclusion").click();
  await cell(page, 11, 0).click();
  await expect(edges).toContainText("excludes routes");
  await expect(extend).toHaveCount(0);
  await action("Undo edit").click();
  await expect(extend).toBeVisible();
  await edges.screenshot({ path: info.outputPath("one-edge-step.png") });
  await page
    .locator(".street-edit > div")
    .first()
    .screenshot({ path: info.outputPath("edge-map.png") });
  await extend.click();
  await expect(edges).toContainText("requested at the edge: 1");
  await expect(cell(page, 11, 0)).toHaveAccessibleName(/course.bend/);
  await action("Undo edit").click();
  await expect(cell(page, 11, 0)).not.toHaveAccessibleName(/course.bend/);
  await extend.click();
  await page.getByText("Director JSON", { exact: true }).click();
  await action("Build JSON draft").click();
  const wire = page.getByLabel("World.Generate JSON");
  await expect(wire).toBeEnabled();
  const command: unknown = JSON.parse(await wire.inputValue());
  expect(command).toMatchObject({
    shapes: {
      "course.bend": {
        kind: "path",
        vertices: [
          [38, 14],
          [46, 14],
          [46, 2],
        ],
      },
    },
    constraints: expect.arrayContaining([
      expect.objectContaining({ op: "regional:frontage" }),
      expect.objectContaining({ op: "site:course" }),
    ]),
  });
  // A locally built draft still owns its live form. Touch the wire to
  // force readmission before testing recovery of the extended course.
  await wire.fill((await wire.inputValue()) + " ");
  await reopenSketch(page);
  await page.locator(".site-streets summary").first().click();
  await expect(edges).toContainText("requested at the edge: 1");
  await expect(page.getByRole("button", { name: "Edit highlands" })).toBeVisible();
  await expect(extend).toHaveCount(0);
  await expect(cell(page, 11, 0)).toHaveAccessibleName(/course.bend/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
