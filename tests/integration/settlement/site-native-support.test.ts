import { assert, expect, it } from "vitest";
import {
  author,
  canonicalHash,
  canonicalJson,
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
 * @returns An independent rectangular room with an actual roof, rear wall and threshold. */
function workshop(
  bearing: (detail: "near" | "far", frontage: boolean) => boolean | undefined,
  native = true,
  halfWidth?: number,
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
          const x = halfWidth ?? width / 2 - 0.48,
            z = depth / 2 - 0.36,
            y = 0.31;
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
