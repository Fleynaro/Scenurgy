import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const status = (page: Page) => page.getByRole("status", { name: "World status" });
const open = (page: Page, link: string) =>
  page.getByRole("button", { name: "Open link / " + link + " / gate", exact: true });
const opening = (page: Page, link: string) =>
  page.getByLabel("link / " + link + " / gate current opening");
const layout = {
  count: 3,
  decks: 1,
  seed: 77191,
  rooms: [
    { id: "hub", shape: "box", width: 9, depth: 8 },
    { id: "east", shape: "box", width: 10, depth: 8 },
    { id: "north", shape: "box", width: 10, depth: 8 },
  ],
  links: [
    {
      id: "alpha",
      from: "hub",
      to: "east",
      bearing: 0,
      run: 7,
      width: 3.5,
      profile: "square",
      door: "split",
      open: false,
    },
    {
      id: "beta",
      from: "hub",
      to: "north",
      bearing: 90,
      run: 7,
      width: 3.5,
      profile: "square",
      door: "split",
      open: false,
    },
  ],
};
async function launch(page: Page) {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning")
      console.log("BROWSER", message.text());
  });
  page.on("pageerror", (error) => {
    console.error("BROWSER PAGE", error);
  });
  await page.goto("/world.html");
  await page
    .getByRole("combobox", { name: "World type" })
    .selectOption({ label: "Levels with interactions" });
  await page.getByLabel("Level layout · JSON").fill(JSON.stringify(layout));
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  await expect(status(page)).toHaveAttribute("data-collision-ready", "true", { timeout: 45000 });
  await expect(opening(page, "alpha")).toHaveText("0%");
  await expect(opening(page, "beta")).toHaveText("0%");
}
test("installed Levels moves only one reusable gate and admits grounded passage through its real opening", async ({
  page,
}) => {
  test.setTimeout(180000);
  await launch(page);
  const passage = page.getByLabel("Passage to check");
  const probe = page.getByRole("button", { name: "Check capsule clearance" });
  const clearance = page.getByLabel("Passage clearance result");
  await passage.selectOption("alpha");
  await probe.click();
  await expect(clearance).toHaveAttribute("data-result", "Blocked");
  await expect(clearance).toHaveAttribute("data-native-tick", /^\d+$/u);
  await page.getByRole("button", { name: "Walk on ground" }).click();
  await page.keyboard.down("w");
  try {
    await expect(status(page)).toHaveAttribute("data-walk-result", "Blocked", { timeout: 45000 });
  } finally {
    await page.keyboard.up("w");
  }
  const closed = await status(page).getAttribute("data-walk-centre");
  await open(page, "alpha").click();
  await expect(status(page)).toHaveAttribute("data-world-revision", "2");
  await expect(opening(page, "alpha")).toHaveText("100%", { timeout: 45000 });
  await expect(opening(page, "beta")).toHaveText("0%");
  await probe.click();
  await expect(clearance).toHaveAttribute("data-result", "Clear");
  await passage.selectOption("beta");
  await probe.click();
  await expect(clearance).toHaveAttribute("data-result", "Blocked");
  const origin = closed?.split(",").map(Number);
  if (!origin?.length) throw Error("Missing blocked capsule centre");
  await page.getByLabel("Generated interior").focus();
  await page.keyboard.down("w");
  try {
    await expect
      .poll(
        async () => {
          const position = (await status(page).getAttribute("data-walk-centre"))
            ?.split(",")
            .map(Number);
          return position ? Math.hypot(...position.map((v, i) => v - Number(origin[i]))) : 0;
        },
        { timeout: 45000 },
      )
      .toBeGreaterThan(1);
  } finally {
    await page.keyboard.up("w");
  }
});

test("cold Continue replays the exact bookmarked tick, not an invented finished pose", async ({
  page,
  context,
}) => {
  test.setTimeout(180000);
  await launch(page);
  await open(page, "alpha").click();
  await expect(status(page)).toHaveAttribute("data-world-revision", "2");
  // Read the tick and click synchronously in one browser task. The save
  // handler snapshots the local simulation cursor before its first await.
  const saved = await page.evaluate(() => {
    const node = document.querySelector<HTMLElement>('[aria-label="World status"]');
    const button = [...document.querySelectorAll("button")].find(
      (el) => el.textContent === "Save checkpoint",
    );
    const leaf = [...document.querySelectorAll("output")].find(
      (el) => el.getAttribute("aria-label") === "link / alpha / gate current opening",
    );
    if (!button || !node || !leaf) throw Error("Save controls unavailable");
    const result = { tick: node.dataset.simulationTick, opening: leaf.value };
    button.click();
    return result;
  });
  expect(saved.opening).not.toBe("100%");
  expect(saved.tick).toMatch(/^\d+$/u);
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.close();
  const cold = await context.newPage();
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  await expect(status(cold)).toHaveAttribute("data-resumed-simulation-tick", String(saved.tick), {
    timeout: 45000,
  });
  await expect(status(cold)).toHaveAttribute("data-world-revision", "2");
  await expect(status(cold)).toHaveAttribute("data-collision-ready", "true");
  await expect(open(cold, "alpha")).toBeEnabled();
  await expect(opening(cold, "alpha")).toHaveText("100%", { timeout: 45000 });
  await expect(opening(cold, "beta")).toHaveText("0%");
  await cold.getByRole("button", { name: "Close link / alpha / gate", exact: true }).click();
  await expect(status(cold)).toHaveAttribute("data-world-revision", "3");
  await cold.getByRole("button", { name: "Replace checkpoint", exact: true }).click();
  await expect(cold.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await cold.close();
  const replay = await context.newPage();
  await replay.goto("/");
  await replay.getByRole("link", { name: "Continue" }).click();
  await expect(status(replay)).toHaveAttribute("data-world-revision", "3", { timeout: 45000 });
  await expect(opening(replay, "alpha")).toHaveText("0%", { timeout: 45000 });
  await expect(opening(replay, "beta")).toHaveText("0%");
});

test("changing the view cannot place a closed gate through the parked walk capsule", async ({
  page,
}) => {
  test.setTimeout(180000);
  await launch(page);
  const walk = page.getByRole("button", { name: "Walk on ground" });
  const inspect = page.getByRole("button", { name: "Inspect level" });
  const close = page.getByRole("button", { name: "Close link / alpha / gate", exact: true });
  const refusal = page.getByText("Step back from the opening before moving this gate.");
  await walk.click();
  await page.keyboard.down("w");
  try {
    await expect(status(page)).toHaveAttribute("data-walk-result", "Blocked", { timeout: 45000 });
  } finally {
    await page.keyboard.up("w");
  }
  await open(page, "alpha").click();
  await expect(opening(page, "alpha")).toHaveText("100%", { timeout: 45000 });
  // Step four fixed 10cm pulses from the exact contact result, independent of render speed.
  const forward = page.getByRole("button", { name: "Walk forward" });
  for (let i = 0; i < 4; i++) {
    const position = await status(page).getAttribute("data-walk-centre");
    await forward.press("Enter");
    await expect(status(page)).not.toHaveAttribute("data-walk-centre", String(position), {
      timeout: 10000,
    });
  }
  const threshold = await status(page).getAttribute("data-walk-centre");
  if (!threshold) throw Error("Missing parked walk capsule");
  await close.click();
  await expect(refusal).toBeVisible();
  await inspect.click();
  await close.click();
  await expect(close).toBeEnabled();
  await expect(opening(page, "alpha")).toHaveText("100%");
  await expect(refusal).toBeVisible();
  await walk.click();
  await expect(status(page)).toHaveAttribute("data-walk-mode", "walking");
  await expect(status(page)).toHaveAttribute("data-walk-centre", threshold);
  await expect(status(page)).toHaveAttribute("data-world-revision", "2");
});
