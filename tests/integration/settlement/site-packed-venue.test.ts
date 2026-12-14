import { altered } from "./site-source";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  solveSite,
  verifySite,
  type Cell,
  type SiteGeometry,
  type SitePlan,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  foothillSitePack,
  installSiteProviders,
  packedVenueSitePack,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  venueSitePack,
  type SiteRecord,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { excursion, front, route } from "./site-footpath";
import { examine } from "./venue-mesh";
import { fingerprint } from "./wet-rim";

const signal = new AbortController().signal;
type Item = SiteSketch["items"][number];
/** Two independent quantities. An unbroken wet cut separates the doorway
 * from the lamp. Tree density uses its own gross land parcel, never the room. */
function field(
  step: number,
  trees: number,
  work: Pick<Item, "amount" | "coverage" | "region">,
  transpose = false,
  seat = false,
): SiteSketch {
  const at = (x: number, z: number): Cell => (transpose ? [z, x] : [x, z]);
  const area = (36 * step * step) / 10000;
  return {
    size: 20,
    cellSize: step,
    style: { period: 0.42, hue: 68, richness: 0.35 },
    relief: 1.5,
    vegetation: 0.63,
    rivers: 0,
    lakes: 0,
    samples: Array.from({ length: 20 }, (_, z) => ({ at: at(8, z), layer: "water", value: 1 })),
    items: [
      { id: "start", form: "lamp", pin: at(2, 11) },
      { id: "school", form: "hall", pin: at(14, 11) },
      { id: "writers", form: "work", ...work },
      ...(seat ? [{ id: "operator", form: "seat" as const, pin: at(13, 11) }] : []),
      {
        id: "copse",
        form: "tree",
        region: [0, 0, 5, 5],
        density: [(trees - 0.1) / area, (trees + 0.1) / area],
      },
    ],
    links: [
      { kind: "connect", from: "start", to: "school", distance: 1 },
      { kind: "servedBy", from: "school", to: "writers" },
      ...(seat ? [{ kind: "servedBy" as const, from: "writers", to: "operator" }] : []),
    ],
  };
}

async function publish(
  seed: number,
  input: SiteSketch,
  profile = packedVenueSitePack,
  maxWork = 180000,
  ecology = true,
) {
  const links = ecology ? [profile, foothillSitePack] : [profile];
  const kit = await installSiteProviders(links);
  const root = {
    world: parseDurableId("test:gallery", ""),
    timeline: parseDurableId("test:earth", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const trials: { count: number; result: string }[] = [];
  const host = await installedWorldGeneration({}, [
    siteLayoutCapability(kit, (request, signal) => {
      const answer = solveSite(request, { signal, stock: kit.stock, maxWork });
      const count = request.populations?.find((g) => g.role === "writers")?.ids.length;
      if (!count) throw Error("Lost writer population");
      trials.push({ count, result: answer.kind === "Witness" ? answer.kind : answer.reason });
      return Promise.resolve(answer);
    }),
  ]);
  const journal = new WorldJournal(root);
  const result = await host.handle(journal, canonicalJson(siteDraft(root, input)), signal);
  expect(trials.length).toBeLessThanOrEqual(32);
  return { root, kit, links, journal, result, trials, host };
}

async function reopen(run: Awaited<ReturnType<typeof publish>>) {
  const { root, kit, links, journal, result } = run;
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  expect(journal.batches(undefined, 2)).toHaveLength(1);
  const preview = await restoreSite(journal, undefined, kit);
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const reader = await installSiteProviders([...links].reverse());
  expect(reader.metadata.lock).toBe(root.catalog);
  const record = await restoreSite(cold, undefined, reader);
  expect(record).toEqual(preview);
  const [land] = cold.read().byType("site:Surface", undefined, 2);
  if (!land) throw Error("Missing ecosystem");
  expect(cold.read().asset(land.id)?.recipe).toMatchObject({
    provider: links.length === 2 ? "habitat:basin" : "site:build.surface",
    catalog: root.catalog,
    dependencyFingerprint: result.outcome.hash,
    ...(kit.packedFloors && {
      construction: { siteSource: { ir: { catalog: root.catalog, op: "World.Generate" } } },
    }),
  });
  const body = record.plan.placed.find((p) => p.pavedEntry);
  const writers = record.request.populations?.find((g) => g.role === "writers");
  if (!body || !writers) throw Error("Lost joint coverage");
  const nested = record.plan.placed.filter((p) => p.bay?.owner === body.id);
  expect(nested).toHaveLength(2 * writers.ids.length);
  expect(record.edges).toHaveLength(nested.length);
  for (const id of writers.ids) {
    const target = nested.find((p) => p.id === id);
    expect(target?.form).toBe("table");
    expect(record.edges).toContainEqual({
      from: "site:" + body.id,
      to: "site:" + id,
      relation: "site:servedBy",
    });
    expect(nested.find((p) => p.id === target?.joint?.peer)?.joint?.peer).toBe(id);
  }
  const recipe = cold.read().asset(land.id)?.recipe.construction as SiteRecord;
  return { cold, reader, ...record, body, writers, preview, source: recipe.siteSource };
}

/** Project the physical indexed stream, not the planner's slot list or
 * even the mesher's reported bounds. Each counted stock has a rectangular top.
 * An edge touching a grid line without entering the next cell adds nothing. */
function observed(mesh: SiteGeometry, plan: SitePlan, owners: readonly string[]) {
  const cells = new Set<number>();
  const grid = (v: number) => v / plan.cellSize + plan.size / 2;
  for (const owner of owners) {
    let left = Infinity,
      back = Infinity,
      right = -Infinity,
      front = -Infinity;
    for (const b of mesh.batches)
      for (const p of b.parts) {
        if (p.owner !== owner) continue;
        for (let k = 3 * p.firstFace; k < 3 * (p.firstFace + p.faceCount); k++) {
          const i = 3 * Number(b.indices[k]),
            x = grid(Number(b.positions[i])),
            z = grid(Number(b.positions[i + 2]));
          left = Math.min(left, x);
          right = Math.max(right, x);
          back = Math.min(back, z);
          front = Math.max(front, z);
        }
      }
    if (!(left < right && back < front)) throw Error("Missing materialized member");
    for (let x = Math.floor(left); x < Math.ceil(right); x++)
      for (let z = Math.floor(back); z < Math.ceil(front); z++) cells.add(z * plan.size + x);
  }
  return cells;
}

const four = field(4, 4, { amount: [4, 4], coverage: [0.01, 0.01] }, true);
it.each([
  { seed: 93507, input: four, count: 4, area: 4, trees: 4 },
  {
    seed: 803321,
    input: field(3.25, 3, { amount: [3, 3], coverage: [3 / 400, 3 / 400] }, true),
    count: 3,
    area: 3,
    trees: 3,
  },
  // A seat pin pulls the desk partly across a grid boundary. A unique
  // raw anchor count still cannot measure this one-body, two-cell case.
  {
    seed: 270182,
    input: field(2, 3, { amount: [1, 1], coverage: [2 / 400, 2 / 400] }, false, true),
    count: 1,
    area: 2,
    trees: 3,
  },
])(
  "reopens distinct occupied floor and independent tree density over a real deck, seed $seed",
  async ({ seed, input, count, area, trees }) => {
    const run = await publish(seed, input);
    const { request, plan, reader, body, writers, preview } = await reopen(run);
    expect(writers.ids).toHaveLength(count);
    expect(writers.occupied).toEqual([area, area]);
    expect(request.populations?.find((g) => g.role === "copse")?.ids).toHaveLength(trees);
    // Changing a different population's occupancy must still be rejected;
    // the measured exception cannot weaken normal terrain arithmetic.
    const wrong = {
      ...request,
      populations:
        request.populations?.map((g) =>
          g.role === "copse" ? { ...g, occupied: [0, trees - 1] as const } : g,
        ) ?? [],
    };
    expect(verifySite(wrong, plan, reader.stock)).toBe(false);
    const origin = plan.placed.find((p) => p.id === "start");
    if (!origin) throw Error("Missing approach");
    const start = front(origin),
      road = route(plan, start, front(body));
    expect(road.some(([x, z]) => plan.tiles[z * plan.size + x]?.bridge)).toBe(true);
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, reader.stock);
      const warm = buildSiteGeometry(preview.plan, detail, 0, plan.size, undefined, run.kit.stock);
      expect(fingerprint(mesh)).toBe(fingerprint(warm));
      expect(examine(mesh, plan, body).gap).toBeLessThan(1e-5);
      expect(
        mesh.batches.some((b) => b.parts.some((p) => !p.owner && p.part.endsWith(":bole"))),
      ).toBe(true);
      const cells = observed(mesh, plan, writers.ids);
      expect(cells.size).toBe(area);
      if (detail === "far") continue;
      const physical = await readSiteSurfaces(mesh, plan, signal);
      if (!physical) throw Error("No contacts");
      const ticks = await excursion(
        plan,
        physical,
        signal,
        start,
        0.08,
        ({ move, point, pose }) => {
          const marks = [start, ...road, body.at].map(point);
          marks.slice(1).forEach(move);
          expect(pose().support).toBe("site:" + body.id);
          marks.reverse().slice(1).forEach(move);
        },
      );
      expect(ticks).toBeGreaterThan(400);
    }
  },
  35000,
);

it("replays the nominal reader but refuses its duplicate cell as evidence for the new one", async () => {
  const archive = await publish(93507, four, venueSitePack);
  const old = await reopen(archive);
  const packed = await installSiteProviders([packedVenueSitePack, foothillSitePack]);
  expect(packed.metadata.lock).not.toBe(archive.root.catalog);
  await expect(restoreSite(old.cold, undefined, packed)).rejects.toThrow(
    "Unsupported site edition",
  );
  const mesh = buildSiteGeometry(old.plan, "near", 0, 20, undefined, old.reader.stock);
  const n = observed(mesh, old.plan, old.writers.ids).size;
  expect(old.writers.occupied).toEqual([4, 4]);
  expect(n).toBe(3);
  expect(verifySite(old.request, old.plan, packed.stock)).toBe(false);
  for (const coverage of [undefined, [3 / 400, 3 / 400] as const]) {
    const next = await reopen(
      await publish(93507, field(4, 4, { amount: [4, 4], ...(coverage && { coverage }) }, true)),
    );
    expect(next.plan).toEqual(old.plan);
    expect(next.writers.occupied).toEqual(coverage ? [3, 3] : undefined);
  }
  // Exercise 105 different pairs against this same independent indexed
  // measurement. Neither bound may be silently replaced with desk count.
  for (let lo = 0; lo <= 13; lo++)
    for (let hi = lo; hi <= 13; hi++) {
      const r = {
        ...old.request,
        populations:
          old.request.populations?.map((g) =>
            g.role === "writers" ? { ...g, occupied: [lo, hi] as const } : g,
          ) ?? [],
      };
      expect(verifySite(r, old.plan, packed.stock)).toBe(lo <= n && hi >= n);
    }
}, 35000);

it("retries an optional seat count and leaves impossible or exhausted branches unpublished", async () => {
  const slot = field(2, 3, { amount: [1, 2], region: [10, 13, 10, 13], coverage: [1, 1] }, true);
  const run = await publish(270183, slot, packedVenueSitePack, 80000);
  const accepted = await reopen(run);
  expect(run.trials[0]).toEqual({ count: 2, result: "SearchExhausted" });
  expect(run.trials.at(-1)).toEqual({ count: 1, result: "Witness" });
  expect(accepted.writers.ids).toHaveLength(1);
  const centre = field(2, 3, { amount: [1, 1], region: [14, 11, 14, 11], coverage: [1, 1] });
  for (const [blocked, reason] of [
    [await publish(270182, centre, packedVenueSitePack, 80000), "SearchExhausted"],
    [await publish(93507, four, packedVenueSitePack, 1), "BudgetExceeded"],
  ] as const) {
    expect(blocked.result).toMatchObject({ kind: "Unresolved", reason });
    expect(blocked.trials.length).toBeGreaterThan(0);
    expect(blocked.journal.head().revision).toBe(0);
    expect(blocked.journal.batches(undefined, 2)).toEqual([]);
  }
}, 35000);

it("keeps the original ground quantity even when a wider replacement still fits", async () => {
  const run = await publish(93507, four, packedVenueSitePack, 180000, false);
  const witness = await reopen(run);
  const modified = {
    ...witness.request,
    populations:
      witness.request.populations?.map((g) =>
        g.role === "writers" ? { ...g, occupied: [3, 4] as const } : g,
      ) ?? [],
  };
  expect(verifySite(modified, witness.plan, witness.reader.stock)).toBe(true);
  const checkpoint = run.journal.captureRootCheckpoint();
  const peer = await reopen(
    await publish(
      93507,
      field(4, 4, { amount: [4, 4], coverage: [3 / 400, 4 / 400] }, true),
      packedVenueSitePack,
      180000,
      false,
    ),
  );
  const source = peer.source;
  if (!source) throw Error("No independent ticket");
  const changes: ((r: SiteRecord) => SiteRecord)[] = [
    (record) => ({ ...record, request: modified }),
    (record) => ({ ...record, siteSource: source }),
    ({ request, edges, decisions, plan }) => ({ request, edges, decisions, plan }),
  ];
  for (const change of changes) {
    const stale = WorldJournal.recover(run.root, await altered(checkpoint, change));
    await expect(restoreSite(stale, undefined, witness.reader)).rejects.toThrow("Unsupported");
  }
  // A later command cannot retain the old surface while silently discarding the quantities.
  const second = { ...siteDraft(run.root, four), commandId: "test:late", expectedRevision: 1 };
  expect(await run.host.handle(run.journal, canonicalJson(second), signal)).toMatchObject({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(run.journal.head().revision).toBe(1);
  expect(run.journal.batches(undefined, 2)).toEqual(checkpoint.batches);
  expect(run.trials).toHaveLength(1);
  await expect(installSiteProviders([{ ...packedVenueSitePack }])).rejects.toThrow(
    "Measured floor coverage",
  );
}, 25000);
