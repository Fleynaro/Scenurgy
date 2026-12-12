import { type Page, expect } from "@playwright/test";
import type { WorldGenesis } from "@scenurgy/world";
import { siteDraft } from "@scenurgy/settlement-pack/specialists/input";
import { groundIntervals } from "../../apps/client/diagnostics/ground-intervals";
import type { GroundFrame } from "../../apps/client/diagnostics/ground-samples";

// Desktop walking control, not a phone speed gate. The first two gates lie
// on the westbound local road; the third requires actual signed support.
// No pose injection, hidden time deduction or spectator fallback.
export const route = {
  direction: [-1, 0],
  checkpointsM: [4.2, 8.4, 11.2],
  maxStepM: 0.105,
} as const;

export async function draftRoad(page: Page, north = false) {
  await page.goto("/world.html?type=site");
  await page.getByLabel("World seed").fill(north ? "128" : "127");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const draft = page.getByLabel("World.Generate JSON");
  await expect(draft).toBeEnabled({ timeout: 30000 });
  const source = JSON.parse(await draft.inputValue()) as WorldGenesis & { commandId: string };
  const command = siteDraft(source, {
    size: 15,
    cellSize: north ? 3.8 : 4.3,
    relief: 1.2,
    vegetation: 0.4,
    rivers: 0,
    lakes: 0,
    style: { period: 0.2, richness: 0.58, hue: 28 },
    links: [],
    items: [],
    samples: [0, 1, 2].map((i) => ({ at: north ? [7, i] : [i, 7], layer: "road", value: 1 })),
    frontages: [
      {
        id: "orchard",
        type: "built:Housing",
        min: north ? [0, -14] : [-14, 0],
        end: north ? [15, 0] : [0, 15],
        count: [1, 1],
        floors: [1, 1],
      },
    ],
  });
  await draft.fill(JSON.stringify({ ...command, commandId: source.commandId }));
  return source;
}

export async function watchRoad(page: Page, north = false) {
  // One in-page reducer. No full-frame transfer or per-frame Playwright callback.
  const ledger = await page.evaluateHandle(
    groundIntervals,
    north ? { ...route, direction: [0, -1] as const } : route,
  );
  const observer = await page.evaluateHandle((book) => {
    const canvas = document.querySelector("#viewport"),
      status = document.querySelector("#status"),
      launch = document.querySelector("#world-generate-json");
    if (!(canvas instanceof HTMLCanvasElement) || !(status instanceof HTMLElement))
      throw Error("No ordinary player");
    const life = new AbortController(),
      opts = { signal: life.signal, capture: true };
    let support: string | undefined;
    let accepted: number | undefined,
      key: -1 | 0 | 1 = 0;
    canvas.setAttribute("data-measure-ground", "");
    launch?.addEventListener(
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
        support = (e as CustomEvent<GroundFrame>).detail.support;
        book.observe(
          (e as CustomEvent<GroundFrame>).detail,
          status.dataset.view === "walking" && status.dataset.collisionReady === "true",
          key,
        );
      },
      opts,
    );
    return {
      progress: () => ({ ...book.progress(), support }),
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
  return observer;
}
