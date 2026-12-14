import { test, expect, type Page } from "@playwright/test";

async function write(page: Page, label: string, value: number) {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(String(value));
  await field.blur();
}

async function activate(page: Page) {
  await page.getByRole("button", { name: "Free flight" }).click({ timeout: 60000 });
  await expect(page.locator("#viewport")).toBeFocused();
  await page.keyboard.press("g");
  const status = page.locator("#status");
  await expect(status).toHaveAttribute("data-frontier-active", "true", { timeout: 60000 });
  await expect(status).toHaveAttribute("data-frontier-signature", /^[a-f0-9]{64}$/);
  await expect(status).toHaveAttribute("data-frontier-premises", "1");
  await expect(status).toHaveAttribute("data-frontier-residents", "1");
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  return status.evaluate((n) => Object.fromEntries(Object.entries(n.dataset)));
}

/** @param page - The same near doorway, seen after a real moving-origin handoff.
 * @returns The optical ownership exposed by an actual pick, not the lease count.
 * A small cross on the visible building tolerates different render rates. */
async function inspect(page: Page) {
  const box = await page.locator("#viewport").boundingBox();
  if (!box) throw Error("Missing signed flight viewport");
  const inspector = page.getByLabel("Object inspector");
  for (const [x, y] of [
    [0, 0],
    [0.1, 0],
    [-0.1, 0],
    [0, -0.1],
    [0, 0.1],
    [0.18, 0],
    [-0.18, 0],
  ] as const) {
    await page.mouse.click(box.x + box.width / 2 + box.height * x, box.y + box.height * (0.5 + y));
    if ((await inspector.innerText()).includes("frontage:orchard:")) break;
  }
  await expect(inspector).toContainText("frontage:orchard:");
  const field = (key: string) =>
    inspector
      .locator("dl > div")
      .filter({ has: page.getByText(key, { exact: true }) })
      .locator("dd");
  await expect(field("District")).toHaveText("orchard");
  await expect(field("Cell")).toHaveText(/^-[0-9]+, [0-9]+$/);
  await expect(field("Type")).toContainText("built:");
  await expect(field("Street")).not.toBeEmpty();
  return Promise.all(
    ["Owner", "District", "Street", "Type", "Placement", "Cell", "Rotation"].map((key) =>
      field(key).innerText(),
    ),
  );
}

test("a signed neighbourhood marked in Composer and a local road cold-reopen on the same native foundations", async ({
  page,
  context,
}, info) => {
  test.setTimeout(180000);
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("/world.html?type=site");
  await page.getByLabel("World seed").fill("127");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Landscape & appearance", { exact: true }).click();
  await write(page, "Grid width (cells)", 15);
  await write(page, "Cell size (m)", 4.3);
  await write(page, "Relief (m)", 1.2);
  await write(page, "Vegetation density (0–1)", 0.4);
  await write(page, "Generated rivers", 0);
  await write(page, "Generated lakes", 0);
  await page.getByRole("button", { name: "Road", exact: true }).click();
  for (const x of [0, 1, 2])
    await page.getByRole("gridcell", { name: new RegExp("^Cell " + String(x) + ", 7 ·") }).click();
  await page.getByText("Street districts beyond the map", { exact: true }).click();
  const panel = page.locator(".site-streets");
  const action = (name: string) => panel.getByRole("button", { name, exact: true });
  await action("West").click();
  await panel.getByLabel("District name").fill("orchard");
  await panel.getByLabel("Premises type").selectOption("built:Housing");
  await write(page, "Maximum premises", 1);
  await write(page, "Start X", -13);
  await write(page, "End X (exclusive)", 1);
  await action("Add district").click();
  await expect(panel.getByRole("status")).toContainText("must not overlap");
  await write(page, "End X (exclusive)", 0);
  await action("Add district").click();
  await action("Edit orchard").click();
  await expect(panel.getByLabel("Start X")).toHaveValue("-13");
  await write(page, "Start X", -14);
  await panel.getByText("Storeys & finish", { exact: true }).click();
  await panel.getByLabel("Limit storeys").check();
  await write(page, "Maximum storeys", 1);
  await panel.screenshot({ path: info.outputPath("signed-form.png") });
  await action("Save district").click();
  await action("Remove orchard").click();
  await expect(action("Edit orchard")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo edit" }).click();
  await expect(action("Edit orchard")).toBeVisible();
  await panel.screenshot({ path: info.outputPath("signed-saved.png") });
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled({ timeout: 30000 });
  const wire = await input.inputValue();
  for (const op of [
    "site:paint",
    "regional:survey",
    "regional:frontage",
    "regional:levels",
    "built:Housing",
  ])
    expect(wire).toContain(op);
  const reviewed: unknown = JSON.parse(wire);
  expect(reviewed).toMatchObject({
    shapes: { frontage0: { kind: "volume", min: [-14 * 4.3, -64, 0], max: [0, 256, 15 * 4.3] } },
  });
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  await expect(page.locator("#status")).toHaveText(
    "Survey ready · 1 plot planned beyond the map. Open Free flight and press G to explore.",
    { timeout: 60000 },
  );
  const initial = await activate(page);
  // Fly towards the authored west edge by public gestures. This forces actual
  // worker replacement and native admissions, not just the opening overview.
  const viewport = await page.locator("#viewport").boundingBox();
  if (!viewport) throw Error("No flight viewport");
  const x = viewport.x + viewport.width / 2,
    y = viewport.y + viewport.height / 2;
  const turn = async (dx: number, dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 3 });
    await page.mouse.up();
  };
  await turn(-54, -70);
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  try {
    await expect
      .poll(
        async () =>
          Number(
            (await page.locator("[data-position]").getAttribute("data-position"))?.split(",")[0],
          ),
        { timeout: 45000, intervals: [80] },
      )
      .toBeLessThan(-11);
  } finally {
    await page.keyboard.up("w");
    await page.keyboard.up("Shift");
  }
  await expect(page.getByRole("button", { name: "Extend terrain" })).toHaveAttribute(
    "data-expansion",
    "streaming",
    { timeout: 60000 },
  );
  const status = page.locator("#status");
  await expect(status).toHaveAttribute("data-frontier-signature", /^[a-f0-9]{64}$/);
  await expect(status).toHaveAttribute("data-frontier-premises", "1");
  const before = await status.evaluate((n) => Object.fromEntries(Object.entries(n.dataset)));
  expect(Number(before.frontierX)).toBeLessThan(Number(initial.frontierX));
  expect(Number(before.frontierLoads)).toBeGreaterThan(25);
  expect(before.frontierSource).toBe(initial.frontierSource);
  expect(before.frontierSignature).not.toBe(initial.frontierSignature);
  await turn(-52, 27);
  await page.screenshot({ path: info.outputPath("signed-lease.png") });
  const identified = await inspect(page);
  expect(before.frontierDistricts).toBe(JSON.stringify([{ id: identified[0], measured: true }]));
  await page.screenshot({ path: info.outputPath("signed-inspection.png") });
  await page.getByRole("button", { name: "Exit flight" }).click();
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
  const cold = await context.newPage();
  cold.on("pageerror", (e) => errors.push(e));
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const after = await activate(cold);
  for (const key of [
    "worldId",
    "worldRevision",
    "frontierSource",
    "frontierSignature",
    "frontierRecipe",
    "frontierBodies",
    "frontierDistricts",
    "frontierX",
    "frontierZ",
  ])
    expect(after[key], key).toBe(before[key]);
  expect(await inspect(cold)).toEqual(identified);
  await cold.screenshot({ path: info.outputPath("signed-cold.png") });
  expect(errors).toEqual([]);
});
