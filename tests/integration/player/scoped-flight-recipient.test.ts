import { assert, expect, it, vi } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import type { PlayerControls, PlayerDraftContext } from "@scenurgy/player-sdk";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import { siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { regionalContinuationCatalog } from "../../../apps/client/composition/site/regional-continuation.edition";
import { scopedContinuationPreviewCatalog } from "../../../apps/client/composition/site/scoped-continuation.edition";
import * as compute from "../../../apps/client/compute/compute-browser";
import { openSiteView, type SiteView } from "../../../apps/client/rendering/site";
import {
  authoringTools,
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { flightRegionControl } from "../../../apps/client/player/flight-region-control";
import { transport } from "../assets/site-transport";

// Exercise the normal Player and real Worker/query checks up to the native
// display lease. This test is not a browser draw, camera or GPU benchmark.
vi.mock("../../../apps/client/rendering/site", () => ({ openSiteView: vi.fn() }));
vi.mock("../../../apps/client/player/site-navigation", () => ({
  siteNavigation: () => ({ pick: vi.fn(), dispose: vi.fn() }),
}));

it("binds only the existing review action when Continue resolves the exact scoped preview lock", async () => {
  const id = (tail: string) => parseDurableId("flight-scoped:" + tail, "");
  const context: PlayerDraftContext = {
    seed: parseWorldSeed(472913),
    identity: { world: id("world"), timeline: id("original") },
  };
  const { capability, genesis } = await resolvePlayerCatalog(
    scopedContinuationPreviewCatalog,
    context,
  );
  expect(capability.id).toBe(site.id);
  expect(playerCapabilities).not.toContain(capability);
  expect(authoringTools(capability)).toBeUndefined();
  const legacy = authoringTools(site)?.find(({ label }) => label === "Reviewed regional expansion");
  assert(legacy);
  expect((await legacy.capability.genesis(context)).catalog).toBe(regionalContinuationCatalog);

  const kit = await siteForLock(genesis.catalog);
  const geometry = { size: 24, cellSize: 4.5 };
  const chart = centeredSiteClaimChart(geometry);
  assert(chart);
  const worldM = (i: number, axis: 0 | 1) =>
    (i * discoverySide * chart.pitchMm + chart.originMm[axis]) / 1000;
  const box = (min: Cell, end: Cell) =>
    ({
      kind: "volume",
      min: [worldM(min[0], 0), -64, worldM(min[1], 1)],
      max: [worldM(end[0], 0), 256, worldM(end[1], 1)],
    }) as const;
  const camera = (i: Cell): Vec3 => [worldM(i[0] + 0.5, 0), 85, worldM(i[1] + 0.5, 1)];
  const base = siteDraft(genesis, {
    ...geometry,
    relief: 0.53,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.27, richness: 0.45, hue: 48 },
    samples: [],
    items: [],
    links: [],
  });
  const initial = await capability.review(
    context,
    canonicalJson({
      ...base,
      shapes: {
        ...base.shapes,
        country: box([64_098, -86_000], [64_102, -85_998]),
        small: box([64_100, -86_000], [64_102, -85_998]),
        split: box([64_098, -86_000], [64_099, -85_998]),
      },
      constraints: [
        ...base.constraints,
        {
          id: "charter.country",
          op: "continuation:region",
          args: [{ shape: "country" }, "built:Housing", 1, 3, 1, 3, 2500],
        },
        {
          id: "charter.small",
          op: "continuation:override",
          args: [{ shape: "small" }, "built:Dwelling", 2, 2, 1, 1, 2500],
        },
        {
          id: "charter.split",
          op: "continuation:override",
          args: [{ shape: "split" }, "built:Dwelling", 1, 1, 1, 1, 2500],
        },
        { id: "charter.retaining", op: "continuation:retaining", args: [750, 750, 750, 750, 150] },
      ],
    }),
  );
  const world = new WorldJournal(genesis);
  const signal = new AbortController().signal;
  const outcome = await (
    await siteGeneration(world, undefined, { installation: kit })
  ).handle(initial.command, signal);
  assert(outcome.kind === "Committed", JSON.stringify(outcome));
  const checkpoint = world.captureRootCheckpoint();
  const cold = WorldJournal.recover(genesis, structuredClone(checkpoint)).fork(id("loaded"));
  const snapshot = cold.snapshot();
  const telemetry = new Telemetry("test.scoped-flight-recipient", false);
  const first = transport(telemetry, kit),
    walking = transport(telemetry, kit);
  const pool = vi.spyOn(compute, "acquireBrowserCompute");
  for (const lane of [first, walking])
    pool.mockReturnValueOnce({
      port: lane.pool,
      release: () => {
        lane.pool.dispose();
      },
    });
  const flight: SiteView["flight"] = {
    active: true,
    enter: vi.fn(),
    dispose: vi.fn(),
    clearSelection: vi.fn(),
  };
  vi.mocked(openSiteView).mockResolvedValue({
    flight,
    stats: { draws: 1, triangles: 1 },
    enterWalk: vi.fn(),
    exitWalk: vi.fn(),
    inspectWalk: vi.fn(),
    reset: vi.fn(),
    frame: vi.fn(),
    setView: vi.fn(),
    pick: vi.fn(),
    dispose: vi.fn(),
  });
  // No DOM/rendering behavior passes this simulated display boundary.
  const controls: PlayerControls = {
    status: { dataset: {}, textContent: "" } as HTMLElement,
    step: { parentElement: null } as unknown as HTMLButtonElement,
    canvas: vi.fn<() => HTMLCanvasElement>()(),
  };
  try {
    for (const untrusted of [
      { kind: "fresh", request: initial },
      { kind: "restored", journal: world, continueLiveEdits: true },
    ] as const)
      await expect(capability.open(untrusted, controls, telemetry, signal)).rejects.toThrow(
        "only reviews an exact saved regional preview",
      );
    expect(pool).not.toHaveBeenCalled();
    const view = await capability.open(
      { kind: "restored", journal: cold },
      controls,
      telemetry,
      signal,
    );
    try {
      expect(view.journal).toBe(cold);
      expect(view.amendment).toBeUndefined();
      expect(pool).toHaveBeenCalledTimes(1);
      const review = flightRegionControl(view.flight);
      assert(review);
      expect(review.author).toBeUndefined();
      await expect(review.review(camera([64_098, -86_000]), signal)).resolves.toMatchObject({
        kind: "Refused",
        reason: "SplitScope",
      });
      expect(pool).toHaveBeenCalledTimes(1);
      await expect(review.review(camera([64_101, -86_000]), signal)).resolves.toMatchObject({
        kind: "Qualified",
        planned: 2,
        measured: 1,
        scope: {
          clause: "charter.small",
          edge: [
            [64_100, -86_000],
            [64_101, -86_000],
          ],
        },
      });
      expect(pool).toHaveBeenCalledTimes(2);
      expect(first.packets.some((n) => n > 0) && walking.packets.some((n) => n > 0)).toBe(true);
      expect(cold.head()).toBe(snapshot.head);
      expect(cold.read()).toBe(snapshot.view);
      expect(world.captureRootCheckpoint()).toEqual(checkpoint);
    } finally {
      view.dispose();
      expect(flightRegionControl(view.flight)).toBeUndefined();
    }
  } finally {
    pool.mockRestore();
    first.pool.dispose();
    walking.pool.dispose();
    await telemetry.shutdown();
  }
}, 22_000);
