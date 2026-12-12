import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  districtSitePack,
  installSiteProviders,
  installedSite,
  siteDraft,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { expect, it } from "vitest";
import {
  buildSiteGeometry,
  siteSurfaceBehavior,
  observeRiverSpans,
  solveSite,
  verifySite,
} from "@scenurgy/settlement-pack";
import type { SiteSketch, SiteRequest, SitePlan } from "@scenurgy/settlement-pack";

const size = 21;
const region = (lo: number, hi: number) =>
  Array.from({ length: size * size }, (_, i) => i).filter(
    (i) =>
      i % size >= lo && i % size <= hi && Math.floor(i / size) >= lo && Math.floor(i / size) <= hi,
  );
const bank = region(4, 16);
const base: SiteRequest = {
  size,
  cellSize: 3,
  seed: 714,
  relief: 5,
  vegetation: 0.4,
  style: { period: 0.4, richness: 0.5, hue: 28 },
  rivers: 1,
  lakes: 0,
  features: [{ id: "named", kind: "river", allowedCells: bank, crossing: true }],
  samples: [],
  items: [],
  links: [],
};
const solve = (r: SiteRequest): SitePlan => {
  const result = solveSite(r);
  if (result.kind !== "Witness")
    throw Error(String(r.seed) + ": " + result.reason + ": " + result.detail);
  expect(verifySite(r, result.plan)).toBe(true);
  return result.plan;
};

it("binds independent meanders to the same bounded polygon and measures a transverse crossing on each seed", () => {
  const layouts = new Set<string>();
  for (let seed = 0; seed < 64; seed++) {
    const request = { ...base, seed };
    const plan = solve(request);
    const span = observeRiverSpans(request, plan)?.get("named");
    if (!span) throw Error("No measured crossing");
    const stations = span.stations.map(([x, z]) => z * size + x);
    expect(plan.rivers[0]).toContainEqual(span.channel);
    expect(stations.every((i) => bank.includes(i) && plan.tiles[i]?.road)).toBe(true);
    expect(stations.length).toBeGreaterThan(2);
    expect(stations.map((i) => plan.tiles[i]?.water)).toEqual(
      stations.map((_, i) => i > 0 && i < stations.length - 1),
    );
    expect(stations.slice(1, -1).every((i) => plan.tiles[i]?.bridge)).toBe(true);
    layouts.add(stations.join(","));
    if (seed < 4) expect(solve(request)).toEqual(plan);
  }
  expect(layouts.size).toBeGreaterThan(15);
});

it("rejects a real crossing on the wrong water body, loss of a bearing, and an out-of-scope deck", () => {
  const r = { ...base, rivers: 2 };
  const plan = solve(r);
  const span = observeRiverSpans(r, plan)?.get("named");
  if (!span) throw Error("No measured crossing");
  const [x, z] = span.channel;
  expect(verifySite(r, { ...plan, rivers: [...plan.rivers].reverse() })).toBe(false);
  const dry = span.stations[0];
  if (!dry) throw Error("No first bearing");
  expect(
    verifySite(r, {
      ...plan,
      tiles: plan.tiles.map((t, i) => (i === dry[1] * size + dry[0] ? { ...t, road: false } : t)),
    }),
  ).toBe(false);
  expect(
    verifySite(
      {
        ...r,
        features: [{ id: "named", kind: "river", crossing: true, allowedCells: [z * size + x] }],
      },
      plan,
    ),
  ).toBe(false);
  const none = { ...r, features: [{ id: "named", kind: "river" as const }] };
  const unbridged = solve(none);
  expect(verifySite(r, unbridged)).toBe(false);
});

it("rejects an impossible span and hostile mask data before accepting any plan", () => {
  for (const allowedCells of [
    [],
    [1, 1],
    [2, 1],
    [-1],
    [1.1],
    [size * size],
    [0, 1],
    [size + 1],
    [size + 1, size + 2],
  ]) {
    const request: SiteRequest = {
      ...base,
      features: [{ id: "boundary", kind: "river", crossing: true, allowedCells }],
    };
    expect(solveSite(request).kind).toBe("Unresolved");
  }
  expect(
    solveSite({ ...base, features: [{ id: "nameless", kind: "river", crossing: true }] }).kind,
  ).toBe("Unresolved");
  expect(
    solveSite({
      ...base,
      features: [{ id: "bogus", kind: "forest", crossing: true, allowedCells: bank }],
    }).kind,
  ).toBe("Unresolved");
  expect(
    solveSite({
      ...base,
      samples: bank.map((i) => ({ at: [i % size, Math.floor(i / size)], layer: "road", value: 0 })),
    }).kind,
  ).toBe("Unresolved");
});

it("keeps an entire generated forest and lake inside their masks and a full channel passing through a separate parcel", () => {
  const scope = region(2, 18);
  const features: SiteRequest["features"] = [
    { id: "forest", kind: "forest", area: 27, allowedCells: scope },
    { id: "basin", kind: "lake", allowedCells: bank },
    { id: "brook", kind: "river", allowedCells: region(12, 15) },
  ];
  const request = { ...base, lakes: 1, features };
  const plan = solve(request);
  const forest = plan.patches?.[0]?.cells;
  expect(forest).toHaveLength(27);
  expect(forest?.every((i) => scope.includes(i))).toBe(true);
  expect(plan.lakes[0]?.every(([x, z]) => bank.includes(z * size + x))).toBe(true);
  expect(plan.rivers[0]?.some(([x, z]) => region(12, 15).includes(z * size + x))).toBe(true);
  for (const which of features) {
    const altered = features.map((f) => (f === which ? { ...f, allowedCells: [0] } : f));
    expect(verifySite({ ...request, features: altered }, plan)).toBe(false);
  }
});

const village: SiteSketch = {
  size: 31,
  cellSize: 3,
  style: base.style,
  relief: 0.8,
  vegetation: 0.5,
  rivers: 0,
  lakes: 0,
  zones: [
    {
      id: "valley",
      vertices: [
        [1, 1],
        [30, 1],
        [30, 27],
        [24, 27],
        [24, 30],
        [1, 30],
      ],
    },
    {
      id: "reach",
      vertices: [
        [8, 7],
        [24, 7],
        [24, 23],
        [8, 23],
      ],
    },
  ],
  features: [
    { id: "brook", kind: "river", zones: ["valley", "reach"], crossing: true },
    {
      id: "grove",
      kind: "forest",
      area: 32,
      near: { feature: "brook", distance: 5 },
      zones: ["valley"],
    },
  ],
  samples: [{ at: [29, 29], layer: "rock", value: 0.6 }],
  items: [
    {
      id: "village",
      form: "shelter",
      amount: [3, 3],
      zones: ["valley"],
      terrain: [{ kind: "near", feature: "brook", distance: 6 }],
      include: ["cottage"],
    },
    { id: "cottage", form: "shelter", style: { period: 0.7, richness: 0.8, hue: 194 } },
    {
      id: "entrance",
      form: "explore",
      zones: ["valley"],
      terrain: [{ kind: "near", feature: "grove", distance: 1 }],
    },
  ],
  links: [{ from: "cottage", to: "entrance", kind: "connect", distance: 1 }],
};
const root = (lock: string, seed: number) => ({
  world: parseDurableId("composer:district", ""),
  timeline: parseDurableId("composer:main", ""),
  revision: 0,
  nextSequence: 1,
  writerEpoch: 1,
  seed: parseWorldSeed(seed),
  catalog: lock,
});

it.each([17, 51, 196])(
  "publishes a scoped population near an unpinned river, real bridge and a forest cave at seed %i",
  async (seed) => {
    const kit = await installSiteProviders([districtSitePack]);
    const head = root(kit.metadata.lock, seed),
      journal = new WorldJournal(head);
    const draft = siteDraft(head, village);
    expect(draft.constraints.some((c) => c.op === "site:at")).toBe(false);
    const command = canonicalJson(draft);
    const host = await siteGeneration(journal, undefined, { installation: kit });
    const result = await host.handle(command, new AbortController().signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
    const recovered = await restoreSite(
      cold,
      undefined,
      await installSiteProviders([districtSitePack]),
    );
    const { plan, request } = recovered;
    expect(plan.placed.find((p) => p.id === "cottage")?.style.hue).toBe(194);
    expect(request.populations?.find((p) => p.role === "village")?.ids).toHaveLength(3);
    expect(plan.placed.find((p) => p.id === "entrance")?.form).toBe("cave");
    expect(plan.patches?.find((p) => p.id === "grove")?.cells).toHaveLength(32);
    expect(plan.tiles[29 * 31 + 29]?.rock).toBe(0.6);
    const span = observeRiverSpans(request, plan)?.get("brook");
    if (!span) throw Error("Expected a real named crossing");
    expect(plan.rivers[0]).toContainEqual(span.channel);
    expect(span.stations.every(([x, z]) => x >= 8 && x < 24 && z >= 7 && z < 23)).toBe(true);
    expect(
      await (
        await siteGeneration(cold, undefined, { installation: kit })
      ).handle(command, new AbortController().signal),
    ).toMatchObject({ kind: "GenerationFinalized" });
  },
);

it("does not widen historical catalog semantics and publishes nothing for incompatible hard regions", async () => {
  const stock = await installedSite(),
    kit = await installSiteProviders([districtSitePack]);
  expect(stock.metadata.lock).not.toBe(kit.metadata.lock);
  expect(stock.metadata.packPin("district")).toBeUndefined();
  expect(kit.metadata.packPin("district")).toBeDefined();
  for (const installation of [stock, kit]) {
    const head = root(installation.metadata.lock, 81),
      journal = new WorldJournal(head);
    const host = await siteGeneration(journal, undefined, { installation });
    const draft = siteDraft(head, {
      ...village,
      items: [],
      links: [],
      zones: [
        {
          id: "north",
          vertices: [
            [1, 1],
            [10, 1],
            [10, 10],
            [1, 10],
          ],
        },
        {
          id: "south",
          vertices: [
            [3, 19],
            [10, 19],
            [10, 30],
            [3, 30],
          ],
        },
      ],
      features: [{ id: "brook", kind: "river", crossing: true, zones: ["north", "south"] }],
    });
    const response = host.handle(canonicalJson(draft), new AbortController().signal);
    if (installation === stock) await expect(response).rejects.toThrow("Unknown catalog symbol");
    else expect(await response).toMatchObject({ kind: "Unresolved" });
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 2)).toHaveLength(0);
  }
});

it.each(["near", "far"] as const)(
  "intersects actual %s surveyed triangles for a solid deck above the named channel",
  (level) => {
    const plan = solve(base);
    const span = observeRiverSpans(base, plan)?.get("named");
    if (!span) throw Error("Expected a measured deck");
    const [cellX, cellZ] = span.channel;
    const x = (cellX + 0.5 - size / 2) * plan.cellSize,
      z = (cellZ + 0.5 - size / 2) * plan.cellSize;
    // Reconstruct heights from actual indexed world-space triangles. A tag or an
    // AABB by itself is not evidence of a walkable surface over the water station.
    const mesh = buildSiteGeometry(plan, level, Math.max(0, cellZ - 1), Math.min(size, cellZ + 2));
    const decks: number[] = [],
      water: number[] = [];
    for (const batch of mesh.batches)
      for (const part of batch.parts) {
        const wet = batch.material === "water";
        if (part.owner !== null || (!wet && part.part !== "bridge-deck")) continue;
        expect(siteSurfaceBehavior(batch.material, part.part).solid).toBe(!wet);
        for (let i = part.firstFace; i < part.firstFace + part.faceCount; i++) {
          const axis = (vertex: number, d: number) =>
            batch.positions[(batch.indices[i * 3 + vertex] ?? -1) * 3 + d] ?? NaN;
          const ax = axis(0, 0),
            az = axis(0, 2),
            ux = axis(1, 0) - ax,
            uz = axis(1, 2) - az,
            vx = axis(2, 0) - ax,
            vz = axis(2, 2) - az;
          const det = ux * vz - uz * vx;
          if (Math.abs(det) < 1e-8) continue;
          const a = ((x - ax) * vz - (z - az) * vx) / det,
            b = (ux * (z - az) - uz * (x - ax)) / det;
          if (a < -1e-7 || b < -1e-7 || a + b > 1.0000001) continue;
          (wet ? water : decks).push((1 - a - b) * axis(0, 1) + a * axis(1, 1) + b * axis(2, 1));
        }
      }
    expect(Math.max(...water)).toBeCloseTo(0, 5);
    expect(Math.max(...decks)).toBeCloseTo(0.12, 5);
  },
);
