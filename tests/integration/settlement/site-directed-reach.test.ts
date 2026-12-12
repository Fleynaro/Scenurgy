import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  observeRiverSpans,
  solveSite,
  verifySite,
  type Cell,
  type SiteRequest,
  type SiteSketch,
  type SiteSample,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  siteGeneration,
  siteDraft,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import type { CourseReader } from "@scenurgy/settlement-pack/specialists/course";

import { planSite } from "../../../apps/client/compute/site";
import { session, packs } from "./promenade-session";
import { altered } from "./site-source";

const cohorts = [
  { seed: 1427690357, pitch: 2.61, reverse: false },
  { seed: 830916719, pitch: 3.77, reverse: true },
] as const;
interface Cohort {
  readonly seed: number;
  readonly pitch: number;
  readonly reverse: boolean;
}

const signal = new AbortController().signal;
/** @param sample - Different seed, pitch, axis and authored path direction.
 * @returns Two legal, non-overlapping crossings on one stream. The cheaper
 * route is near both endpoints, but the traveller can require the far one. */
function example({ pitch, reverse }: Cohort) {
  const n = 23,
    xy = (x: number, z: number): Cell => (reverse ? [z, x] : [x, z]);
  const samples: SiteSample[] = [];
  for (let i = 0; i < n; i++) {
    for (const x of [10, 12]) samples.push({ at: xy(x, i), layer: "water", value: 0 });
    if (i !== 5 && i !== 16) samples.push({ at: xy(11, i), layer: "road", value: 0 });
  }
  const far = [xy(4, 5), xy(4, 16), xy(8, 16), xy(14, 16), xy(18, 16), xy(18, 5)];
  const road = (id: string, vertices: Cell[]) => ({ id, layer: "road" as const, vertices });
  const input: SiteSketch = {
    size: n,
    cellSize: pitch,
    style: { period: 0.32, richness: 0.68, hue: 197 },
    relief: 0.68,
    vegetation: 0.15,
    rivers: 0,
    lakes: 0,
    samples,
    zones: [{ id: "wide", vertices: [xy(10, 4), xy(13, 4), xy(13, 18), xy(10, 18)] }],
    features: [{ id: "silt", kind: "river" }],
    decks: ["aurora", "moss"].map((id) => ({ id, river: "silt", zones: ["wide"] })),
    items: [
      { id: "plaza", form: "rest", pin: xy(3, 5) },
      { id: "orchard", form: "waterSource", pin: xy(19, 5) },
    ],
    courses: [
      road("loop", reverse ? [...far].reverse() : far),
      road("short", [xy(4, 5), xy(18, 5)]),
    ],
    links: [{ from: "plaza", to: "orchard", kind: "connect", via: "aurora", distance: 1 }],
  };
  const along = { course: "loop", first: reverse ? 3 : 2, last: reverse ? 2 : 3 };
  const directed: SiteSketch = {
    ...input,
    links: input.links.map((l) => (l.kind === "connect" ? { ...l, along } : l)),
  };
  const tight = (row: number): SiteSketch => ({
    ...directed,
    zones: [
      ...(directed.zones ?? []),
      {
        id: "focus",
        vertices: [xy(10, row), xy(13, row), xy(13, row + 1), xy(10, row + 1)],
      },
    ],
    decks:
      directed.decks?.map((d) => (d.id === "aurora" ? { ...d, zones: ["wide", "focus"] } : d)) ??
      [],
  });
  return { input, directed, tight, xy };
}
/** @param plan - Fully generated plain plan. @returns The alternative
 * nomination on exactly the same tiles and placements, for comparison ONLY.
 * Neither the operation nor the physics reader receives this observation. */
function swap(plan: SitePlan) {
  const [a, b] = plan.crossings ?? [];
  if (!a || !b) throw Error("Lost alternatives");
  return {
    ...plan,
    crossings: [
      { ...a, start: b.start, end: b.end },
      { ...b, start: a.start, end: a.end },
    ],
  };
}
/** @param sample - Recorded survey. @returns Its enrolled World header, real stock and alternative declarations. */
async function setup(sample: Cohort) {
  const kit = await installSiteProviders(packs);
  const head = {
    world: parseDurableId("walk:broad", ""),
    timeline: parseDurableId("walk:curve", ""),
    seed: parseWorldSeed(sample.seed),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
    catalog: kit.metadata.lock,
  };
  return { head, kit, ...example(sample) };
}

type Source = Awaited<ReturnType<typeof setup>>;
/** @param r - Either original or disposable solve input. @param key - Crossing id. @returns Its station mask. */
const pick = (r: SiteRequest, key = "aurora") =>
  r.crossings?.find((c) => c.id === key)?.allowedCells;
/** @param source - Authoritative delivery context. @param input - Drawn requirements.
 * @param kind - Use local or actual worker placement, or omit the directed demand.
 * @returns Cold observations. No pre-admission native lease is kept alive for the reader. */
async function issue(
  { head, kit }: Source,
  input: SiteSketch,
  kind: "local" | "worker" | "ordinary",
) {
  const writer = new WorldJournal(head);
  const message = canonicalJson(siteDraft(head, input));
  const calls: SiteRequest[] = [];
  const motion: number[] = [];
  const wet: Cell[][] = [];
  const measured: SiteRequest[] = [];
  const challenges = new Set<string>();
  const trace =
    (reader: CourseReader): CourseReader =>
    async (job, signal) => {
      expect(challenges.has(job.challenge)).toBe(false);
      challenges.add(job.challenge);
      const lease = await reader(job, signal);
      if (!lease) return;
      let ticks = 0;
      const visited: Cell[] = [];
      const { size, cellSize } = job.plan;
      measured.push(job.request);
      return {
        ...lease,
        move(a) {
          ticks++;
          const pose = lease.move(a);
          if (pose) {
            // Read real metre coordinates, not the proposed route or span.
            // Each ordinary leg ends on a station centre. The tolerance is
            // sub-millimetre relative to the pitch of both surveys.
            const x = pose.centre[0] / cellSize + (size - 1) / 2;
            const z = pose.centre[2] / cellSize + (size - 1) / 2;
            const u = Math.round(x),
              v = Math.round(z);
            if (Math.hypot(x - u, z - v) < 1e-5 && job.plan.tiles[v * size + u]?.water)
              visited.push([u, v]);
          }
          return pose;
        },
        dispose() {
          lease.dispose();
          motion.push(ticks);
          wet.push(visited);
        },
      };
    };
  await session(async (read, worker, t) => {
    const span = t.start("site.directed.solve");
    let ok = false;
    try {
      const host = await siteGeneration(
        writer,
        kind === "local"
          ? undefined
          : (r, stop, obs) => {
              calls.push(r);
              return planSite(worker.pool, r, t, t.inject(span), stop, obs, head.catalog);
            },
        { installation: kit, ...(kind !== "ordinary" && { course: trace(read) }) },
      );
      const outcome = await host.handle(message, signal);
      if (outcome.kind !== "Committed") throw Error(canonicalJson(outcome));
      ok = true;
    } finally {
      t.finish(span, ok ? "ok" : "error");
    }
  });
  const saved = writer.captureRootCheckpoint();
  const cold = WorldJournal.recover(head, structuredClone(saved));
  const fresh = await installSiteProviders([...packs].reverse());
  let record: Awaited<ReturnType<typeof restoreSite>> | undefined;
  if (kind === "ordinary") {
    record = await restoreSite(cold, undefined, fresh);
    expect(motion).toHaveLength(0);
  } else {
    await expect(restoreSite(cold, undefined, fresh)).rejects.toThrow();
    const out: { record?: Awaited<ReturnType<typeof restoreSite>> } = {};
    await session(async (read) => {
      out.record = await restoreSite(cold, undefined, fresh, { read: trace(read), signal });
    });
    record = out.record;
    expect(challenges.size).toBe(2);
    expect(motion).toHaveLength(2);
    expect(motion[0]).toBeGreaterThan(0);
    expect(motion[0]).toBe(motion[1]);
  }
  if (!record) throw Error("No physical readback");
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  if (kind !== "ordinary") expect(measured).toEqual([record.request, record.request]);
  return { ...record, saved, calls, wet };
}
it.each(cohorts)(
  "binds the exact detour under identical competing deck masks for $seed",
  async (sample) => {
    const state = await setup(sample),
      { input, directed, tight, xy, kit } = state;
    const ordinary = await issue(state, input, "ordinary");
    const expected = swap(ordinary.plan);
    expect(pick(ordinary.request)).toHaveLength(42);
    expect(pick(ordinary.request)).toEqual(pick(ordinary.request, "moss"));
    expect(ordinary.calls).toEqual([ordinary.request]);
    expect(verifySite(ordinary.request, expected, kit.stock)).toBe(true);
    expect(observeRiverSpans(ordinary.request, ordinary.plan)?.get("aurora")?.channel).toEqual(
      xy(11, 5),
    );
    const narrow = await issue(state, tight(16), "local");
    expect(pick(narrow.request)).toHaveLength(3);
    expect(narrow.plan).toEqual(expected);
    const chosen = await issue(state, directed, "worker");
    expect(chosen.plan).toEqual(expected);
    expect(chosen.wet).toEqual([[xy(11, 16)], [xy(11, 16)]]);
    expect(narrow.wet).toEqual(chosen.wet);
    expect(chosen.request).toEqual(ordinary.request);
    expect(chosen.calls).toEqual([narrow.request]);
    const spans = observeRiverSpans(chosen.request, chosen.plan);
    expect(spans?.get("aurora")).toMatchObject({ channel: xy(11, 16), routes: 1 });
    expect(spans?.get("moss")?.channel).toEqual(xy(11, 5));
    // Even this sufficient tight subdomain cannot stand in for the original
    // broader grants in a resealed construction under the unchanged receipt.
    const changed = await altered(chosen.saved, (old) => ({ ...old, request: narrow.request }));
    let leases = 0;
    await expect(
      restoreSite(WorldJournal.recover(state.head, changed), undefined, kit, {
        signal,
        read: () => {
          leases++;
          return Promise.resolve(undefined);
        },
      }),
    ).rejects.toMatchObject({ reason: "Unsupported" });
    expect(leases).toBe(0);
  },
  40000,
);

it("does not accept the cheaper sibling from a solver ignoring the detour, or widen disjoint territories", async () => {
  const { head, kit, directed, tight } = await setup(cohorts[0]);
  for (const sketch of [directed, tight(5)]) {
    const writer = new WorldJournal(head),
      old = writer.snapshot();
    let calls = 0,
      leases = 0;
    const host = await siteGeneration(
      writer,
      (domain) => {
        calls++;
        const all = pick(domain, "moss");
        if (!all || !domain.crossings) throw Error("Lost original territory");
        const broad = {
          ...domain,
          crossings: domain.crossings.map((d) => ({ ...d, allowedCells: all })),
        };
        const result = solveSite(broad, { stock: kit.stock });
        if (result.kind !== "Witness") throw Error("No competing span");
        expect(verifySite(broad, result.plan, kit.stock)).toBe(true);
        expect(observeRiverSpans(broad, result.plan)?.get("aurora")?.channel).toEqual([11, 5]);
        return Promise.resolve(result);
      },
      {
        installation: kit,
        course: () => {
          leases++;
          return Promise.resolve(undefined);
        },
      },
    );
    const outcome = await host.handle(canonicalJson(siteDraft(head, sketch)), signal);
    expect(outcome).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(calls > 0).toBe(sketch === directed);
    expect(leases).toBe(0);
    expect(writer.read()).toBe(old.view);
    expect(writer.head()).toEqual(old.head);
    expect(writer.batches(undefined, 1)).toHaveLength(0);
  }
}, 20000);

it("keeps both possible dry bearings when a longer directed road bends repeatedly on either bank", async () => {
  const sample = { seed: 173018491, pitch: 2.97, reverse: false } as const;
  const state = await setup(sample);
  const { directed } = state;
  const wide = {
    id: "banks",
    vertices: [
      [3, 3],
      [20, 3],
      [20, 18],
      [3, 18],
    ] as const,
  };
  const along = { course: "loop", first: 1, last: 8 };
  const bent: SiteSketch = {
    ...directed,
    zones: [...(directed.zones ?? []), wide],
    features: [{ id: "silt", kind: "river", zones: ["wide"] }],
    decks: ["aurora", "moss"].map((id) => ({ id, river: "silt", zones: ["banks"] })),
    links: directed.links.map((l) => (l.kind === "connect" ? { ...l, along } : l)),
    courses:
      directed.courses?.map((c) =>
        c.id !== "loop"
          ? c
          : {
              ...c,
              vertices: [
                [4, 5],
                [4, 13],
                [7, 13],
                [7, 16],
                [8, 16],
                [14, 16],
                [15, 16],
                [15, 10],
                [18, 10],
                [18, 5],
              ],
            },
      ) ?? [],
  };
  const result = await issue(state, bent, "local");
  expect(result.wet).toEqual([[[11, 16]], [[11, 16]]]);
  expect(pick(result.request)).toEqual(pick(result.request, "moss"));
}, 30000);

/** @param points - Consecutive axis-aligned controls inside the selected slice.
 * @returns All stations in *any* possible dry-to-dry span in this fixture.
 * Enumerate every endpoint pair, with no assumption about the number of
 * intervening wet stations. This is deliberately not the triple algorithm. */
function oracle(points: readonly Cell[]) {
  const first = points[0];
  if (!first) throw Error("Empty reference line");
  const cells = [first];
  for (const [u, v] of points.slice(1)) {
    const previous = cells.at(-1);
    if (!previous) throw Error("Missing reference vertex");
    const [x, z] = previous;
    if (x !== u && z !== v) throw Error("Only cardinal reference edges");
    const count = Math.abs(x - u) + Math.abs(z - v);
    for (let k = 1; k <= count; k++)
      cells.push([x + k * Math.sign(u - x), z + k * Math.sign(v - z)]);
  }
  const union = new Set<number>();
  for (const [i, [x, z]] of cells.entries())
    for (let j = i + 2; j < cells.length; j++) {
      const last = cells[j];
      if (!last) throw Error("Missing reference endpoint");
      const [u, v] = last;
      if ((x !== u && z !== v) || Math.abs(x - u) + Math.abs(z - v) !== j - i) continue;
      const span = cells.slice(i, j + 1);
      if (span.every(([a, b]) => a >= 5 && a < 19 && b >= 6 && b < 18))
        for (const [a, b] of span) union.add(b * 23 + a);
    }
  return [...union].sort((a, b) => a - b);
}

it("preserves every admissible straight span across all 72 ordered intervals of a clipped switchback", async () => {
  const { head, kit, directed } = await setup(cohorts[0]);
  // Two parallel runs a single step apart, a one-step turn, split collinear
  // edges and portions outside the grant. Neither reversal nor a shortcut
  // between parallel runs can create another dry-to-dry segment here.
  const points: Cell[] = [
    [3, 8],
    [9, 8],
    [15, 8],
    [15, 9],
    [6, 9],
    [6, 17],
    [18, 17],
    [18, 13],
    [20, 13],
  ];
  for (let from = 0; from < points.length; from++)
    for (let to = 0; to < points.length; to++) {
      if (from === to) continue;
      const run = points.slice(Math.min(from, to), Math.max(from, to) + 1);
      const expected = oracle(from < to ? run : run.reverse());
      const along = { course: "loop", first: from, last: to };
      const drawing: SiteSketch = {
        ...directed,
        samples: [],
        courses: [{ id: "loop", layer: "road", vertices: points }],
        zones: [
          {
            id: "wide",
            vertices: [
              [5, 6],
              [19, 6],
              [19, 18],
              [5, 18],
            ],
          },
        ],
        links: directed.links.map((l) => (l.kind === "connect" ? { ...l, along } : l)),
      };
      const writer = new WorldJournal(head),
        domains: SiteRequest[] = [];
      const host = await siteGeneration(
        writer,
        (domain) => {
          domains.push(domain);
          return Promise.resolve({
            kind: "Unresolved",
            reason: "BudgetExceeded",
            detail: "Inspect only the outward domain",
          });
        },
        {
          installation: kit,
          course: () => {
            throw Error("No concrete proposal exists");
          },
        },
      );
      const result = await host.handle(canonicalJson(siteDraft(head, drawing)), signal);
      expect(result).toMatchObject({
        kind: "Unresolved",
        reason: expected.length ? "BudgetExceeded" : "RejectedAssignment",
      });
      expect(domains.length > 0).toBe(expected.length > 0);
      for (const domain of domains) {
        expect(pick(domain)).toEqual(expected);
        expect(pick(domain, "moss")).toHaveLength(14 * 12);
      }
    }
}, 40000);
