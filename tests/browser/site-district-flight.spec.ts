import { test, expect, type Page } from "@playwright/test";
import type { WorldGenesis } from "@scenurgy/world";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists/input";
/** @param open - The only changed requirement is the dry east outlet.
 * @returns Distinct claims seven signed blocks apart on the same road. */
function proposal(open: boolean): SiteSketch {
  const n = 17;
  return {
    size: n,
    cellSize: 4.1,
    vegetation: 0.2,
    relief: 1.05,
    rivers: 0,
    lakes: 0,
    style: { period: 0.25, richness: 0.66, hue: 60 },
    items: [{ id: "anchor", form: "lamp", pin: [7, 14] }],
    samples: Array.from({ length: n }, (_, z) => ({
      at: [n - 1, z] as const,
      layer: "road" as const,
      value: open && z === 8 ? 1 : 0,
    })),
    courses: [
      {
        id: "crossway",
        layer: "road",
        vertices: [
          [0, 8],
          [n - 2, 8],
        ],
      },
    ],
    links: [],
    frontages: [
      { id: "willow", type: "site:House", min: [-24, -4], end: [-16, 20], count: [1, 1] },
      {
        id: "landing",
        type: "built:Housing",
        min: [32, -4],
        end: [40, 20],
        count: [1, 1],
        floors: [1, 1],
      },
    ],
  };
}

async function flight(page: Page) {
  await page.getByRole("button", { name: "Free flight" }).click({ timeout: 60000 });
  await expect(page.locator("#viewport")).toBeFocused();
  await page.keyboard.press("g");
  await expect(page.locator("#status")).toHaveAttribute(
    "data-frontier-signature",
    /^[a-f0-9]{64}$/,
    { timeout: 60000 },
  );
}

async function fly(page: Page, direction: "west" | "east") {
  const box = await page.locator("#viewport").boundingBox();
  if (!box) throw Error("Missing flight viewport");
  const turn = async (dx: number, dy: number) => {
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 3 });
    await page.mouse.up();
  };
  const west = direction === "west";
  // Face north before the long strafe. A held look-down forward key
  // would keep losing altitude while waiting behind a loading boundary.
  if (west) await turn(-98, -78);
  else await turn(318, 0);
  const key = west ? "w" : "d";
  const sign = west ? -1 : 1;
  await page.keyboard.down("Shift");
  await page.keyboard.down(key);
  try {
    await expect
      .poll(
        async () =>
          sign *
          Number(
            (await page.locator("[data-position]").getAttribute("data-position"))?.split(",")[0],
          ),
        { timeout: 75000, intervals: [80] },
      )
      .toBeGreaterThan(39);
  } finally {
    await page.keyboard.up(key);
    await page.keyboard.up("Shift");
  }
  const status = page.locator("#status");
  await expect(page.getByRole("button", { name: "Extend terrain" })).toHaveAttribute(
    "data-expansion",
    "streaming",
    { timeout: 60000 },
  );
  await expect(status).toHaveAttribute("data-frontier-signature", /^[a-f0-9]{64}$/);
  await turn(west ? -83 : 320, west ? -5 : -6);
  const position = (await page.locator("[data-position]").getAttribute("data-position"))?.split(
    ",",
  );
  expect(Number(position?.[1])).toBeGreaterThan(2);
  return status.evaluate((e) => Object.fromEntries(Object.entries(e.dataset)));
}

/** @param page - Live rendered window. @param owner - Independently expected address.
 * Check actual optical identity on the visible structure, not a staged packet. */
async function clickPlot(page: Page, owner: string) {
  const box = await page.locator("#viewport").boundingBox();
  if (!box) throw Error("Missing flight surface");
  const inspector = page.getByLabel("Object inspector");
  for (const [x, y] of [
    [0, 0.45],
    [0, 0.52],
    [0.12, 0.45],
    [-0.12, 0.45],
    [0, 0.36],
    [0.18, 0.51],
    [-0.18, 0.51],
    [0, 0.6],
  ] as const) {
    await page.mouse.click(box.x + box.width / 2 + x * box.height, box.y + y * box.height);
    if ((await inspector.innerText()).includes(owner)) break;
  }
  await expect(inspector.getByText(owner, { exact: true })).toBeVisible();
}

test("an omitted arm blocks both districts; a corrected World admits only the resident side across a real reversal", async ({
  page,
  context,
}, info) => {
  test.setTimeout(290000);
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("/world.html?type=site");
  await page.getByLabel("World seed").fill("652781");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const input = page.getByLabel("World.Generate JSON");
  const status = page.locator("#status");
  const submit = async (open: boolean) => {
    await expect(input).toBeEnabled({ timeout: 30000 });
    const source = JSON.parse(await input.inputValue()) as WorldGenesis & { commandId: string };
    await input.fill(
      JSON.stringify({ ...siteDraft(source, proposal(open)), commandId: source.commandId }),
    );
    await page.getByRole("button", { name: "Generate from JSON" }).click();
  };
  await submit(false);
  await expect(status).toContainText("World generation stopped", { timeout: 45000 });
  await expect(status).toContainText("Signed district: NoFrontage");
  await expect(status).not.toHaveAttribute("data-world-revision", /./);
  await expect(status).not.toHaveAttribute("data-frontier-active", "true");
  await expect(page.getByRole("button", { name: "Free flight" })).toBeHidden();
  await expect.poll(() => page.workers().length).toBe(0);
  await submit(true);
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 60000 });
  await expect(status).toContainText("1 object ready · 2 plots planned beyond the map");
  await flight(page);
  await expect(status).toHaveAttribute("data-frontier-residents", "2");
  await expect(status).toHaveAttribute("data-frontier-districts", "[]");
  await expect(status).toHaveAttribute("data-frontier-peak-running", "3");
  expect(page.workers()).toHaveLength(1);
  const first = await status.evaluate((e) => Object.fromEntries(Object.entries(e.dataset)));
  expect(Number(first.frontierTrips)).toBeLessThan(Number(first.frontierLoads));
  const observation = await status.evaluateHandle((e) => {
    const history: Record<string, string | undefined>[] = [];
    const observer = new MutationObserver(() =>
      history.push(Object.fromEntries(Object.entries(e.dataset))),
    );
    observer.observe(e, { attributes: true, attributeFilter: ["data-frontier-windows"] });
    return { history, observer };
  });

  const west = await fly(page, "west");
  expect(west.frontierDistricts).toBe(
    JSON.stringify([{ id: "frontage:willow:-20:8:0", measured: true }]),
  );
  await clickPlot(page, "frontage:willow:-20:8:0");
  await page.screenshot({ path: info.outputPath("west.png") });
  const east = await fly(page, "east");
  expect(east.frontierDistricts).toBe(
    JSON.stringify([{ id: "frontage:landing:35:8:0", measured: true }]),
  );
  await expect(page.getByLabel("Object inspector")).not.toContainText("frontage:willow");
  await clickPlot(page, "frontage:landing:35:8:0");
  await page.screenshot({ path: info.outputPath("east.png") });
  const windows = await observation.evaluate((w) => {
    w.observer.disconnect();
    return w.history;
  });
  await observation.dispose();
  // Inspect every exposure, not just initial and final counts. No 5×5 window
  // may borrow a house from a block seven columns away.
  expect(windows.length).toBeGreaterThanOrEqual(2);
  const plots = [
    { x: -3, id: "frontage:willow:-20:8:0" },
    { x: 4, id: "frontage:landing:35:8:0" },
  ];
  for (const snapshot of windows) {
    const expected = plots.filter(
      (p) =>
        Math.abs(p.x - Number(snapshot.frontierX)) <= 2 &&
        Math.abs(Number(snapshot.frontierZ)) <= 2,
    );
    const actual = JSON.parse(snapshot.frontierDistricts ?? "null") as { id: string }[];
    expect(actual.map((p) => p.id)).toEqual(expected.map((p) => p.id));
    expect(snapshot.frontierPremises).toBe(String(expected.length));
    expect(snapshot.frontierBlocks).toBe("25");
    expect(snapshot.frontierResidents).toBe("2");
    expect(snapshot.collisionReady).toBe("true");
    expect(snapshot.frontierSource).toBe(first.frontierSource);
    expect(snapshot.frontierRecipe).toBe(first.frontierRecipe);
    expect(snapshot.worldId).toBe(first.worldId);
  }

  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(status).not.toHaveAttribute("data-frontier-districts", /./);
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
  await flight(cold);
  const after = await cold
    .locator("#status")
    .evaluate((e) => Object.fromEntries(Object.entries(e.dataset)));
  for (const key of [
    "worldId",
    "worldRevision",
    "frontierSource",
    "frontierSignature",
    "frontierX",
    "frontierZ",
    "frontierBodies",
    "frontierDistricts",
    "frontierResidents",
    "collisionReady",
  ])
    expect(after[key], key).toBe(east[key]);
  await clickPlot(cold, "frontage:landing:35:8:0");
  await cold.screenshot({ path: info.outputPath("east-cold.png") });
  expect(errors).toEqual([]);
});
