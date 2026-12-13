import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { altered } from "./site-source";
import { throughRim } from "./through-rim";
import { walkThrough } from "./through-walk";
import { expect, it } from "vitest";
import {
  inspectThrough,
  materializeThrough,
  verifySite,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  siteOrientationPack,
  portalSitePack,
  throughSitePack,
  contourSitePack,
  districtSitePack,
  siteGeneration,
  installSiteProviders,
  restoreSite,
  siteDraft,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { survey } from "./forest-work";

const q = {
  fallMm: 4170,
  gradePermille: 240,
  bowMm: 2750,
  bedMm: 1300,
  bank: "either",
} as const;
const edition = "opposed/v1";
const seed = 556159;
// One complete negative transect makes a surface-only route between
// the lights impossible. Both side demands must reach their own rim.
const input: SiteSketch = {
  size: 29,
  cellSize: 5.6,
  relief: 12,
  rivers: 0,
  lakes: 0,
  vegetation: 0.3,
  style: { period: 0.25, richness: 0.54, hue: 104 },
  items: [
    { id: "ridge", form: "through:DaylightTraverse", pin: [14, 14], facing: "south" },
    { id: "south", form: "lamp", pin: [14, 26], facing: "north" },
    { id: "alpine", form: "lamp", pin: [14, 2], facing: "south" },
  ],
  samples: Array.from({ length: 29 }, (_, x) => ({ at: [x, 14], layer: "road", value: 0 })),
  links: [
    { kind: "connect", from: "ridge", to: "south", distance: 1 },
    { kind: "connect", from: "ridge", to: "alpine", distance: 1, terminals: ["rear", "front"] },
  ],
};
const providers = [siteOrientationPack, portalSitePack, throughSitePack(q, edition)];

/** @param kit - Installed signatures, geometry caps and independent readers.
 * @returns The same ordinary World head as the cold packet harness. */
function birth(kit: SiteInstallation) {
  return {
    world: parseDurableId("survey:stand", ""),
    timeline: parseDurableId("survey:principal", ""),
    seed: parseWorldSeed(seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    catalog: kit.metadata.lock,
  };
}
it("binds two disjoint surface routes to the measured opposite ends of one cold joint", async () => {
  const run = await survey(seed, input, contourSitePack, providers);
  const role = run.plan.placed.find((p) => p.id === "ridge");
  if (!role) throw Error("Missing passage");
  const read = inspectThrough(
    role,
    materializeThrough(role, input.cellSize, run.plan.seed, 16, q, edition),
    q,
    edition,
  );
  if (read.kind !== "Measured") throw Error(JSON.stringify(read));
  const { plan, request, kit } = run;
  const at = (z: number) => z * plan.size + 14;
  expect(plan.tiles.flatMap((t, i) => (t.road ? [i] : []))).toEqual(
    [3, 4, 5, 6, 22, 23, 24, 25].map(at),
  );
  expect(request.links).toEqual(input.links);
  expect(read.grade).toBeLessThanOrEqual(q.gradePermille / 1000);
  expect(read.headroom).toBeGreaterThan(1.74);
  // Independent validation rejects both a missing physical terminal
  // and an obstructed/tilted outward stance. A valid provider description
  // and grade at the centre of the pad are not enough.
  for (const [i, change] of [
    [at(6), { road: false }],
    [at(6), { rock: 1 }],
    [at(5) + 1, { y: role.y + 0.04 }],
    [at(23) - 1, { water: true }],
  ] as const) {
    const tiles = plan.tiles.map((t, k) => (k === i ? { ...t, ...change } : t));
    expect(verifySite(request, { ...plan, tiles }, kit.stock)).toBe(false);
  }
  const named = request.links.find((l) => l.terminals);
  if (!named) throw Error("Lost written endpoints");
  const wrong = { ...request, links: [{ ...named, terminals: ["front", "front"] as const }] };
  expect(verifySite(wrong, plan, kit.stock)).toBe(false);
  // Reversing the written edge AND swapping its terminals yields the
  // same route. It cannot nevertheless replace the signed original.
  const reversed = {
    ...request,
    links: request.links.map((l) =>
      l.terminals ? { ...l, from: l.to, to: l.from, terminals: ["front", "rear"] as const } : l,
    ),
  };
  expect(verifySite(reversed, plan, kit.stock)).toBe(true);
  const saved = await altered(run.cold.captureRootCheckpoint(), (record) => ({
    ...record,
    request: reversed,
  }));
  await expect(
    restoreSite(WorldJournal.recover(birth(kit), saved), undefined, kit),
  ).rejects.toMatchObject({ reason: "Unsupported" });
  const old = await installSiteProviders([
    districtSitePack,
    contourSitePack,
    siteOrientationPack,
    portalSitePack,
    throughSitePack(q),
  ]);
  await expect(restoreSite(run.cold, undefined, old)).rejects.toThrow("Unsupported site edition");
  expect(verifySite(run.request, run.plan, run.kit.stock)).toBe(true);
  for (const detail of ["near", "far"] as const) {
    const rim = throughRim(run[detail].mesh, role, read.route);
    expect(rim.count).toBeLessThan(detail === "near" ? 1300 : 700);
    expect(rim.edges).toBeGreaterThan(12);
    expect(rim.delta).toBeLessThan(0.00002);
    expect(rim.gap).toBeGreaterThan(1.74);
  }
  // Retain an unambiguous optical station inside the final 2.4m of
  // welded landing before continuing all the way across into the road.
  const rim = read.route.at(-1);
  if (!rim) throw Error("Missing rim");
  const ticks = await walkThrough(
    run.plan,
    role,
    run.near.mesh,
    [...read.route.slice(0, -1), [0, 0, rim[2] + 1.2]],
    { front: 3, rear: 3 },
  );
  expect(run.near.bytes).toBeGreaterThan(run.far.bytes);
  expect(Math.max(...run.near.packets, ...run.far.packets)).toBeLessThanOrEqual(3 * 1024 * 1024);
  expect(ticks).toBeGreaterThan(2200);
}, 30000);

it("replays transposed axes and requires pavement only at the requested rear", async () => {
  const flipped: SiteSketch = {
    ...input,
    items: [
      { id: "ridge", form: "through:DaylightTraverse", pin: [14, 14], facing: "east" },
      { id: "alpine", form: "lamp", pin: [2, 14], facing: "east" },
    ],
    samples: [{ at: [22, 14], layer: "road", value: 0 }],
    links: [
      { kind: "connect", from: "alpine", to: "ridge", distance: 1, terminals: ["front", "rear"] },
    ],
  };
  const run = await survey(90173, flipped, contourSitePack, providers);
  const { plan } = run;
  const at = (x: number) => plan.tiles[14 * plan.size + x];
  expect(plan.placed.find((p) => p.id === "ridge")?.turn).toBe(1);
  expect(at(6)).toMatchObject({ road: true, water: false, rock: 0, vegetation: 0 });
  expect(at(22)).toMatchObject({ road: false, water: false, rock: 0, vegetation: 0 });
  expect(at(23)?.y).toBe(at(5)?.y);
  expect(verifySite(run.request, plan, run.kit.stock)).toBe(true);
}, 30000);

it("refuses a blocked, wet, co-owned or contradictory second approach before publication", async () => {
  const kit = await installSiteProviders([districtSitePack, contourSitePack, ...providers]);
  const older = await installSiteProviders([
    districtSitePack,
    contourSitePack,
    siteOrientationPack,
    portalSitePack,
    throughSitePack(q),
  ]);
  const cases: SiteSketch[] = [
    { ...input, samples: [...input.samples, { at: [14, 6], layer: "road", value: 0 }] },
    { ...input, samples: [...input.samples, { at: [14, 6], layer: "water", value: 1 }] },
    {
      ...input,
      samples: [
        ...input.samples,
        { at: [14, 5], layer: "height", value: 0.8 },
        { at: [14, 23], layer: "height", value: 0.1 },
      ],
    },
    // A lamp one station beyond the leased approach may not use that
    // same station as its own door, even if both requests ask for road.
    { ...input, items: input.items.map((p) => (p.id === "alpine" ? { ...p, pin: [14, 5] } : p)) },
    { ...input, items: [...input.items, { id: "intrusion", form: "lamp", pin: [14, 6] }] },
    { ...input, links: [{ kind: "connect", from: "ridge", to: "alpine", distance: 1 }] },
    {
      ...input,
      links: [
        { kind: "connect", from: "ridge", to: "alpine", distance: 1, terminals: ["rear", "rear"] },
      ],
    },
  ];
  for (const attempt of [...cases, input]) {
    const installation = attempt === input ? older : kit;
    const head = birth(installation),
      journal = new WorldJournal(head);
    const before = journal.head();
    const host = await siteGeneration(journal, undefined, { installation });
    const result = await host.handle(
      canonicalJson(siteDraft(head, attempt)),
      new AbortController().signal,
    );
    if (result.kind !== "Unresolved") throw Error("Unexpected surface commit");
    expect(["SearchExhausted", "RejectedAssignment"]).toContain(result.reason);
    expect(journal.head()).toEqual(before);
  }
}, 30000);
