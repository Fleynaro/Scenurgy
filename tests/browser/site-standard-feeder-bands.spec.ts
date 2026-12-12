import { expect, test, type Page } from "@playwright/test";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists/input";
import type { WorldGenesis } from "@scenurgy/world";

const retiredStandard = "5d986077686b698d6b689fa88a88e722c8b7d450a87945551e435c309b1f6262";

/** The request never specifies the two new streets, ports, or individual
 * premises. Both districts must meet an independent hard count. */
const districtSketch: SiteSketch = {
  size: 19,
  cellSize: 3.8,
  lakes: 0,
  rivers: 0,
  relief: 0,
  vegetation: 0,
  style: { period: 0.24, richness: 0.51, hue: 177 },
  items: [],
  samples: [],
  links: [],
  courses: [
    {
      id: "spine",
      layer: "road",
      vertices: [
        [16, 1],
        [16, 17],
      ],
    },
  ],
  frontages: [
    { id: "upper", type: "site:Tent", min: [20, 2], end: [45, 8], count: [2, 2] },
    { id: "lower", type: "site:Tent", min: [20, 12], end: [45, 18], count: [2, 2] },
  ],
};

async function activate(page: Page) {
  await page.getByRole("button", { name: "Free flight" }).click({ timeout: 60_000 });
  await expect(page.locator("#viewport")).toBeFocused();
  await page.keyboard.press("g");
  await expect(page.locator("#status")).toHaveAttribute(
    "data-frontier-signature",
    /^[a-f0-9]{64}$/,
    { timeout: 60_000 },
  );
}

/** Flight stays on the usual canvas and drives the actual signed residency
 * owner. No fixture mounts its own scene or feeds geometry into the player. */
async function seekTwoDistricts(page: Page) {
  const viewport = page.locator("#viewport");
  const box = await viewport.boundingBox();
  if (!box) throw Error("Missing flight viewport");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const turn = async (dx: number, dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  };
  await turn(137, -145); // Face north and level the initial downward camera.
  const status = page.locator("#status");
  const coordinate = async (axis: 0 | 2) =>
    Number((await page.locator("[data-position]").getAttribute("data-position"))?.split(",")[axis]);
  async function travel(key: "w" | "d", check: () => Promise<void>) {
    await page.keyboard.down("Shift");
    await page.keyboard.down(key);
    try {
      await check();
    } finally {
      await page.keyboard.up(key);
      await page.keyboard.up("Shift");
    }
  }
  // Start south of the survey. Include both signed bands in the same
  // bounded resident window, not merely the nearer southern one.
  await travel("w", () => expect.poll(() => coordinate(2), { timeout: 60_000 }).toBeLessThan(35));
  await travel("d", () =>
    expect.poll(() => coordinate(0), { timeout: 60_000 }).toBeGreaterThan(60),
  );
  await turn(0, 145);
  await expect(status).toHaveAttribute("data-frontier-premises", "4", { timeout: 45_000 });
  const value = await status.getAttribute("data-frontier-districts");
  const records = JSON.parse(value ?? "null") as readonly { id: string; measured: boolean }[];
  expect(records).toHaveLength(4);
  expect(records.filter(({ id }) => id.startsWith("frontage:upper:"))).toHaveLength(2);
  expect(records.filter(({ id }) => id.startsWith("frontage:lower:"))).toHaveLength(2);
  expect(records.every(({ measured }) => measured)).toBe(true);
  return value;
}

test("ordinary Standard composes independent feeders and cold-continues their measured districts", async ({
  page,
  context,
}, info) => {
  test.setTimeout(180_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });

  await page.goto("/world.html?type=site");
  await expect(page.getByLabel("World composer tool")).toHaveValue("Standard");
  await page.getByLabel("World seed").fill("4137");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled({ timeout: 30_000 });
  const initial = JSON.parse(await input.inputValue()) as WorldGenesis & { commandId: string };
  expect(initial.catalog).not.toBe(retiredStandard);
  const outgoing = siteDraft(initial, districtSketch);
  await input.fill(JSON.stringify({ ...outgoing, commandId: initial.commandId }));
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  const status = page.locator("#status");
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 60_000 });
  await expect(status).toContainText("4 plots planned beyond the map");
  await activate(page);
  const visibleDistricts = await seekTwoDistricts(page);
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await page
    .locator("#viewport")
    .screenshot({ path: info.outputPath("signed-districts-live.png") });
  const original = await status.getAttribute("data-world-id");
  await page.getByRole("button", { name: "Exit flight" }).click();
  await page.getByRole("button", { name: "Save checkpoint", exact: true }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.close();

  const cold = await context.newPage();
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue", exact: true }).click();
  const read = cold.locator("#status");
  if (!original || !visibleDistricts) throw Error("Missing live signed evidence");
  await expect(read).toHaveAttribute("data-world-id", original, { timeout: 60_000 });
  await expect(read).toHaveAttribute("data-world-revision", "1");
  await expect(read).toHaveAttribute("data-world-source", "restored");
  await activate(cold);
  await expect(read).toHaveAttribute("data-frontier-districts", visibleDistricts, {
    timeout: 60_000,
  });
  await expect(read).toHaveAttribute("data-collision-ready", "true");
  await cold
    .locator("#viewport")
    .screenshot({ path: info.outputPath("signed-districts-cold.png") });
});
