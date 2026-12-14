import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const preset = "scenurgy-standard-mixed-banks-612915.json";
const fingerprint = "7f4a939831855ea08acd56f6f7d4f51966c9b2c66eb62d64618fd04487c32ebc";
const action = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const state = (p: Page) => p.getByRole("status", { name: "World status" });
const camera = (p: Page) => p.getByLabel("Camera position");

/** A test driver only: the existing ortho camera and optical inspection prove the deck is visible. */
async function overview(p: Page, path: string) {
  await action(p, "View top").click();
  await expect(state(p)).toHaveAttribute("data-view", "top");
  const view = p.locator("#viewport");
  await p.evaluate(
    () =>
      new Promise<void>((end) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            end();
          });
        });
      }),
  );
  await view.screenshot({ path });
  const bounds = await view.boundingBox();
  if (!bounds) throw Error("No active survey canvas");
  const selected = p.getByLabel("Selected site part");
  // The already verified bridge is near the centre of the survey. Choose a
  // few small view-relative offsets so the test measures actual visible faces,
  // not an inferred screen position from the World plan.
  for (const [x, y] of [
    [-0.019, 0.131],
    [-0.031, 0.132],
    [-0.002, 0.134],
    [-0.019, 0.126],
  ] as const) {
    await view.click({
      position: { x: bounds.width / 2 + bounds.height * x, y: bounds.height * (0.5 + y) },
    });
    const hit = (await selected.textContent())?.trim();
    if (hit && /bridge-deck|deck-plank/u.test(hit)) return hit;
  }
  throw Error("The known camera overview did not optically pick the bridge");
}

async function flight(p: Page) {
  await action(p, "Free flight").click();
  await expect(p.locator("#viewport")).toBeFocused();
  const inspector = action(p, "Toggle inspector");
  if ((await inspector.getAttribute("aria-pressed")) === "true") await inspector.click();
  await expect(p.locator("#viewport")).toBeFocused();
}

/** Only the spectator moves; from the normal top camera D points east.
 * Drive by the real sampled camera position rather than wall time, a
 * developer teleport, a geometry injection or an internal scene API. */
async function east(p: Page) {
  await p.keyboard.down("Shift");
  await p.keyboard.down("d");
  try {
    await expect
      .poll(async () => Number((await camera(p).getAttribute("data-position"))?.split(",")[0]), {
        timeout: 14000,
        intervals: [100],
      })
      .toBeGreaterThan(188);
  } finally {
    await p.keyboard.up("d");
    await p.keyboard.up("Shift");
  }
}
async function extend(p: Page) {
  await p.keyboard.press("g");
  const control = action(p, "Extend terrain");
  await expect
    .poll(
      async () => {
        const stage = await control.getAttribute("data-expansion");
        return stage === "blocked"
          ? ((await state(p).getAttribute("data-frontier-detail")) ?? stage)
          : stage;
      },
      { timeout: 42000 },
    )
    .toBe("streaming");
  await expect(state(p)).toHaveAttribute("data-collision-ready", "true");
  await expect(state(p)).toHaveAttribute("data-frontier-signature", /^[a-f0-9]{64}$/u);
}
const signed = (p: Page) =>
  state(p).evaluate((n) =>
    Object.fromEntries(
      [
        "frontierSignature",
        "frontierRecipe",
        "frontierSource",
        "frontierDistricts",
        "frontierX",
        "frontierZ",
        "frontierBodies",
        "frontierBlocks",
        "frontierPremises",
        "frontierResidents",
        "frontierApproaches",
        "frontierWater",
        "frontierRoads",
        "frontierJoined",
      ].map((k) => [k, n.dataset[k]]),
    ),
  );

test("a mixed-bank Composer preset retains the bridge, signed homes and camera through browser Continue", async ({
  page,
  context,
}, info) => {
  test.setTimeout(180000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const bytes = await readFile(
    new URL("./fixtures/scenurgy-standard-mixed-banks-612915.preset", import.meta.url),
  );
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(fingerprint);
  await page.goto("/world.html?type=site");
  await expect(page.getByLabel("World composer tool")).toHaveValue("Standard");
  await page.getByText("Custom presets", { exact: true }).click();
  await page.getByLabel("Open preset file", { exact: true }).setInputFiles({
    name: preset,
    mimeType: "application/json",
    buffer: bytes,
  });
  await expect(page.getByRole("status", { name: "Preset status" })).toHaveText(
    "Preset loaded for review.",
    { timeout: 30000 },
  );
  await expect(page.getByLabel("World seed")).toHaveValue("612915");
  await action(page, "Generate world").click();
  const status = state(page);
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 55000 });
  await expect(status).toContainText("4 plots planned beyond the map");
  const world = await status.getAttribute("data-world-id");
  if (!world) throw Error("No committed World");
  const bridge = await overview(page, info.outputPath("mixed-banks-bridge-live.png"));
  console.log("LIVE BRIDGE", bridge);
  await flight(page);
  await east(page);
  await extend(page);
  await expect(status).toHaveAttribute("data-frontier-residents", "4");
  await expect(status).toHaveAttribute("data-frontier-premises", "2");
  const live = await signed(page);
  const plots = JSON.parse(live.frontierDistricts ?? "null") as readonly {
    id: string;
    measured: boolean;
  }[];
  expect(plots).toHaveLength(2);
  expect(plots.every((p) => p.measured && p.id.startsWith("frontage:escarpment:"))).toBe(true);
  expect(new Set(plots.map((p) => p.id)).size).toBe(2);
  const eye = await camera(page).getAttribute("data-position");
  if (!eye) throw Error("No issued flight position");
  await page
    .locator("#viewport")
    .screenshot({ path: info.outputPath("mixed-banks-housing-live.png") });
  console.log("LIVE NATIVE", JSON.stringify({ eye, live }));
  await action(page, "Exit flight").click();
  await expect(status).not.toHaveAttribute("data-frontier-active", "true");
  await action(page, "Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  console.log("CHECKPOINT SAVED");
  await page.close();

  const cold = await context.newPage();
  cold.on("pageerror", (e) => errors.push(e.message));
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue", exact: true }).click();
  const resumed = state(cold);
  await expect(resumed).toHaveAttribute("data-world-id", world, { timeout: 55000 });
  await expect(resumed).toHaveAttribute("data-world-revision", "1");
  await expect(resumed).toHaveAttribute("data-world-source", "restored");
  await expect(resumed).toContainText("4 plots planned beyond the map");
  const restoredBridge = await overview(cold, info.outputPath("mixed-banks-bridge-cold.png"));
  expect(restoredBridge).toBe(bridge);
  console.log("COLD BRIDGE", restoredBridge);
  await flight(cold);
  await extend(cold);
  await expect(camera(cold)).toHaveAttribute("data-position", eye);
  const recovered = await signed(cold);
  expect(recovered).toEqual(live);
  await cold
    .locator("#viewport")
    .screenshot({ path: info.outputPath("mixed-banks-housing-cold.png") });
  await info.attach("mixed-banks-browser-check.json", {
    body: Buffer.from(
      JSON.stringify({ world, eye, live, recovered, bridge, restoredBridge, errors }, null, 2),
    ),
    contentType: "application/json",
  });
  console.log("CONTINUE CONFIRMED");
  expect(errors).toEqual([]);
});
