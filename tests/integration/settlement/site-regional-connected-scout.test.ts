import { assert, expect, it } from "vitest";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import { planSiteFrontier, type SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import { restoreSite, siteGeneration, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import {
  regionalConnectedWindowLimits,
  scoutPortableRegionalWindows,
  suggestPortableRegionalCorridors,
  type RegionalWindow,
} from "../../../apps/client/composition/site/regional-window";
import {
  regionalReconnaissanceEdition,
  type RegionalReconnaissance,
} from "../../../apps/client/compute/site/regional-reconnaissance";
import {
  defaultComputePoolLimits,
  type DeferredComputeJob,
} from "../../../apps/client/compute/compute-pool";
import { record, regionalPageCredit } from "../../../apps/client/compute/site/wire";
import { companionWorkerTransport } from "./companion-worker-transport";

import { projectRegionalCorridors } from "../../../apps/client/composition/site/regional-corridor-suggestions";
import { captureRegionalWindows } from "../../../apps/client/compute/site/regional-window-plan";

const op = "frontier.regional-window";
const stop = new AbortController().signal;
const id = (x: string) => parseDurableId("connected-scout:" + x, "");
const unit = ([x, z]: Cell): RegionalWindow => ({ min: [x, z], end: [x + 1, z + 1] });
const coarse = ([x, z]: Cell): Cell => [
  Math.floor(x / discoverySide),
  Math.floor(z / discoverySide),
];
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const box = (q: Cell, windows: readonly RegionalWindow[]) =>
  windows.some(({ min, end }) => q.every((n, i) => n >= Number(min[i]) && n < Number(end[i])));

const policy = (ends: readonly [Cell, Cell], alternatives: 1 | 2 = 2): RegionalReconnaissance => ({
  kind: regionalReconnaissanceEdition,
  transverseProbes: 3,
  gradePermille: 175,
  connection: { ends, alternatives, maxVisits: 16_384 },
});

async function published(label: string, seed: number, sketch: SiteSketch) {
  const kit = await bundledSite();
  const root = {
    world: id(label),
    timeline: id("author"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const world = new WorldJournal(root),
    host = await siteGeneration(world, undefined, { installation: kit });
  const command = await host.handle(siteDraft(root, sketch), stop);
  assert(command.kind === "Committed", JSON.stringify(command));
  const before = world.captureRootCheckpoint();
  const original = await restoreSite(world, undefined, kit);
  expect(original.continuation).toBeUndefined();
  expect(original.continuationPolicies).toBeUndefined();
  const field = planSiteFrontier(original.request, original.plan, kit.stock, kit);
  assert(field.kind === "Planned");
  return { kit, root, world, before, field };
}

type Report = Extract<
  Awaited<ReturnType<typeof scoutPortableRegionalWindows>>,
  { kind: "TerrainReconnaissance" }
>;

/** Independently follow every reported station and boundary, not just a
 * returned count or a selected seed. No geometry, authoring, or new terrain. */
function follow(report: Report, field: SiteFrontier, windows: readonly RegionalWindow[]) {
  const evidence = report.connection;
  assert(evidence?.kind === "ConnectedSamples");
  const pitch = report.source.chart.pitchMm;
  const walks: string[][] = [];
  for (const route of evidence.paths) {
    const start = route.stations[0],
      end = route.stations.at(-1);
    assert(start && end);
    expect(coarse(start)).toEqual(evidence.ends[0]);
    expect(coarse(end)).toEqual(evidence.ends[1]);
    const crosses = [];
    let y: number | undefined, previous: Cell | undefined;
    for (const [i, station] of route.stations.entries()) {
      expect(box(coarse(station), windows)).toBe(true);
      const ground = field.sample(...station);
      expect(ground).toMatchObject({ water: false, road: false, bridge: false });
      expect(ground.excluded).toBeFalsy();
      expect(ground.port).toBeUndefined();
      const h = Math.round(ground.y * 1000);
      if (previous && y !== undefined) {
        expect(Math.abs(station[0] - previous[0]) + Math.abs(station[1] - previous[1])).toBe(1);
        expect(Math.ceil((1000 * (Math.abs(y - h) + 1)) / pitch)).toBeLessThanOrEqual(
          route.peakGradePermille,
        );
        if (!same(coarse(station), coarse(previous))) {
          const crossing = route.crossings.find(([where]) => where === i - 1);
          assert(crossing);
          const [, index, lane] = crossing;
          const edge = report.edges[index],
            run = edge?.runs[lane];
          assert(edge && run?.status === "DrySample");
          const [a, b] = run.profile.slice(1, 3);
          assert(a && b);
          expect(
            (same(a.at, previous) && same(b.at, station)) ||
              (same(a.at, station) && same(b.at, previous)),
          ).toBe(true);
          crosses.push(edge.id);
        }
      }
      y = h;
      previous = station;
    }
    expect(crosses).toHaveLength(route.crossings.length);
    expect(route.peakGradePermille).toBeLessThanOrEqual(report.policy.gradePermille);
    walks.push(crosses);
  }
  return walks;
}

it("returns two different multi-edge sampled routes from either end and after independent cold recovery", async () => {
  const src = await published("held-out-dry", 923637, {
    size: 24,
    cellSize: 4.75,
    relief: 0.59,
    vegetation: 0.08,
    rivers: 0,
    lakes: 0,
    style: { hue: 59, period: 0.21, richness: 0.63 },
    items: [],
    links: [],
    samples: [],
  });
  const x = -48_423,
    z = 65_517;
  const from: Cell = [x, z],
    to: Cell = [x + 2, z + 1];
  const rows: readonly RegionalWindow[] = [
    { min: [x, z], end: [x + 3, z + 1] },
    { min: [x, z + 1], end: [x + 3, z + 2] },
  ];
  const payload: number[] = [];
  const workers = companionWorkerTransport(2, (out) => {
    if (record(out) && record(out.value) && out.value.packed instanceof ArrayBuffer)
      payload.push(out.value.packed.byteLength);
  });
  const single = companionWorkerTransport(1, () => {});
  const telemetry = new Telemetry("test.connected-terrain-scout", false),
    span = telemetry.start("local-scoped-routes"),
    trace = telemetry.inject(span);
  const credits: number[] = [];
  const observe = {
    submitDeferred<T>(job: DeferredComputeJob<T>) {
      credits.push(job.reserveBytes);
      return workers.pool.submitDeferred(job);
    },
  };
  const services = { pool: { prepareAfterAdmission: observe }, telemetry, trace };
  try {
    const hold = workers.holdNext(op);
    const a = scoutPortableRegionalWindows(
      src.world,
      src.kit,
      rows,
      regionalConnectedWindowLimits,
      policy([from, to]),
      services,
      stop,
    );
    await expect.poll(() => workers.dispatched.length, { timeout: 10000 }).toBe(1);
    const b = scoutPortableRegionalWindows(
      src.world,
      src.kit,
      [...rows].reverse(),
      regionalConnectedWindowLimits,
      policy([to, from]),
      services,
      stop,
    );
    const pending = await Promise.race([hold, a.then(() => undefined)]);
    assert(pending);
    let second: Awaited<typeof b>;
    try {
      second = await b;
      expect(workers.log[0]?.thread).not.toBe(pending.sent.thread);
      expect(credits).toEqual([regionalPageCredit, regionalPageCredit]);
      expect(credits.reduce((sum, n) => sum + n, 0)).toBeLessThan(defaultComputePoolLimits.bytes);
    } finally {
      pending.deliver();
    }
    const first = await a;
    assert(
      first.kind === "TerrainReconnaissance" && first.connection?.kind === "ConnectedSamples",
      JSON.stringify(first).slice(0, 180),
    );
    expect(second).toEqual(first);
    expect(first.connection.paths).toHaveLength(2);
    const walked = follow(first, src.field, rows);
    expect(walked.every((seams) => seams.length >= 3)).toBe(true);
    expect(walked[0]).not.toEqual(walked[1]);
    expect(first.connection.paths[0]?.stations[0]).toEqual(first.connection.paths[1]?.stations[0]);
    expect(first.connection.paths[0]?.stations.at(-1)).toEqual(
      first.connection.paths[1]?.stations.at(-1),
    );
    expect(first.usage).toMatchObject({ cells: 6, detailPages: 0, samples: 1740 });
    expect(first.connection.usage.stationNodes).toBe(1536);
    expect(workers.report().geometry).toBe(0);
    expect(
      first.connection.paths.map(({ stations, crossings, peakGradePermille }) => [
        stations.length - 1,
        crossings.length,
        peakGradePermille,
      ]),
    ).toEqual([
      [48, 3, 32],
      [54, 3, 64],
    ]);
    expect(first.connection.usage).toMatchObject({ dry: 1536, wet: 0, unknown: 0, seamRuns: 21 });
    expect(payload).toHaveLength(2);
    expect(payload.every((bytes) => bytes > 0 && bytes < 28 * 1024)).toBe(true);

    const restored = WorldJournal.recover(src.root, structuredClone(src.before));
    await expect(
      scoutPortableRegionalWindows(
        restored,
        src.kit,
        [...rows].reverse(),
        regionalConnectedWindowLimits,
        policy([to, from]),
        { ...services, pool: { prepareAfterAdmission: single.pool } },
        stop,
      ),
    ).resolves.toEqual(first);
    expect(restored.captureRootCheckpoint()).toEqual(src.before);
    expect(single.report()).toMatchObject({ workers: 1, jobs: { [op]: 1 }, geometry: 0 });

    const launched = workers.dispatched.length;
    await expect(
      scoutPortableRegionalWindows(
        src.world,
        src.kit,
        rows,
        { ...regionalConnectedWindowLimits, samples: first.usage.reservedSamples - 1 },
        policy([from, to]),
        services,
        stop,
      ),
    ).resolves.toEqual({ kind: "Refused", reason: "BudgetExceeded" });
    await expect(
      scoutPortableRegionalWindows(
        src.world,
        src.kit,
        [unit(from)],
        regionalConnectedWindowLimits,
        policy([from, to]),
        services,
        stop,
      ),
    ).resolves.toEqual({ kind: "Refused", reason: "Scope" });
    expect(workers.dispatched.length).toBe(launched);
    const tooShort = policy([from, to], 1);
    await expect(
      scoutPortableRegionalWindows(
        src.world,
        src.kit,
        rows,
        regionalConnectedWindowLimits,
        { ...tooShort, connection: { ends: [from, to], alternatives: 1, maxVisits: 1 } },
        services,
        stop,
      ),
    ).resolves.toEqual({ kind: "Refused", reason: "BudgetExceeded" });

    const lowGrade = await scoutPortableRegionalWindows(
      src.world,
      src.kit,
      rows,
      regionalConnectedWindowLimits,
      { ...policy([from, to]), gradePermille: 0 },
      services,
      stop,
    );
    assert(
      lowGrade.kind === "TerrainReconnaissance" &&
        lowGrade.connection?.kind === "NoConnectedSamples",
    );
    expect(lowGrade.connection.usage.gradeLinks).toBeGreaterThan(100);
    expect(lowGrade.connection.usage.wet).toBe(0);
    const unknown: Cell = [-from[0], -from[1]];
    const islands = await scoutPortableRegionalWindows(
      src.world,
      src.kit,
      [unit(from), unit(unknown)],
      regionalConnectedWindowLimits,
      policy([from, unknown]),
      services,
      stop,
    );
    assert(
      islands.kind === "TerrainReconnaissance" && islands.connection?.kind === "NoConnectedSamples",
    );
    expect(islands.connection.usage.stationNodes).toBe(512);
    expect(islands.connection.reason).toBe("Disconnected");

    const cancellation = new AbortController();
    const delayed = workers.holdNext(op);
    const aborted = expect(
      scoutPortableRegionalWindows(
        src.world,
        src.kit,
        rows,
        regionalConnectedWindowLimits,
        policy([from, to]),
        services,
        cancellation.signal,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    const withheld = await delayed;
    cancellation.abort();
    withheld.deliver();
    await aborted;
    expect(src.world.captureRootCheckpoint()).toEqual(src.before);
  } finally {
    workers.pool.dispose();
    single.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 90_000);

it("projects an ordinary far two-window survey into direction-stable sampled corridors, never on missing cuts", async () => {
  const src = await published("translated-corridor-suggestions", 773493, {
    size: 24,
    cellSize: 4.25,
    relief: 0.55,
    vegetation: 0.12,
    style: { hue: 34, period: 0.55, richness: 0.54 },
    items: [],
    links: [],
    samples: [],
    rivers: 0,
    lakes: 0,
  });
  const x = -73_543,
    z = 64_211;
  const from: Cell = [x, z],
    to: Cell = [x + 2, z + 1];
  const windows = [
    { min: [x, z], end: [x + 3, z + 1] },
    { min: [x, z + 1], end: [x + 3, z + 2] },
  ] as const;
  const workers = companionWorkerTransport(2, () => {});
  const one = companionWorkerTransport(1, () => {});
  const telemetry = new Telemetry("test.far-corridor-suggestions", false),
    span = telemetry.start("scout.two-regions.reversed");
  const services = (pool: typeof workers.pool) => ({
    pool: { prepareAfterAdmission: pool },
    telemetry,
    trace: telemetry.inject(span),
  });
  const read = (
    world: WorldJournal,
    areas: readonly RegionalWindow[],
    fromTo: readonly [Cell, Cell],
    pool: typeof workers.pool,
    grade = 175,
  ) =>
    suggestPortableRegionalCorridors(
      world,
      src.kit,
      areas,
      regionalConnectedWindowLimits,
      { ...policy(fromTo), gradePermille: grade },
      services(pool),
      stop,
    );
  const snapshot = src.world.snapshot();
  try {
    const delayed = workers.holdNext(op);
    const a = read(src.world, windows, [from, to], workers.pool);
    await expect.poll(() => workers.dispatched.length, { timeout: 10000 }).toBe(1);
    const b = read(src.world, [...windows].reverse(), [to, from], workers.pool);
    const withheld = await Promise.race([delayed, a.then(() => undefined)]);
    assert(withheld);
    let reverse;
    try {
      reverse = await b;
      expect(workers.log[0]?.thread).not.toBe(withheld.sent.thread);
    } finally {
      withheld.deliver();
    }
    const forward = await a;
    assert(forward.kind === "CorridorSuggestions", JSON.stringify(forward));
    assert(reverse.kind === "CorridorSuggestions", JSON.stringify(reverse));
    expect(forward.ends).toEqual([from, to]);
    expect(reverse.ends).toEqual([to, from]);
    expect(forward.alternatives.length).toBeGreaterThanOrEqual(1);
    expect(forward.alternatives.length).toBeLessThanOrEqual(2);
    const reversed = forward.alternatives.map(({ cells, cuts, ...details }) => ({
      ...details,
      cells: [...cells].reverse(),
      cuts: [...cuts].reverse(),
    }));
    expect(reverse.alternatives).toEqual(reversed);
    for (const option of forward.alternatives) {
      expect(option.cells[0]).toEqual(from);
      expect(option.cells.at(-1)).toEqual(to);
      expect(option.cuts).toHaveLength(option.cells.length - 1);
      expect(option.cuts.some(({ lower, upper }) => lower[1] === z && upper[1] === z + 1)).toBe(
        true,
      );
    }
    expect(workers.report()).toMatchObject({ workers: 2, jobs: { [op]: 2 }, geometry: 0 });

    const cold = WorldJournal.recover(src.root, structuredClone(src.before));
    await expect(read(cold, [...windows].reverse(), [from, to], one.pool)).resolves.toEqual(
      forward,
    );
    expect(one.report()).toMatchObject({ workers: 1, jobs: { [op]: 1 }, geometry: 0 });
    await expect(read(cold, windows, [to, from], one.pool, 0)).resolves.toEqual({
      kind: "NoCorridorSuggestions",
      reason: "Disconnected",
      ends: [to, from],
    });

    // The existing unprojected protocol is unchanged. Independently follow
    // every height/water/step in the actual source before taking the compact view.
    const selected = policy([from, to]);
    const raw = await scoutPortableRegionalWindows(
      cold,
      src.kit,
      windows,
      regionalConnectedWindowLimits,
      selected,
      services(one.pool),
      stop,
    );
    assert(raw.kind === "TerrainReconnaissance" && raw.connection?.kind === "ConnectedSamples");
    const connection = raw.connection;
    follow(raw, src.field, windows);
    expect(raw.usage).toMatchObject({ cells: 6, edges: 17, samples: 1740, detailPages: 0 });
    expect(one.report()).toMatchObject({ workers: 1, jobs: { [op]: 3 }, geometry: 0 });
    const capture = captureRegionalWindows(windows, regionalConnectedWindowLimits, selected);
    assert(capture.kind === "Captured");
    await expect(projectRegionalCorridors(raw, capture, false)).resolves.toEqual(forward);

    // These are tampered summaries of that real report, not claims of actual
    // absent terrain. Never relabel a missing or unknown required cut as green.
    const path = connection.paths[0],
      remaining = connection.paths.slice(1);
    assert(path);
    const first = path.crossings[0];
    assert(first);
    const [step, edge, run] = first;
    const changeCuts = (crossings: typeof path.crossings) => ({
      ...raw,
      connection: { ...connection, paths: [{ ...path, crossings }, ...remaining] },
    });
    await expect(
      projectRegionalCorridors(changeCuts(path.crossings.slice(1)), capture, false),
    ).resolves.toEqual({ kind: "Unknown", reason: "MissingEvidence" });
    await expect(
      projectRegionalCorridors(changeCuts([...path.crossings, first]), capture, false),
    ).resolves.toEqual({ kind: "Unknown", reason: "InvalidSummary" });
    await expect(
      projectRegionalCorridors(
        changeCuts([[step - 1, edge, run], ...path.crossings.slice(1)]),
        capture,
        false,
      ),
    ).resolves.toEqual({ kind: "Unknown", reason: "InvalidSummary" });
    await expect(
      projectRegionalCorridors(
        {
          ...raw,
          edges: raw.edges.map((row, index) =>
            index !== edge
              ? row
              : {
                  ...row,
                  runs: row.runs.map((probe, i) =>
                    i !== run ? probe : { ...probe, status: "Unknown", gradePermille: null },
                  ),
                },
          ),
        },
        capture,
        false,
      ),
    ).resolves.toEqual({ kind: "Unknown", reason: "MissingEvidence" });
    expect(src.world.head()).toBe(snapshot.head);
    expect(src.world.read()).toBe(snapshot.view);
    expect(cold.captureRootCheckpoint()).toEqual(src.before);
    console.info(
      "Far corridor suggestion audit",
      JSON.stringify({
        sampleCells: raw.usage.cells,
        edges: raw.usage.edges,
        samples: raw.usage.samples,
        alternatives: forward.alternatives.map(({ cells, sampledLengthMm, peakGradePermille }) => ({
          cells,
          sampledLengthMm,
          peakGradePermille,
        })),
      }),
    );
  } finally {
    workers.pool.dispose();
    one.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 90_000);

it("does not connect the opposite banks of a genuine retained wet channel without an authorized crossing", async () => {
  const size = 25,
    samples: SiteSample[] = [];
  for (let i = 0; i < size; i++)
    for (const [x, z] of [
      [0, i],
      [size - 1, i],
      [i, 0],
      [i, size - 1],
    ] as const)
      if (x !== discoverySide && ((x > 0 && x < size - 1) || (z > 0 && z < size - 1)))
        samples.push({ at: [x, z], layer: "water", value: 0 });
  const src = await published("held-out-wet", 809253, {
    size,
    // 25 × 4.25 m has an exact whole-mm centred survey origin.
    cellSize: 4.25,
    relief: 0.75,
    vegetation: 0.17,
    style: { hue: 65, period: 0.43, richness: 0.6 },
    samples,
    items: [],
    links: [],
    courses: [],
    lakes: 0,
    rivers: 0,
    features: [{ id: "meltwater", kind: "river" }],
  });
  const stream = src.field.ports.find(
    ({ feature, y, out }) => feature === "meltwater" && y === 0 && out[1] !== 0,
  );
  assert(stream?.kind === "river");
  const far = Math.floor((stream.out[1] * 1_000_003) / discoverySide);
  const west: Cell = [0, far],
    east: Cell = [1, far];
  const wet = [{ min: [0, far], end: [2, far + 2] }] as const;
  const workers = companionWorkerTransport(1, () => {});
  const telemetry = new Telemetry("test.connected-wet-scout", false),
    span = telemetry.start("retained-wet-control");
  const services = {
    pool: { prepareAfterAdmission: workers.pool },
    telemetry,
    trace: telemetry.inject(span),
  };
  try {
    const cross = await scoutPortableRegionalWindows(
      src.world,
      src.kit,
      wet,
      regionalConnectedWindowLimits,
      policy([west, east], 1),
      services,
      stop,
    );
    assert(
      cross.kind === "TerrainReconnaissance" && cross.connection,
      JSON.stringify(cross).slice(0, 180),
    );
    expect(cross.connection).toMatchObject({
      kind: "NoConnectedSamples",
      reason: "Disconnected",
      paths: [],
    });
    expect(cross.connection.usage).toMatchObject({
      wet: 38,
      dry: 986,
      stationNodes: 1024,
      gradeLinks: 0,
    });
    await expect(
      suggestPortableRegionalCorridors(
        src.world,
        src.kit,
        wet,
        regionalConnectedWindowLimits,
        policy([east, west], 1),
        services,
        stop,
      ),
    ).resolves.toEqual({
      kind: "NoCorridorSuggestions",
      reason: "Disconnected",
      ends: [east, west],
    });
    const along: Cell = [0, far + 1];
    const dry = await scoutPortableRegionalWindows(
      src.world,
      src.kit,
      wet,
      regionalConnectedWindowLimits,
      policy([west, along], 1),
      services,
      stop,
    );
    assert(
      dry.kind === "TerrainReconnaissance" && dry.connection?.kind === "ConnectedSamples",
      JSON.stringify(dry).slice(0, 180),
    );
    expect(follow(dry, src.field, wet)).toHaveLength(1);
    expect(dry.connection.usage.wet).toBe(cross.connection.usage.wet);
    expect(workers.report()).toMatchObject({ workers: 1, geometry: 0 });
    expect(src.world.captureRootCheckpoint()).toEqual(src.before);
  } finally {
    workers.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 60_000);
