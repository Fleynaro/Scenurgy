import { describe, expect, it } from "vitest";
import {
  GenerationGateway,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { solveSite, type SiteRequest, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  checkDistricts,
  planSiteFrontier,
  populateDistricts,
  type FrontageZone,
} from "@scenurgy/settlement-pack/frontier";
import {
  siteDraft,
  siteAuthority,
  siteGeneration,
  installSiteProviders,
  installedSite,
  regionalSitePack,
  feederSitePack,
  habitatSitePack,
  restoreSite,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { packetHash, siteReply } from "../../../apps/client/compute/site/packet";

const street: FrontageZone = {
  id: "west",
  type: "site:Shelter",
  min: [-64, -8],
  end: [-2, 15],
  count: [2, 4],
  floors: [2, 3],
};
const far: FrontageZone = {
  ...street,
  id: "far",
  type: "site:House",
  min: [1_000_002, -8],
  end: [1_000_064, 15],
  style: { period: 0.96, richness: 0.75, hue: 271 },
};
const sketch: SiteSketch = {
  size: 15,
  cellSize: 3.8,
  style: { hue: 70, period: 0.33, richness: 0.73 },
  rivers: 0,
  lakes: 0,
  relief: 1.4,
  vegetation: 0.46,
  links: [],
  samples: [],
  courses: [
    {
      id: "toHarbour",
      layer: "road",
      vertices: [
        [0, 2],
        [14, 2],
      ],
    },
  ],
  items: [{ id: "marker", form: "lamp", pin: [7, 12] }],
  frontages: [street, far],
};
function setup(kit: SiteInstallation, s: SiteSketch = sketch) {
  const root = {
    world: parseDurableId("world:regional", ""),
    timeline: parseDurableId("branch:local", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(127),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const draft = siteDraft(root, s);
  return { root, journal: new WorldJournal(root), draft };
}
async function operate(kit: SiteInstallation, request: SiteRequest, signal: AbortSignal) {
  const telemetry = new Telemetry("test.regional", false),
    span = telemetry.start("plan");
  const packet = new TextEncoder().encode(
    canonicalJson({ op: "plan", request, catalog: kit.metadata.lock }),
  ).buffer;
  const result = await executeSiteWork(
    {
      kind: "site.work",
      version: 1,
      packet,
      hash: await packetHash(packet),
      trace: telemetry.inject(span),
    },
    telemetry,
    signal,
    kit,
  );
  return siteReply(structuredClone(result.output.value));
}

describe("regional frontage obligations inside a real World action", () => {
  it("commits separate signed recipes via production work and verifies them after cold replay", async () => {
    const kit = await installSiteProviders([regionalSitePack]);
    const { root, journal, draft } = setup(kit);
    expect(draft.scope.min).toEqual([-64 * 3.8, -64, -8 * 3.8]);
    expect(draft.scope.max).toEqual([far.end[0] * 3.8, 256, 15 * 3.8]);
    const host = await siteGeneration(journal, (r, s) => operate(kit, r, s), { installation: kit });
    const result = await host.handle(canonicalJson(draft), new AbortController().signal);
    expect(result.kind, canonicalJson(result).slice(0, 440)).toBe("Committed");
    const record = await restoreSite(journal, undefined, kit);
    const { request, plan } = record;
    expect(request.frontages).toEqual(sketch.frontages);
    expect(plan.tiles).toHaveLength(225);
    expect(plan.placed.map((p) => p.id)).toEqual(["marker"]);
    expect(plan.placed[0]?.at).toEqual([7, 12]);
    expect(record.decisions).toHaveLength(1);
    const plots = plan.districts;
    if (!plots) throw Error("no frontage");
    for (const zone of [street, far]) {
      const entries = plots.filter((p) => p.zone === zone.id);
      expect(entries.length).toBeGreaterThanOrEqual(2);
      expect(entries.length).toBeLessThanOrEqual(4);
      for (const { item, front } of entries) {
        expect(item.floors).toBeGreaterThanOrEqual(2);
        expect(item.floors).toBeLessThanOrEqual(3);
        expect(item.style).toEqual(zone.style ?? sketch.style);
        expect(front[0]).toBeGreaterThanOrEqual(zone.min[0]);
        expect(front[0]).toBeLessThan(zone.end[0]);
        expect(item.id.startsWith("frontage:" + zone.id + ":")).toBe(true);
        if (zone === far) expect(item.form).toBe("house");
      }
    }
    const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
    expect(await restoreSite(cold, undefined, kit)).toEqual(record);
    expect(journal.head().revision).toBe(1);
    expect(checkDistricts(request, plan, await installedSite())).toBe(false);
    expect(checkDistricts(request, { ...plan, districts: [] }, kit)).toBe(false);
  });
  it("does not turn unrequested details or an incomplete local worker witness into a commitment", async () => {
    const kit = await installSiteProviders([regionalSitePack]);
    for (const withZones of [true, false]) {
      const { journal, draft } = setup(kit, withZones ? sketch : { ...sketch, frontages: [] });
      let served = 0;
      const host = await siteGeneration(
        journal,
        (r) => {
          const base = solveSite(r, { stock: kit.stock });
          expect(base.kind).toBe("Witness");
          served++;
          return Promise.resolve(
            withZones || base.kind !== "Witness"
              ? base
              : { ...base, plan: { ...base.plan, districts: [] } },
          );
        },
        { installation: kit },
      );
      expect((await host.handle(canonicalJson(draft), new AbortController().signal)).kind).toBe(
        "Unresolved",
      );
      expect(served).toBeGreaterThan(0);
      expect(journal.head().revision).toBe(0);
    }
  });
  it("refuses contradictory boxes, blocked boundaries, unsupported types and impossible levels atomically", async () => {
    const kit = await installSiteProviders([regionalSitePack]);
    const variants: SiteSketch[] = [
      { ...sketch, frontages: [street, { ...street, id: "overlap" }] },
      { ...sketch, frontages: [{ ...street, end: [3, 10] }] },
      { ...sketch, frontages: [{ ...street, type: "site:UnknownThing" }] },
      { ...sketch, frontages: [{ ...street, floors: [11, 12], type: "site:House" }] },
      { ...sketch, frontages: [{ ...street, min: [-64, 50], end: [-2, 61] }] },
      { ...sketch, frontages: [{ ...street, min: [-64.02, -1] }] },
      { ...sketch, courses: [] },
      { ...sketch, limits: [{ form: "shelter", max: 1 }] },
    ];
    for (const variant of variants) {
      const { journal, draft } = setup(kit, variant);
      const host = await siteGeneration(journal, undefined, { installation: kit });
      const outcome = await host.handle(canonicalJson(draft), new AbortController().signal);
      expect(outcome.kind).toBe("Unresolved");
      expect(journal.head().revision).toBe(0);
    }
  });
});

it("keeps ordinary density, placements and byte-exact local terrain independent of signed sparse order and calls", async () => {
  const kit = await installSiteProviders([regionalSitePack]);
  async function create(frontages: readonly FrontageZone[], reverse = false) {
    const { journal, draft } = setup(kit, {
      ...sketch,
      items: [{ id: "light", form: "lamp", amount: [2, 2], density: [5, 8] }],
      frontages,
    });
    const command = reverse ? { ...draft, constraints: [...draft.constraints].reverse() } : draft;
    const host = await siteGeneration(journal, undefined, { installation: kit });
    const result = await host.handle(canonicalJson(command), new AbortController().signal);
    expect(result.kind).toBe("Committed");
    return restoreSite(journal, undefined, kit);
  }
  const ordinary = await create([]);
  const signed = await create([street, far]);
  const reordered = await create([far, street], true);
  const { districts, ...local } = signed.plan;
  expect(districts?.length).toBeGreaterThanOrEqual(4);
  expect(local.placed).toHaveLength(2);
  expect(canonicalJson(local)).toBe(canonicalJson(ordinary.plan));
  expect(canonicalJson(signed.plan)).toBe(canonicalJson(reordered.plan));
  expect(signed.decisions).toEqual(ordinary.decisions);
  expect(ordinary.plan).not.toHaveProperty("districts");
});

it("requires the separately installed grant, exact scope and closed references even with a valid charter lock", async () => {
  const kit = await installSiteProviders([regionalSitePack]);
  const { root, journal, draft } = setup(kit);
  const denial = new GenerationGateway(kit.metadata, siteAuthority(root));
  await expect(denial.admit(canonicalJson(draft))).rejects.toThrow();
  const historical = await installedSite();
  expect(siteAuthority(root, historical).scope).toEqual(siteAuthority(root).scope);
  const nominal = await installSiteProviders([{ ...regionalSitePack }]);
  expect(nominal.metadata.lock).toBe(root.catalog);
  expect(siteAuthority(root, nominal).scope).toEqual(siteAuthority(root).scope);
  const host = await siteGeneration(journal, undefined, { installation: kit });
  let serial = 0;
  for (const command of [
    { ...draft, scope: { ...draft.scope, max: [draft.scope.max[0] + 1, 256, draft.scope.max[2]] } },
    { ...draft, constraints: draft.constraints.filter((c) => c.id !== "frontage0") },
    { ...draft, constraints: draft.constraints.filter((c) => c.id !== "surveySide") },
  ]) {
    expect(
      (
        await host.handle(
          canonicalJson({ ...command, commandId: "site:invalid" + String(++serial) }),
          new AbortController().signal,
        )
      ).kind,
    ).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
  }
});

it("keeps measured habitat independent from the placement charter under both installation orders", async () => {
  const kit = await installSiteProviders([habitatSitePack, regionalSitePack]);
  const reverse = await installSiteProviders([regionalSitePack, habitatSitePack]);
  const habitat = await installSiteProviders([habitatSitePack]);
  expect(kit.metadata.lock).toBe(reverse.metadata.lock);
  expect(kit.metadata.lock).not.toBe(habitat.metadata.lock);
  expect(kit.stock.landscape?.provider).toBe("habitat:basin");
  expect(habitat.regional).toBeUndefined();
  const { root, journal, draft } = setup(kit);
  const host = await siteGeneration(journal, (r, s) => operate(reverse, r, s), {
    installation: kit,
  });
  expect((await host.handle(canonicalJson(draft), new AbortController().signal)).kind).toBe(
    "Committed",
  );
  const record = await restoreSite(
    WorldJournal.recover(root, journal.captureRootCheckpoint()),
    undefined,
    reverse,
  );
  const local = solveSite(record.request, { stock: habitat.stock });
  if (local.kind !== "Witness") throw Error(local.detail);
  const { districts, ...original } = record.plan;
  expect(districts?.length).toBeGreaterThanOrEqual(4);
  expect(canonicalJson(original)).toBe(canonicalJson(local.plan));
  expect(checkDistricts(record.request, record.plan, reverse)).toBe(true);
  expect(checkDistricts(record.request, record.plan, habitat)).toBe(false);
});

const spine: SiteSketch = {
  ...sketch,
  courses: [
    {
      id: "spine",
      layer: "road",
      vertices: [
        [4, 7],
        [10, 7],
      ],
    },
  ],
  frontages: [street, far],
};

async function emit(kit: SiteInstallation, sketch: SiteSketch, worker = false) {
  const { root, journal, draft } = setup(kit, sketch);
  const host = await siteGeneration(journal, worker ? (r, s) => operate(kit, r, s) : undefined, {
    installation: kit,
  });
  const result = await host.handle(canonicalJson(draft), new AbortController().signal);
  return { root, journal, result };
}
it("routes from a real local course to missing dry outlets, preserving world roles and signed grades", async () => {
  const kit = await installSiteProviders([regionalSitePack, feederSitePack]);
  const { root, journal, result } = await emit(kit, spine, true);
  expect(result.kind, canonicalJson(result).slice(0, 440)).toBe("Committed");
  const record = await restoreSite(journal, undefined, kit);
  const { plan, request } = record;
  const base = solveSite(request, { stock: kit.stock });
  if (base.kind !== "Witness") throw Error("Missing original field");
  const routes = plan.feeders;
  expect(routes).toHaveLength(2);
  if (!routes) throw Error("missing inferred approaches");
  const changed = new Set(routes.flatMap((r) => r.cells.slice(1)));
  for (const [i, t] of plan.tiles.entries()) {
    const previous = base.plan.tiles[i];
    expect(t).toEqual(
      changed.has(i) ? { ...previous, road: true, rock: 0, vegetation: 0 } : previous,
    );
  }
  expect(plan.placed).toEqual(base.plan.placed);
  expect(plan.placed.map((p) => p.id)).toEqual(["marker"]);
  expect(plan.districts?.some((p) => p.front[0] > 1_000_002)).toBe(true);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error("No measured access");
  for (const r of routes) {
    expect(plan.districts?.some((d) => d.port === r.port)).toBe(true);
    const anchor = r.cells[0];
    if (anchor === undefined) throw Error("No public root");
    expect(anchor).toBeGreaterThanOrEqual(7 * 15 + 4);
    expect(anchor).toBeLessThanOrEqual(7 * 15 + 10);
    for (const [i, j] of r.cells.entries()) {
      const t = plan.tiles[j];
      expect(t).toMatchObject({ road: true, bridge: false, water: false });
      if (i) {
        const a = r.cells[i - 1] ?? -1;
        expect(
          Math.abs((j % 15) - (a % 15)) + Math.abs(Math.floor(j / 15) - Math.floor(a / 15)),
        ).toBe(1);
      }
    }
  }
  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  expect(await restoreSite(cold, undefined, kit)).toEqual(record);
});

it("derives four dry approaches from a relationship, without a painted road or a supplied bearing", async () => {
  const kit = await installSiteProviders([feederSitePack, regionalSitePack, habitatSitePack]);
  const input: SiteSketch = {
    ...spine,
    size: 19,
    relief: 0.8,
    samples: [],
    courses: [],
    items: [
      { id: "shop", form: "house", pin: [5, 7] },
      { id: "inn", form: "house", pin: [12, 12] },
    ],
    links: [{ from: "shop", to: "inn", kind: "connect", distance: 1 }],
    frontages: [
      { id: "w", type: "site:Shelter", min: [-48, 0], end: [0, 19], count: [1, 2] },
      { id: "e", type: "site:Shelter", min: [19, 0], end: [67, 19], count: [1, 2] },
      { id: "n", type: "site:Shelter", min: [0, -48], end: [19, 0], count: [1, 2] },
      { id: "s", type: "site:Shelter", min: [0, 19], end: [19, 67], count: [1, 2] },
    ],
  };
  const a = await emit(kit, input, true);
  expect(a.result.kind, canonicalJson(a.result).slice(0, 440)).toBe("Committed");
  const { plan, request } = await restoreSite(a.journal, undefined, kit);
  expect(request.samples).toEqual([]);
  expect(plan.feeders).toHaveLength(4);
  expect(new Set(plan.districts?.map((p) => p.zone))).toEqual(new Set(["n", "e", "s", "w"]));
  const b = await emit(kit, { ...input, frontages: [...(input.frontages ?? [])].reverse() });
  expect(b.result.kind).toBe("Committed");
  expect(canonicalJson((await restoreSite(b.journal, undefined, kit)).plan)).toBe(
    canonicalJson(plan),
  );
});

it("does not reinterpret an already feasible street, grant a copied edition, or spend on a retained extension", async () => {
  const ordinary = await installSiteProviders([regionalSitePack]);
  const kit = await installSiteProviders([regionalSitePack, feederSitePack]);
  const copy = await installSiteProviders([regionalSitePack, { ...feederSitePack }]);
  expect(kit.metadata.lock).not.toBe(ordinary.metadata.lock);
  expect(copy.metadata.lock).toBe(kit.metadata.lock);
  expect(copy.feeders).toBeUndefined();
  await expect(installSiteProviders([feederSitePack])).rejects.toThrow(/authority/);
  const [a, b] = [await emit(ordinary, sketch), await emit(kit, sketch, true)];
  const original = await restoreSite(a.journal, undefined, ordinary);
  const admitted = await restoreSite(b.journal, undefined, kit);
  expect(admitted.plan.feeders).toBeUndefined();
  expect(canonicalJson(admitted.plan)).toBe(canonicalJson(original.plan));
  for (const denied of [ordinary, copy]) {
    const run = await emit(denied, spine, true);
    expect(run.result.kind).toBe("Unresolved");
    expect(run.journal.head().revision).toBe(0);
  }
  const opened = await emit(kit, spine);
  const { request, plan } = await restoreSite(opened.journal, undefined, kit);
  expect(checkDistricts(request, plan, copy)).toBe(false);
  expect(checkDistricts(request, plan, ordinary)).toBe(false);
  const { feeders, ...bare } = plan;
  expect(feeders).toHaveLength(2);
  expect(checkDistricts(request, bare, copy)).toBe(false);
  expect(checkDistricts(request, bare, ordinary)).toBe(false);
  const base = solveSite(request, { stock: kit.stock });
  expect(
    populateDistricts(request, base, kit, { signal: new AbortController().signal, retained: true }),
  ).toMatchObject({ kind: "Unresolved" });
  const cancelled = new AbortController();
  cancelled.abort();
  expect(() =>
    populateDistricts(request, base, kit, { signal: cancelled.signal, retained: false }),
  ).toThrow();
});

it("will not lay a new road over a reservation, dry ban, rock, occupied plot, flooded or missing approach", async () => {
  const kit = await installSiteProviders([regionalSitePack, feederSitePack]);
  const openings = Array.from({ length: 15 }, (_, z) => ({
    layer: "road" as const,
    value: 0,
    at: [14, z] as const,
  })).filter((s) => s.at[1] !== 7);
  const frontages = [street, far];
  for (const input of [
    { ...spine, courses: [] },
    { ...spine, samples: [...openings, { layer: "road", value: 0, at: [14, 7] }] },
    { ...spine, samples: [...openings, { layer: "exclude", value: 1, at: [13, 7] }] },
    { ...spine, samples: [...openings, { layer: "rock", value: 0.85, at: [13, 7] }] },
    { ...spine, samples: [...openings, { layer: "water", value: 1, at: [14, 7] }] },
    { ...spine, samples: openings, items: [{ id: "occupied", form: "lamp", pin: [13, 7] }] },
    {
      ...spine,
      samples: [
        ...openings,
        { layer: "height", value: 1, at: [14, 7] },
        { layer: "height", value: 0, at: [13, 7] },
      ],
      relief: 6,
    },
  ] satisfies SiteSketch[]) {
    const run = await emit(kit, { ...input, frontages }, true);
    expect(run.result.kind, JSON.stringify(input.samples.at(-1))).toBe("Unresolved");
    expect(run.journal.head().revision).toBe(0);
  }
  const { journal } = await emit(
    kit,
    { ...spine, samples: [...openings, { layer: "exclude", value: 1, at: [12, 7] }] },
    true,
  );
  const { plan } = await restoreSite(journal, undefined, kit);
  expect(plan.tiles[7 * 15 + 12]).toMatchObject({ excluded: true, road: false });
  expect(plan.tiles[7 * 15 + 14]).toMatchObject({ road: true, water: false, bridge: false });
});

it("does not accept a truncated, detached, renamed or stale dry route as evidence for an outlet", async () => {
  const kit = await installSiteProviders([regionalSitePack, feederSitePack]);
  const { journal } = await emit(kit, spine);
  const { plan, request } = await restoreSite(journal, undefined, kit);
  const { feeders, ...bare } = plan;
  const arm = feeders?.[0],
    other = feeders?.[1];
  if (!arm || !other) throw Error("missing source arm");
  const root = arm.cells[0],
    last = arm.cells.at(-1);
  if (root === undefined || last === undefined) throw Error("incomplete arm");
  const edited = [
    bare,
    { ...plan, feeders: [arm] },
    { ...plan, feeders: [arm, arm] },
    { ...plan, feeders: [{ ...arm, port: other.port }, other] },
    { ...plan, feeders: [{ ...arm, cells: [root, last] }, other] },
    { ...plan, feeders: [{ ...arm, cells: arm.cells.slice(1) }, other] },
    { ...plan, feeders: [{ ...arm, cells: [...arm.cells, last] }, other] },
    { ...plan, feeders: [{ ...arm, cells: [0, ...arm.cells] }, other] },
    { ...plan, tiles: plan.tiles.map((t, i) => (i === arm.cells[1] ? { ...t, road: false } : t)) },
    { ...plan, tiles: plan.tiles.map((t, i) => (i === last ? { ...t, y: 99 } : t)) },
  ];
  for (const rejected of edited) {
    expect(checkDistricts(request, rejected, kit)).toBe(false);
    expect(planSiteFrontier(request, rejected, kit.stock, kit).kind).toBe("Unresolved");
    const attempt = setup(kit, spine);
    const op = await siteGeneration(
      attempt.journal,
      () => Promise.resolve({ kind: "Witness", plan: rejected, work: 1 }),
      { installation: kit },
    );
    expect((await op.handle(canonicalJson(attempt.draft), new AbortController().signal)).kind).toBe(
      "Unresolved",
    );
    expect(attempt.journal.head().revision).toBe(0);
  }
});
