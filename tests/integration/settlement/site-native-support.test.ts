import { assert, expect, it } from "vitest";
import {
  author,
  canonicalHash,
  canonicalJson,
  freezeData,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  solveSite,
  stockExtents,
  type SiteStockFrame,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";

const fixture = {
  size: 12,
  cellSize: 2,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  links: [],
  samples: [],
  items: [],
  style: { period: 0.28, richness: 0.38, hue: 28 },
} as const;

/** @param bearing - Whether each exact native deck surface supplies physical contact.
 * @param native - Only the new installed contact opts into native evidence.
 * @param halfWidth - Optional measured wall extent inside the existing reservation.
 * @param record - Optional count of actual native slot observations, not bounds-only builds.
 * @param height - Optional actual floor datum of a physical delivery phase.
 * @returns An independent rectangular room with an actual roof, rear wall and threshold. */
function workshop(
  bearing: (detail: "near" | "far", frontage: boolean) => boolean | undefined,
  native = true,
  halfWidth?: number,
  record?: (connected: boolean, tier: "near" | "far") => void,
  height?: (connected: boolean) => number,
): SiteProviderPack {
  return {
    namespace: "workshop",
    version: native ? "1.1.0" : "1.0.0",
    symbols: [
      { kind: "type", id: "workshop:Hut", label: "Field hut", parents: ["site:Shelter"] },
      { kind: "provider", id: "workshop:shell", label: "Timber shell", outputs: ["workshop:Hut"] },
    ],
    contacts: [
      {
        parent: "site:Shelter",
        dependency: "site:Storage",
        interior: {
          surface: "deck",
          margin: 0.18,
          aisle: 0.8,
          headroom: 2.12,
          ...(native && { bearing: "native-floor/v1" }),
        },
      },
    ],
    recipes: [
      {
        version: "1",
        provider: "workshop:shell",
        type: "workshop:Hut",
        form: "workshop:hut",
        services: ["site:Shelter"],
        width: 5,
        depth: 3,
        floors: 1,
        maxFloors: 1,
        water: false,
        entrance: false,
        useApproach: false,
        build(s, _role, width, depth, _seed, frontage = false) {
          if (s.mesh.observeSlots) record?.(frontage, s.mesh.detail);
          const x = halfWidth ?? width / 2 - 0.48,
            z = depth / 2 - 0.36,
            y = height?.(frontage) ?? 0.31;
          s.mesh.face(
            s.owner,
            "deck",
            "wood",
            0x906e45,
            [
              [-x, y, -z],
              [-x, y, z],
              [x, y, z],
              [x, y, -z],
            ],
            undefined,
            undefined,
            undefined,
            { kind: "transmissive", transmittance: 0.28 },
            bearing(s.mesh.detail, frontage),
          );
          s.face(
            "roof",
            "wood",
            0x684a2a,
            [-x, 2.95, -z],
            [-x, 2.95, z],
            [x, 2.95, z],
            [x, 2.95, -z],
          );
          s.face("rear", "wood", 0x765638, [-x, y, -z], [-x, 2.95, -z], [x, 2.95, -z], [x, y, -z]);
        },
        verify(_role, geometry) {
          const parts = geometry.batches.flatMap((batch) => batch.parts);
          return ["deck", "roof", "rear"].every((part) => parts.some((row) => row.part === part));
        },
      },
    ],
  };
}

/** @param s - New independent fixture outlet, built in its own assignment frame. */
function crate(s: SiteStockFrame) {
  const x = 0.41,
    z = 0.27,
    top = 0.56;
  s.face("base", "wood", 0x595c3e, [-x, 0, z], [-x, 0, -z], [x, 0, -z], [x, 0, z]);
  s.face("top", "wood", 0x81865a, [-x, top, -z], [-x, top, z], [x, top, z], [x, top, -z]);
  s.face("front", "wood", 0x687344, [-x, 0, z], [x, 0, z], [x, top, z], [-x, top, z]);
  s.face("back", "wood", 0x5f6d3c, [-x, 0, -z], [-x, top, -z], [x, top, -z], [x, 0, -z]);
  s.face("left", "wood", 0x627141, [-x, 0, -z], [-x, 0, z], [-x, top, z], [-x, top, -z]);
  s.face("right", "wood", 0x657548, [x, 0, -z], [x, top, -z], [x, top, z], [x, 0, z]);
}
const goods: SiteProviderPack = {
  namespace: "goods",
  version: "1.0.0",
  symbols: [
    { kind: "type", id: "goods:Coffer", label: "Field coffer", parents: ["site:Storage"] },
    { kind: "provider", id: "goods:joinery", label: "Coffer joinery", outputs: ["goods:Coffer"] },
  ],
  recipes: [
    {
      version: "1",
      provider: "goods:joinery",
      type: "goods:Coffer",
      form: "goods:coffer",
      services: ["site:Storage"],
      width: 1,
      depth: 1,
      floors: 1,
      maxFloors: 1,
      water: false,
      entrance: false,
      useApproach: false,
      build: crate,
      verify(_role, geometry) {
        return geometry.batches.flatMap((batch) => batch.parts).length === 6;
      },
    },
  ],
};

/** @param initial - Room supplier with the existing independently installed vocabulary.
 * @returns Two providers for the same exact shape type; the lower-ranked one has real bearing. */
function addSupportedAlternative(initial: SiteProviderPack): SiteProviderPack {
  const secondary = workshop(() => true).recipes[0];
  if (!secondary) throw Error("Missing independent physical stock");
  return {
    ...initial,
    version: "1.2.0",
    symbols: [
      ...initial.symbols,
      {
        kind: "provider",
        id: "workshop:zBearing",
        label: "Alternative bearing shell",
        outputs: ["workshop:Hut"],
      },
    ],
    recipes: [
      ...initial.recipes,
      { ...secondary, provider: "workshop:zBearing", form: "workshop:zHut" },
    ],
  };
}

/** @param floor - Support annotation emitted by the independent host.
 * @param native - Whether that pack revision requests a native support verifier.
 * @param alternatives - Allow an alternative exact supplier on the same role type.
 * @returns Fresh ordinary coordinator and worker result; no prior imported facts. */
async function generate(
  floor: Parameters<typeof workshop>[0],
  native = true,
  alternatives = false,
) {
  const initial = workshop(floor, native);
  const packs = [alternatives ? addSupportedAlternative(initial) : initial, goods];
  return stage(packs);
}

/** @param packs - Both exact endpoints; a same-type physical alternative
 * remains available through the original service selection path.
 * @returns One ordinary public generation and the observed trial count. */
async function stage(packs: SiteProviderPack[]) {
  const host = await installSiteProviders(packs);
  const worker = await installSiteProviders([...packs].reverse());
  const root = {
    world: parseDurableId("test:floor-bearing", ""),
    timeline: parseDurableId("test:root", ""),
    seed: parseWorldSeed(78419),
    catalog: host.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const signal = new AbortController().signal;
  const journal = new WorldJournal(root);
  const telemetry = new Telemetry("test.floor-bearing", false);
  const span = telemetry.start("test.floor-bearing");
  const trace = telemetry.inject(span);
  const wire = transport(telemetry, worker);
  try {
    const original = journal.snapshot();
    const raw = siteDraft(root, fixture);
    const command = {
      ...raw,
      entities: [
        { id: "hall", type: "workshop:Hut", reuse: "new" },
        { id: "coffer", type: "goods:Coffer", reuse: "new" },
      ],
      constraints: [
        ...raw.constraints,
        author.require("bearing", "site:servedBy", author.ref("hall"), author.ref("coffer")),
      ],
    };
    const operation = await siteGeneration(
      journal,
      (r, stop, observed) => planSite(wire.pool, r, telemetry, trace, stop, observed, root.catalog),
      { installation: host },
    );
    const result = await operation.handle(canonicalJson(command), signal);
    expect(wire.sent.length).toBeGreaterThan(0);
    expect(wire.detached()).toBe(true);
    return { result, root, journal, original, packs, host, trials: wire.sent.length };
  } finally {
    wire.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}

it("retains an exact tangent, reopens a blocked supplier, and never infers a missing native surface", async () => {
  // With 2 m stations and 80 cm clear aisle, a centre offset by 50 cm
  // overlaps the aisle. The nearest other inset is 1.5 m from the centre.
  // The shortest half-depth of the coffer is 27 cm; wall margin is 18 cm.
  const tight = 1.5 + 0.27 + 0.18;
  const sampled = (width: number, observed = true) => {
    const pack = workshop(
      (level) => (level === "near" || observed ? true : undefined),
      true,
      width,
    );
    return {
      ...pack,
      version: "1.3.0",
      contacts: (pack.contacts ?? []).map((c) => ({
        ...c,
        ...(c.interior && { interior: { ...c.interior, sampling: "quarter-inset/v1" as const } }),
      })),
    };
  };
  const edge = await stage([sampled(tight), goods]);
  expect(edge.result).toMatchObject({ kind: "Committed" });
  const exact = await restoreSite(edge.journal, undefined, edge.host);
  expect(exact.plan.placed.find((p) => p.id === "coffer")?.interiorInset).toBe(true);
  const thin = sampled(tight - 0.001);
  const blocked = await stage([thin, goods]);
  expect(blocked.result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(blocked.journal.read()).toBe(blocked.original.view);
  // Rotate both measured roles, not just the street. The receiving local
  // envelope must be identical at every translation; the gap is not an
  // excuse to reject every other supplier serving this pair of roles.
  const { request } = exact;
  const baseline = request.items.map((p) =>
    stockExtents(p, request.cellSize, request.seed, undefined, edge.host.stock),
  );
  expect(baseline.every(Boolean)).toBe(true);
  for (const facing of [0, 1, 2, 3] as const)
    for (const side of [1, 3] as const) {
      const pinned = {
        ...request,
        items: request.items.map((p): typeof p =>
          p.id === "hall"
            ? { ...p, pin: [4 + facing, side + 3], facing }
            : { ...p, facing: ((facing + side) % 4) as typeof facing },
        ),
      };
      const fit = solveSite(pinned, { stock: edge.host.stock });
      expect(fit.kind).toBe("Witness");
      if (fit.kind !== "Witness") throw Error("Expected a real tangent station");
      expect(fit.plan.placed.find((p) => p.id === "coffer")).toMatchObject({
        bay: { owner: "hall" },
        interiorInset: true,
        turn: (facing + side) % 4,
      });
      expect(
        pinned.items.map((role) => {
          const placed = fit.plan.placed.find((p) => p.id === role.id);
          if (!placed) throw Error("Missing measured role");
          return stockExtents(placed, pinned.cellSize, pinned.seed, undefined, edge.host.stock);
        }),
      ).toEqual(baseline);
      const refusal = solveSite(pinned, { stock: blocked.host.stock });
      expect(refusal).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
      if (refusal.kind === "Unresolved") expect(refusal.detail).toContain("floor aisle");
    }
  const missing = await stage([sampled(tight - 0.001, false), goods]);
  expect(missing.result).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  const alternative = await stage([addSupportedAlternative(thin), goods]);
  expect(alternative.result).toMatchObject({ kind: "Committed" });
  expect(alternative.trials).toBe(2);
  expect(alternative.journal.read().asset(parseDurableId("site:hall", ""))?.recipe.provider).toBe(
    "workshop:zBearing",
  );
}, 15000);

it("does not give optical-only deck faces bearing authority for a separately enrolled coffer", async () => {
  const valid = await generate(() => true);
  expect(valid.result).toMatchObject({ kind: "Committed" });
  const archive = valid.journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(valid.root, structuredClone(archive));
  const receiver = await installSiteProviders(valid.packs);
  const retained = await restoreSite(cold, undefined, receiver);
  const native = retained.plan.placed.find(({ id }) => id === "coffer");
  const shell = retained.plan.placed.find(({ id }) => id === "hall");
  if (!native || !shell) throw Error("Unbound local supplier");
  expect(native.bay?.owner).toBe(shell.id);
  for (const lod of ["near", "far"] as const) {
    const geometry = buildSiteGeometry(
      retained.plan,
      lod,
      0,
      retained.plan.size,
      undefined,
      receiver.stock,
    );
    const measured = geometry.owners.find(({ id }) => id === native.id)?.bounds;
    expect(measured?.min[1]).toBeCloseTo(shell.y + 0.31, 5);
    expect(measured?.max[1]).toBeCloseTo(shell.y + 0.31 + 0.56, 5);
  }
  expect(cold.captureRootCheckpoint()).toEqual(archive);

  // Simulate an identically pinned receiver whose actual native contact
  // projection regressed at one detail. A well-formed matching event prefix
  // and unchanged visible geometry still cannot replace physical readback.
  const regressed = await installSiteProviders([workshop((lod) => lod === "near"), goods]);
  expect(regressed.metadata.lock).toBe(receiver.metadata.lock);
  await expect(restoreSite(cold, undefined, regressed)).rejects.toThrow("Invalid site survey");
  expect(cold.captureRootCheckpoint()).toEqual(archive);
  const legacy = await generate(() => undefined, false);
  expect(legacy.result).toMatchObject({ kind: "Committed" });
  expect(legacy.root.catalog).not.toBe(valid.root.catalog);
  for (const [reason, proof] of [
    ["RejectedAssignment", (level: "near" | "far") => level === "near"],
    ["IncompleteContext", (level: "near" | "far") => (level === "near" ? true : undefined)],
    ["RejectedAssignment", (level: "near" | "far") => level === "far"],
  ] as const) {
    const lost = await generate(proof);
    expect(lost.result).toMatchObject({ kind: "Unresolved", reason });
    expect(lost.journal.head()).toBe(lost.original.head);
    expect(lost.journal.read()).toBe(lost.original.view);
    expect(lost.journal.batches(undefined, 2)).toEqual([]);
    expect(lost.journal.commandReceipts(undefined, 2)).toEqual([]);
  }
}, 15000);

it("reopens an unbound supplier choice after physical refusal without a partial World", async () => {
  const result = await generate((lod) => lod === "near", true, true);
  expect(result.result).toMatchObject({ kind: "Committed" });
  expect(result.trials).toBe(2);
  expect(result.journal.batches(undefined, 2)).toHaveLength(1);
  expect(result.journal.commandReceipts(undefined, 2)).toHaveLength(1);
  expect(result.journal.read().asset(parseDurableId("site:hall", ""))?.recipe.provider).toBe(
    "workshop:zBearing",
  );
  expect(result.journal.read().asset(parseDurableId("site:coffer", ""))?.recipe.provider).toBe(
    "goods:joinery",
  );
}, 15000);

/** Count actual geometry calls, not only the outer provider iteration. A missing
 * detached slot on the preferred shell cannot be fixed by sampling another dry
 * tile if no authorized pavement can ever front its whole centre domain. */
function phasedShell(reads: boolean[], lost: boolean | undefined) {
  const a = workshop((lod, frontage) => {
    reads.push(frontage);
    return lod === "near" || frontage ? true : lost;
  });
  return {
    ...a,
    version: lost === undefined ? "1.4.0" : "1.5.0",
    symbols: [
      {
        kind: "type",
        id: "workshop:Workspace",
        label: "Roofed place for working",
        parents: ["site:Shelter"],
      } as const,
      ...a.symbols.map((x) =>
        x.id === "workshop:Hut" ? { ...x, parents: ["workshop:Workspace"] } : x,
      ),
    ],
    recipes: a.recipes.map((recipe) => ({ ...recipe, entrance: true })),
  } satisfies SiteProviderPack;
}

async function mixedFloor(settings: {
  readonly open: boolean;
  readonly exact?: boolean;
  readonly pin?: readonly [number, number];
  readonly lost?: false;
}) {
  const reads: boolean[] = [],
    alternateReads: boolean[] = [];
  const primary = phasedShell(reads, settings.lost);
  const declared = await installSiteProviders([primary]);
  const pin = declared.metadata.packPin(primary.namespace);
  const recipe = workshop((_detail, frontage) => {
    alternateReads.push(frontage);
    return true;
  }).recipes[0];
  assert(pin && recipe);
  // Same functional parent but a separately pinned implementation, not a
  // disguised solver key or a second recipe magically recovered on cold.
  const secondary: SiteProviderPack = {
    namespace: "yardworks",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [
      {
        kind: "type",
        id: "yardworks:Studio",
        label: "Detached stone workshop",
        parents: ["workshop:Workspace"],
      },
      {
        kind: "provider",
        id: "yardworks:masonry",
        label: "Stone shell",
        outputs: ["yardworks:Studio"],
      },
    ],
    recipes: [
      {
        ...recipe,
        provider: "yardworks:masonry",
        type: "yardworks:Studio",
        form: "yardworks:studio",
        entrance: true,
      },
    ],
  };
  const packs = [primary, goods, secondary];
  const kit = await installSiteProviders(packs);
  const seed = settings.open ? 52608 : 716205;
  const root = {
    world: parseDurableId("district:lantern-yard", ""),
    timeline: parseDurableId("district:survey", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const fromNorth = Array.from({ length: 9 }, (_, i) => [3 + i, 2] as const);
  const extension = settings.open
    ? [
        ...Array.from({ length: 7 }, (_, i) => [11, 3 + i] as const),
        ...Array.from({ length: 5 }, (_, i) => [6 + i, 9] as const),
      ]
    : [];
  const sketch: SiteSketch = {
    ...fixture,
    size: 13,
    items: [
      {
        id: "atelier",
        form: settings.exact ? "workshop:Hut" : "workshop:Workspace",
        region: [3, 4, 9, 8],
        ...(settings.pin && { pin: settings.pin }),
      },
      { id: "bundles", form: "goods:Coffer" },
      { id: "market-lamp", form: "lamp", pin: [2, 2] },
    ],
    links: [
      { from: "atelier", to: "bundles", kind: "servedBy" },
      { from: "market-lamp", to: "atelier", kind: "near", distance: 10 },
    ],
    samples: [...fromNorth, ...extension].map((at) => ({ at, layer: "road", value: 1 })),
  };
  const journal = new WorldJournal(root),
    original = journal.snapshot();
  const decisions: GenerationDecision[] = [];
  const world = new InstalledLayoutRegistry([siteLayoutCapability(kit)], {
    trace: (message) => {
      decisions.push(message);
    },
  });
  const result = await world.handle(
    journal,
    canonicalJson(siteDraft(root, sketch)),
    new AbortController().signal,
  );
  return { result, journal, root, original, reads, alternateReads, decisions, packs, kit };
}

it("classifies an unpinned region with no possible road-bearing phase before trying independent suppliers", async () => {
  const missing = await mixedFloor({ open: false, exact: true });
  expect(missing.result, "native reads: " + String(missing.reads.length)).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  expect(missing.reads).toEqual([false, false]);
  expect(missing.alternateReads).toEqual([]);
  expect(missing.journal.head()).toBe(missing.original.head);
  expect(missing.journal.read()).toBe(missing.original.view);
  expect(missing.journal.batches(undefined, 1)).toEqual([]);
  expect(missing.journal.commandReceipts(undefined, 1)).toEqual([]);

  const rejected = await mixedFloor({ open: false, exact: true, lost: false });
  expect(rejected.result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(rejected.reads).toEqual([false, false]);
  expect(rejected.alternateReads).toEqual([]);
  expect(rejected.journal.read()).toBe(rejected.original.view);
  const pinned = await mixedFloor({ open: false, exact: true, pin: [6, 7] });
  expect(pinned.result).toEqual(missing.result);
  expect(pinned.journal.batches(undefined, 1)).toEqual([]);

  const complete = await mixedFloor({ open: false });
  expect(complete.result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  expect(complete.reads).toEqual([false, false]);
  const choices = complete.decisions.flatMap(({ phase, offers }) =>
    phase === "providers" ? (offers?.find(({ role }) => role === "atelier")?.provider ?? []) : [],
  );
  expect(choices).toEqual(["workshop:shell", "yardworks:masonry"]);
  const { journal, root, packs } = complete;
  const saved = journal.captureRootCheckpoint();
  expect(saved.batches).toHaveLength(1);
  expect(saved.receipts).toHaveLength(1);
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const receiver = await installSiteProviders([...packs].reverse());
  const { request, plan, edges } = await restoreSite(cold, undefined, receiver);
  expect(request.items.find((p) => p.id === "atelier")?.pin).toBeUndefined();
  const shell = plan.placed.find((p) => p.id === "atelier"),
    coffer = plan.placed.find((p) => p.id === "bundles");
  assert(shell && coffer);
  expect(shell.form).toBe("yardworks:studio");
  expect(coffer.bay?.owner).toBe(shell.id);
  expect(plan.tiles.filter((tile) => tile.road)).toHaveLength(9);
  expect(edges).toContainEqual({
    from: "site:atelier",
    to: "site:bundles",
    relation: "site:servedBy",
  });
  for (const detail of ["near", "far"] as const) {
    const geometry = buildSiteGeometry(plan, detail, 0, plan.size, undefined, receiver.stock);
    const floor = geometry.owners.find(({ id }) => id === coffer.id)?.bounds;
    expect(floor?.min[1]).toBeCloseTo(shell.y + 0.31, 5);
    expect(geometry.owners.find(({ id }) => id === "market-lamp")).toBeDefined();
  }
  expect(cold.captureRootCheckpoint()).toEqual(saved);
}, 30_000);

it("leaves an unpinned support eligible when one boundary permits a real dry frontage", async () => {
  const open = await mixedFloor({ open: true, exact: true });
  expect(open.result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  // Exact checkpoint from the baseline with a real possible frontage.
  // Proof discovery must not open another geometry query on this path.
  expect(await canonicalHash(open.journal.captureRootCheckpoint())).toBe(
    "0df07ea0a811ec599af178e0e34795e1b1dbece01a96bbd552fb67f13116aaef",
  );
  expect(open.reads.length).toBeLessThanOrEqual(92);
  expect(open.reads).toContain(true);
  expect(open.alternateReads).toEqual([]);
  const { plan, request } = await restoreSite(open.journal, undefined, open.kit);
  const room = plan.placed.find((p) => p.id === "atelier");
  assert(room);
  expect(request.items.find((p) => p.id === room.id)?.pin).toBeUndefined();
  expect(room.at[1]).toBe(7);
  expect(room.turn).toBe(0);
  const pavement = plan.tiles[(room.at[1] + 2) * plan.size + room.at[0]];
  expect(pavement).toMatchObject({ road: true, water: false });
}, 20_000);

/** Independently installed late predicate on the actual frame-space centre
 * of a supported stock item, after both room LODs and the route verified. */
function easternSpace(
  minimum: number,
  visited: number[],
  retire?: AbortController,
): SiteProviderPack {
  const enough = (value: unknown) =>
    (typeof value === "number" && value >= minimum) ||
    ({ kind: "Unresolved", reason: "RejectedAssignment" } as const);
  return {
    namespace: "yardsafety",
    version: "1.0.0-m" + String(Math.round(minimum * 100)),
    recipes: [],
    symbols: [],
    assessments: [
      {
        id: "yardsafety:stowage",
        version: "1",
        description: "Keep the independently supported crate clear of the west work bay.",
        project(request, plan) {
          const child = request.items.find(({ form, bay }) => form === "goods:coffer" && bay);
          if (!child?.bay) return;
          const occupant = plan.placed.find(({ id }) => id === child.id);
          const shell = plan.placed.find(({ id }) => id === child.bay?.owner);
          const key = "yardsafety/offset/" + child.id;
          return {
            goals: [key],
            methods: new Map([
              [
                key,
                [
                  {
                    id: "yardsafety:actualOffset",
                    cost: 0,
                    propose() {
                      if (!occupant || !shell)
                        return { kind: "Unresolved", reason: "IncompleteContext" } as const;
                      const offset = (occupant.at[0] - shell.at[0]) * request.cellSize;
                      visited.push(offset);
                      if (visited.length === 2)
                        retire?.abort(new DOMException("Retired floor search", "AbortError"));
                      return { kind: "Produced", value: offset } as const;
                    },
                    verify: enough,
                  },
                ],
              ],
            ]),
            check({ values }) {
              return enough(values.get(key));
            },
          };
        },
      },
    ],
  };
}

async function memoDistrict({
  minimum,
  seed,
  pin,
  removed,
  viaWorker,
  optionalRoad,
  retire,
}: {
  readonly minimum: number;
  readonly seed: number;
  readonly pin?: readonly [number, number];
  readonly removed?: true | "non-solid";
  readonly viaWorker?: true;
  readonly optionalRoad?: true;
  readonly retire?: AbortController;
}) {
  const visits: number[] = [];
  const reads: { near: number; far: number; detached: number } = { near: 0, far: 0, detached: 0 };
  const native = workshop(
    (detail) =>
      removed && detail === "far" ? (removed === "non-solid" ? false : undefined) : true,
    true,
    undefined,
    (connected, detail) => {
      reads[detail]++;
      if (!connected) reads.detached++;
    },
    (connected) => (connected ? 0.31 : 0.19),
  );
  const provider = {
    ...native,
    version: "1.6.0",
    recipes: native.recipes.map((recipe) => ({ ...recipe, entrance: true })),
  } satisfies SiteProviderPack;
  const packs = [provider, goods, easternSpace(minimum, visits, retire)];
  const kit = await installSiteProviders(packs);
  const root = {
    world: parseDurableId("census:open-arcade", ""),
    timeline: parseDurableId("census:root", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const sketch: SiteSketch = {
    ...fixture,
    size: 12,
    relief: optionalRoad ? 0 : 0.31,
    items: [
      { id: "covered-yard", form: "workshop:Hut", region: [3, 3, 8, 9], ...(pin && { pin }) },
      { id: "craft-supply", form: "goods:Coffer" },
      { id: "street-lamp", form: "lamp", pin: [1, 2] },
    ],
    links: [
      { from: "covered-yard", to: "craft-supply", kind: "servedBy" },
      optionalRoad
        ? { from: "street-lamp", to: "covered-yard", kind: "near", distance: 10 }
        : { from: "street-lamp", to: "covered-yard", kind: "connect", distance: 1 },
    ],
    samples: Array.from({ length: 8 }, (_, i) => ({
      at: [2 + i, optionalRoad ? 10 : 1],
      layer: "road",
      value: 1,
    })),
  };
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const signal = retire?.signal ?? new AbortController().signal;
  const text = canonicalJson(siteDraft(root, sketch));
  const independentlyAdmit = async () => {
    const nextRoot = {
      ...root,
      world: parseDurableId("census:another-arcade", ""),
      timeline: parseDurableId("census:another-root", ""),
    };
    const next = new WorldJournal(nextRoot);
    const result = await new InstalledLayoutRegistry([siteLayoutCapability(kit)]).handle(
      next,
      canonicalJson(siteDraft(nextRoot, sketch)),
      new AbortController().signal,
    );
    return { result, journal: next };
  };
  const layout = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const retrySameWorld = () => layout.handle(journal, text, new AbortController().signal);
  const deliver = (custom: ReturnType<typeof siteLayoutCapability>) =>
    new InstalledLayoutRegistry([custom]).handle(journal, text, signal);
  if (viaWorker) {
    const telemetry = new Telemetry("test.memo-native-floor", false);
    const span = telemetry.start("test.memo-world");
    const trace = telemetry.inject(span);
    const wire = transport(telemetry, await installSiteProviders([...packs].reverse()));
    try {
      const result = await deliver(
        siteLayoutCapability(kit, (request, lifetime, observation) =>
          planSite(wire.pool, request, telemetry, trace, lifetime, observation, root.catalog),
        ),
      );
      expect(wire.sent).toHaveLength(1);
      expect(wire.detached()).toBe(true);
      return {
        result,
        journal,
        root,
        before,
        kit,
        reads,
        visits,
        independentlyAdmit,
        retrySameWorld,
      };
    } finally {
      wire.pool.dispose();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    }
  }
  try {
    const result = await layout.handle(journal, text, signal);
    return {
      result,
      journal,
      root,
      before,
      kit,
      reads,
      visits,
      independentlyAdmit,
      retrySameWorld,
    };
  } catch (error) {
    if (!retire?.signal.aborted || error !== retire.signal.reason) throw error;
    return {
      result: { kind: "Retired" } as const,
      journal,
      root,
      before,
      kit,
      reads,
      visits,
      independentlyAdmit,
      retrySameWorld,
    };
  }
}

const stageRegisters = [
  {
    label: "an unpinned World via its Worker transfer",
    ask: { minimum: 2, seed: 424187, viaWorker: true as const },
    formerCalls: 22,
    actualCalls: 10,
    visits: 10,
    digest: "d2be36f334d767e59153299941e105b68806279358b935a22de6b3ac30a13d37",
    commits: true,
  },
  {
    label: "a closed finite clearance search",
    ask: { minimum: 40, seed: 424187 },
    formerCalls: 15_256,
    actualCalls: 14,
    visits: 7622,
    digest: "27266e8957aa7d7314a66b7f8e5c37a78101d34fdce5350fa9276522b25a6129",
    commits: false,
  },
  {
    label: "an exact pinned room on a different seed",
    ask: { minimum: 2, seed: 94251, pin: [6, 6] as const },
    formerCalls: 22,
    actualCalls: 10,
    visits: 10,
    digest: "c30928a80a90f68de421c3f5e8c7e39236b777a0d7d67045c1608ae48ebd8cfa",
    commits: true,
  },
] as const;

it.each(stageRegisters)(
  "reuses only local phase data in $label",
  async (sample) => {
    const run = await memoDistrict(sample.ask);
    const observed = run.reads.near + run.reads.far;
    expect(observed).toBe(sample.actualCalls);
    expect(observed).toBeLessThan(sample.formerCalls);
    expect(run.reads.detached).toBe(0);
    expect(run.visits).toHaveLength(sample.visits);
    if (!sample.commits) {
      expect(run.result).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
      expect(run.journal.read()).toBe(run.before.view);
      expect(run.journal.head()).toBe(run.before.head);
      const facts = {
        head: run.journal.head(),
        batches: run.journal.batches(undefined, 1),
        receipts: run.journal.commandReceipts(undefined, 1),
      };
      expect(facts.batches).toEqual([]);
      expect(facts.receipts).toEqual([]);
      expect(await canonicalHash(facts)).toBe(sample.digest);
      return;
    }
    expect(run.result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    const saved = run.journal.captureRootCheckpoint();
    expect(await canonicalHash(saved)).toBe(sample.digest);
    const cold = WorldJournal.recover(run.root, structuredClone(saved));
    const frozen = await restoreSite(cold, undefined, run.kit);
    expect(run.reads.near + run.reads.far).toBeGreaterThan(observed);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    expect(frozen.edges).toContainEqual({
      from: "site:covered-yard",
      to: "site:craft-supply",
      relation: "site:servedBy",
    });
    const shell = frozen.plan.placed.find(({ id }) => id === "covered-yard");
    const coffer = frozen.plan.placed.find(({ id }) => id === "craft-supply");
    assert(shell && coffer);
    expect(coffer.y - shell.y).toBeCloseTo(0.31, 6);
    expect((coffer.at[0] - shell.at[0]) * frozen.request.cellSize).toBeGreaterThanOrEqual(2);
    expect(frozen.plan.tiles.some((t) => t.road && !t.water)).toBe(true);
    if ("pin" in sample.ask) expect(shell.at).toEqual(sample.ask.pin);
    else {
      const before = run.reads.near + run.reads.far;
      const sibling = await run.independentlyAdmit();
      expect(sibling.result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
      expect(sibling.journal.head().world).not.toBe(run.journal.head().world);
      expect(run.reads.near + run.reads.far - before).toBe(10);
    }
  },
  25_000,
);

it("rechecks a different delivery phase on an ordinary route-bearing placement", async () => {
  const run = await memoDistrict({ minimum: 2, seed: 424187, optionalRoad: true });
  expect(run.result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  // A physically bearing but lower detached deck was inspected before a
  // distinct connected phase verified. No tentative branch was published.
  expect(run.reads.detached).toBeGreaterThan(0);
  const open = await restoreSite(run.journal, undefined, run.kit);
  const room = open.plan.placed.find((p) => p.id === "covered-yard");
  const coffer = open.plan.placed.find((p) => p.id === "craft-supply");
  assert(room && coffer);
  expect(room.turn).toBe(0);
  expect(room.at[1]).toBe(8);
  expect(open.plan.tiles[10 * open.plan.size + room.at[0]]?.road).toBe(true);
  expect(coffer.y - room.y).toBeCloseTo(0.31, 6);
  expect(run.journal.batches(undefined, 2)).toHaveLength(1);
}, 20_000);

it("keeps mutable inputs, retired attempts, and negative or cold evidence outside the memo", async () => {
  const active = await memoDistrict({ minimum: 2, seed: 424187 });
  const saved = active.journal.captureRootCheckpoint();
  const { request, plan } = await restoreSite(active.journal, undefined, active.kit);
  const before = active.reads.near;
  const shallow = solveSite(Object.freeze(structuredClone(request)), { stock: active.kit.stock });
  const unsealed = active.reads.near - before;
  const locked = solveSite(freezeData(structuredClone(request)), { stock: active.kit.stock });
  expect(active.reads.near - before - unsealed).toBeLessThan(unsealed);
  assert(shallow.kind === "Witness" && locked.kind === "Witness");
  expect(locked.work).toBe(shallow.work);
  expect(locked.plan).toEqual(shallow.plan);
  expect(locked.plan).toEqual(plan);

  const retirement = new AbortController();
  const stopped = await memoDistrict({ minimum: 2, seed: 424187, retire: retirement });
  expect(stopped.result).toEqual({ kind: "Retired" });
  expect(stopped.visits).toHaveLength(2);
  expect(stopped.journal.head()).toBe(stopped.before.head);
  expect(stopped.journal.read()).toBe(stopped.before.view);
  expect(stopped.journal.batches(undefined, 1)).toEqual([]);
  expect(stopped.journal.commandReceipts(undefined, 1)).toEqual([]);
  const retiredReads = stopped.reads.near + stopped.reads.far;
  await expect(stopped.retrySameWorld()).resolves.toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect(stopped.reads.near + stopped.reads.far - retiredReads).toBe(10);
  expect(stopped.journal.captureRootCheckpoint()).toEqual(saved);

  for (const [removed, reason] of [
    [true, "IncompleteContext"],
    ["non-solid", "RejectedAssignment"],
  ] as const) {
    const regressed = await memoDistrict({ minimum: 2, seed: 424187, removed });
    expect(regressed.kit.metadata.lock).toBe(active.kit.metadata.lock);
    expect(regressed.result).toEqual({ kind: "Unresolved", reason });
    const native = regressed.reads.near + regressed.reads.far;
    expect(native).toBeGreaterThan(0);
    const next = await regressed.independentlyAdmit();
    expect(next.result).toEqual(regressed.result);
    expect(regressed.reads.near + regressed.reads.far - native).toBe(native);
    expect(next.journal.batches(undefined, 1)).toEqual([]);
    const cold = WorldJournal.recover(active.root, structuredClone(saved));
    await expect(restoreSite(cold, undefined, regressed.kit)).rejects.toThrow(
      "Invalid site survey",
    );
    expect(cold.captureRootCheckpoint()).toEqual(saved);
  }
}, 25_000);
