import { test, expect } from "@playwright/test";
import type { WorldGenesis } from "@scenurgy/world";
import { siteDraft } from "@scenurgy/settlement-pack/specialists/input";
import { groundIntervals } from "../../apps/client/diagnostics/ground-intervals";
import type { GroundFrame } from "../../apps/client/diagnostics/ground-samples";

// Desktop negative control, not a phone speed gate. The first two gates lie
// on the westbound local road; the third requires actual signed support.
// No pose injection, hidden time deduction or spectator fallback.
const route = { direction: [-1, 0], checkpointsM: [4.2, 8.4, 11.2], maxStepM: 0.105 } as const;

test("a rendered grounded walk is incomplete when its signed support is absent", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("/world.html?type=site");
  await page.getByLabel("World seed").fill("127");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const draft = page.getByLabel("World.Generate JSON");
  await expect(draft).toBeEnabled({ timeout: 30000 });
  const source = JSON.parse(await draft.inputValue()) as WorldGenesis & { commandId: string };
  const command = siteDraft(source, {
    size: 15,
    cellSize: 4.3,
    relief: 1.2,
    vegetation: 0.4,
    rivers: 0,
    lakes: 0,
    style: { period: 0.2, richness: 0.58, hue: 28 },
    links: [],
    items: [],
    samples: [0, 1, 2].map((x) => ({ at: [x, 7], layer: "road", value: 1 })),
    frontages: [
      {
        id: "orchard",
        type: "built:Housing",
        min: [-14, 0],
        end: [0, 15],
        count: [1, 1],
        floors: [1, 1],
      },
    ],
  });
  await draft.fill(JSON.stringify({ ...command, commandId: source.commandId }));
  // One in-page reducer. No full-frame transfer or per-frame Playwright callback.
  const ledger = await page.evaluateHandle(groundIntervals, route);
  const observer = await page.evaluateHandle((book) => {
    const canvas = document.querySelector("#viewport"),
      status = document.querySelector("#status"),
      launch = document.querySelector("#world-generate-json");
    if (!(canvas instanceof HTMLCanvasElement) || !(status instanceof HTMLElement) || !launch)
      throw Error("No ordinary player");
    const life = new AbortController(),
      opts = { signal: life.signal, capture: true };
    let accepted: number | undefined,
      key: -1 | 0 | 1 = 0;
    canvas.setAttribute("data-measure-ground", "");
    launch.addEventListener(
      "click",
      (e) => {
        if (e.isTrusted) accepted = performance.now();
      },
      opts,
    );
    window.addEventListener(
      "blur",
      () => {
        book.interrupted();
      },
      { signal: life.signal },
    );
    document.addEventListener(
      "visibilitychange",
      () => {
        book.interrupted();
      },
      opts,
    );
    canvas.addEventListener(
      "keydown",
      (e) => {
        if (e.isTrusted && !e.repeat) key = e.code === "KeyS" ? 1 : e.code === "KeyW" ? -1 : 0;
      },
      opts,
    );
    canvas.addEventListener(
      "keyup",
      (e) => {
        if (e.isTrusted) key = 0;
      },
      opts,
    );
    canvas.addEventListener(
      "scenurgy:ground-frame",
      (e) => {
        if (document.hidden || !document.hasFocus()) book.interrupted();
        book.observe(
          (e as CustomEvent<GroundFrame>).detail,
          status.dataset.view === "walking" && status.dataset.collisionReady === "true",
          key,
        );
      },
      opts,
    );
    return {
      progress: () => book.progress(),
      finish() {
        life.abort();
        canvas.removeAttribute("data-measure-ground");
        const summary = book.snapshot();
        return {
          ...summary,
          accepted,
          entryMs:
            summary.opened !== undefined && accepted !== undefined
              ? summary.opened - accepted
              : null,
        };
      },
    };
  }, ledger);
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  const status = page.locator("#status");
  await expect(status).toContainText("1 plot planned beyond", { timeout: 60000 });
  await page.getByRole("button", { name: "Walk on ground" }).click();
  await expect(status).toHaveAttribute("data-view", "walking", { timeout: 25000 });
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(page.locator("#viewport")).toBeFocused();
  const stage = () => observer.evaluate((m) => m.progress());
  await expect.poll(async () => (await stage()).opened, { timeout: 15000 }).toBeDefined();
  await page.keyboard.down("s");
  try {
    await expect
      .poll(async () => (await stage()).refusedFrames, { timeout: 64000, intervals: [300] })
      .toBeGreaterThanOrEqual(6);
  } finally {
    await page.keyboard.up("s");
  }
  await page.screenshot({ path: info.outputPath("grounded-stop.png") });
  await page.keyboard.down("w");
  try {
    await expect
      .poll(async () => (await stage()).progressM, { timeout: 32000, intervals: [180] })
      .toBeLessThan(6);
  } finally {
    await page.keyboard.up("w");
  }
  const report = await observer.evaluate((m) => m.finish());
  await info.attach("desktop-ground-rehearsal.json", {
    body: JSON.stringify(
      {
        profile: "desktop-only",
        seed: 127,
        lock: source.catalog,
        commandedMps: 3.15,
        route,
        report,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
  expect(report.issue).toBeUndefined();
  expect(report.entryMs).toBeGreaterThan(0);
  expect(report.first?.[0]).toBeCloseTo(-21.5, 5);
  expect(report.first?.[2]).toBeCloseTo(0, 5);
  expect(report.visitsMs).toHaveLength(2);
  expect(report.complete).toBe(false);
  expect(report.firstHold?.support).toBe("survey:land");
  expect(report.firstHold?.reason).toBe("Blocked:transition");
  expect(report.furthestM).toBeLessThan(10.75);
  expect(report.intervals.hold.count).toBeGreaterThanOrEqual(5);
  expect(report.intervals.retreat.count).toBeGreaterThan(0);
  expect(report.totalHoldMs).toBeGreaterThan(0);
  expect(report.held).toBe(false);
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).not.toHaveAttribute("data-frontier-active", "true");
  await page.getByRole("button", { name: "Return to orbit" }).click();
  expect(errors).toEqual([]);
});
