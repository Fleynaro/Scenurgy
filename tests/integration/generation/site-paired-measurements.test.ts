import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import furniture from "@scenurgy/furniture-pack/site-stock";
import props from "@scenurgy/indoor-props-pack/site-stock";
import {
  buildSiteGeometry,
  siteRangeBehavior,
  validSiteMeasurements,
  verifySite,
  type SiteBounds,
  type SiteGeometry,
  type SiteMeasuredTarget,
  type SiteObservedEnvelope,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  siteOrientationPack,
  spatialPaletteSitePack,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import { WorldJournal } from "@scenurgy/world";
import { payload } from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { altered } from "../settlement/site-source";

const roleType = "avenuekit:Stowage";
const peerType = "furnish:WritingDesk";
const operation = "sweepaudit:minimumEnvelopeGap";
const signal = new AbortController().signal;
const id = (name: string) => parseDurableId(name, "");
const caseScopes = {
  stowage: { period: 0.16, richness: 0.31 },
  worktop: { period: 0.86, richness: 0.58 },
};
const vocabulary: SiteProviderPack = {
  namespace: "avenuekit",
  version: "1.0.0",
  symbols: [{ id: roleType, kind: "type", label: "Freestanding stowage" }],
  recipes: [],
};

/** The same native recipes are linked independently through an abstract capability.
 * No proposed vertices, footprints or appearance declarations are manufactured here. */
function supplier(
  pack: SiteProviderPack,
  form: string,
  namespace: string,
  affinity: typeof caseScopes.stowage,
): SiteProviderPack {
  const source = pack.recipes.find((row) => row.form === form);
  if (!source?.parcel) throw Error("Missing physical stock " + form);
  const design = namespace + ":design",
    provider = namespace + ":build",
    type = namespace + ":Stock";
  return {
    namespace,
    version: "1.0.0",
    recipes: [
      { ...source, form: type, type, design, provider, parcel: { ...source.parcel, affinity } },
    ],
    symbols: [
      {
        id: type,
        kind: "type",
        label: "Native alternative",
        parents: [roleType, ...source.services],
      },
      { id: provider, kind: "provider", label: "Build real alternative", outputs: [type] },
      {
        id: design,
        kind: "design",
        label: "Exact native variant",
        design: { type, edition: "v1" },
      },
    ],
  };
}
const broad = supplier(furniture, "furnish:LinenChest", "joined-timber", caseScopes.stowage);
const compact = supplier(props, "props:TravelChest", "travel-coffer", {
  period: 0.8,
  richness: 0.9,
});
const basePacks = [
  vocabulary,
  furniture,
  broad,
  compact,
  spatialPaletteSitePack,
  siteOrientationPack,
  props,
];

/** Euclidean lower bound on distance between the two closed envelopes. This
 * operation never treats a bounding-box intersection as a proven blocked ray. */
function gap(a: SiteBounds, b: SiteBounds) {
  return Math.hypot(
    ...([0, 1, 2] as const).map((axis) =>
      Math.max(0, a.min[axis] - b.max[axis], b.min[axis] - a.max[axis]),
    ),
  );
}

function clearance(owner: SiteObservedEnvelope, peer: SiteObservedEnvelope) {
  if (!owner.solid || !peer.solid || !owner.opaque || !peer.opaque) return undefined;
  return Math.min(gap(owner.solid, peer.solid), gap(owner.opaque, peer.opaque));
}
type Reading = { readonly target: SiteMeasuredTarget; readonly form: string; readonly gap: number };
type Mode = "measure" | "unread" | "exhausted" | "wrong-signature";

/** Independently installed physical policy. Only an observed common-frame
 * pair can create the final Boolean witness. Missing reads don't act as zero. */
function assessor(records: Reading[], mode: Mode = "measure"): SiteProviderPack {
  return {
    namespace: "sweepaudit",
    version: "1.0.0",
    recipes: [],
    symbols: [
      {
        id: operation,
        kind: "operation",
        label: "Minimum exact visible and rigid envelope clearance",
        signature: {
          args:
            mode === "wrong-signature"
              ? [{ kind: "entity" }, { kind: "number", dimension: "length" }]
              : [{ kind: "entity" }, { kind: "entity" }, { kind: "number", dimension: "length" }],
          result: { kind: "boolean" },
        },
      },
    ],
    assessments: [
      {
        id: "sweepaudit:read",
        description: "Observe closed native and opaque envelopes on both emitted tiers",
        version: mode,
        measures: [{ operation, ownerType: roleType, peerType }],
        project(_scope, plan, targets) {
          return {
            goals: [],
            methods: new Map(
              targets?.map((target) => [
                target.key,
                [
                  {
                    id: "sweepaudit:check",
                    cost: 0,
                    propose() {
                      const pair = target.common;
                      const form = plan.placed.find(({ id }) => id === target.role)?.form;
                      if (!pair || !form || mode === "unread")
                        return { kind: "Unresolved", reason: "IncompleteContext" };
                      const near = clearance(pair.owner.near, pair.peer.near),
                        far = clearance(pair.owner.far, pair.peer.far);
                      if (near === undefined || far === undefined)
                        return { kind: "Unresolved", reason: "IncompleteContext" };
                      const gap = Math.min(near, far);
                      records.push({ target, form, gap });
                      if (mode === "exhausted")
                        return { kind: "Unresolved", reason: "BudgetExceeded" };
                      return { kind: "Produced", value: gap >= target.metres };
                    },
                    verify: (value) =>
                      value === true || { kind: "Unresolved", reason: "RejectedAssignment" },
                  },
                ],
              ]),
            ),
            check: () => true,
          };
        },
      },
    ],
  };
}

type Variant = { seed: number; sideways: boolean; left: string; right: string };
const variants: readonly Variant[] = [
  { seed: 116091, sideways: false, left: "pressed-panels", right: "service-bench" },
  { seed: 409258, sideways: true, left: "traveller-case", right: "records-desk" },
];
const spare = "other-desk";
const point = (variant: Variant, peer: boolean): readonly [number, number] =>
  variant.sideways ? [8, peer ? 7 : 6] : [peer ? 6 : 5, 4];

/** Drive the real installed coordinator with editable raw Director operands. */
async function run(
  kit: Awaited<ReturnType<typeof installSiteProviders>>,
  variant: Variant,
  centimetres?: number,
  design?: string,
  swapped = false,
) {
  const root = {
    world: id("pair:envelopes"),
    timeline: id("pair:production"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(variant.seed),
    catalog: kit.metadata.lock,
  };
  const { left, right, sideways } = variant;
  const facing = sideways ? "east" : "south";
  const sketch: SiteSketch = {
    size: 13,
    cellSize: 2.4,
    style: { period: 0.5, richness: 0.7, hue: 99 },
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    relief: 0,
    samples: [],
    links: [],
    items: [
      { id: left, form: roleType, pin: point(variant, false), facing },
      { id: right, form: peerType, pin: point(variant, true), facing },
      { id: spare, form: peerType, pin: [10, 10], facing: "west" },
    ],
  };
  const draft = siteDraft(root, sketch);
  const scopes = {
    contexts: [
      {
        id: "guild",
        roles: [left],
        defaults: [
          { op: "palette:period", value: caseScopes.stowage.period },
          { op: "palette:richness", value: caseScopes.stowage.richness },
        ],
      },
      {
        id: "archive",
        roles: [right],
        defaults: [
          { op: "palette:period", value: caseScopes.worktop.period },
          { op: "palette:richness", value: caseScopes.worktop.richness },
        ],
      },
    ],
  };
  const command = {
    ...draft,
    ...scopes,
    entities: draft.entities.map((e) => (design && e.id === left ? { ...e, design } : e)),
    constraints: [
      ...draft.constraints,
      ...(centimetres === undefined
        ? []
        : [
            author.require(
              "main-bench.clear-air",
              operation,
              author.ref(swapped ? right : left),
              author.ref(swapped ? left : right),
              { value: centimetres, unit: "cm" },
            ),
          ]),
    ],
  };
  const journal = new WorldJournal(root),
    before = journal.snapshot();
  const trace: GenerationDecision[] = [];
  const writer = new InstalledLayoutRegistry([siteLayoutCapability(kit)], {
    trace: (event) => trace.push(event),
  });
  const result = await writer.handle(journal, canonicalJson(command), signal);
  return { root, journal, before, trace, result };
}
type Installation = Awaited<ReturnType<typeof installSiteProviders>>;
type Run = Awaited<ReturnType<typeof run>>;

/** Read the actual independently recovered float32 draw and its bound optical
 * and collider membership, separately from the writer's envelope evaluator. */
async function inspect(run: Run, kit: Installation, detail: SiteGeometry["detail"]) {
  const { plan, request, readback } = await restoreSite(run.journal, undefined, kit, undefined, {
    detail,
    maxBytes: 5 * 1024 * 1024,
    signal,
  });
  if (!readback) throw Error("Missing recovered native issue");
  const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
  const lease = readback.open(request, plan, run.root.catalog, detail, signal);
  lease.accept(0, mesh);
  expect(lease.finish(mesh)).toBeGreaterThan(0);
  const native = detail === "near" ? await readSiteSurfaces(mesh, plan, signal) : undefined;
  if (detail === "near" && !native) throw Error("Missing emitted native solids");
  return { mesh, native, plan, request };
}

/** @returns Extrema of actual *referenced* float32 points with exact optical
 * slot membership for this owner; topology never comes from the policy. */
function emitted(a: Awaited<ReturnType<typeof inspect>>, owner: string): SiteObservedEnvelope {
  /** @returns All referenced draw corners with one installed participation mask. */
  function draw(accept: (behavior: ReturnType<typeof siteRangeBehavior>) => boolean) {
    return a.mesh.batches.flatMap((b) =>
      b.parts.flatMap((r) =>
        r.owner === owner && accept(siteRangeBehavior(b, r))
          ? [...b.indices.slice(r.firstFace * 3, (r.firstFace + r.faceCount) * 3)].map(
              (i) =>
                [
                  Number(b.positions[i * 3]),
                  Number(b.positions[i * 3 + 1]),
                  Number(b.positions[i * 3 + 2]),
                ] as const,
            )
          : [],
      ),
    );
  }
  /** @returns One actual triangle stream's extrema. */
  function bounds(points: readonly (readonly [number, number, number])[]): SiteBounds {
    expect(points.length).toBeGreaterThan(0);
    const min = (axis: 0 | 1 | 2) => points.reduce((v, p) => Math.min(v, p[axis]), Infinity);
    const max = (axis: 0 | 1 | 2) => points.reduce((v, p) => Math.max(v, p[axis]), -Infinity);
    return { min: [min(0), min(1), min(2)], max: [max(0), max(1), max(2)] };
  }
  const solid = bounds(draw(({ solid }) => solid));
  if (a.native) {
    const body = a.native.contacts.find((asset) => asset.owner === owner);
    if (!body) throw Error("Missing independently filtered near collision triangles");
    expect(
      bounds(
        [...body.indices].map((i) => [
          Number(body.positions[i * 3]),
          Number(body.positions[i * 3 + 1]),
          Number(body.positions[i * 3 + 2]),
        ]),
      ),
    ).toEqual(solid);
  }
  return { visible: bounds(draw(() => true)), opaque: bounds(draw(({ opaque }) => opaque)), solid };
}

it.each(variants)(
  "substitutes a genuinely tighter native supplier with both positions exact (seed $seed)",
  async (v) => {
    const reads: Reading[] = [];
    const policy = assessor(reads);
    const kit = await installSiteProviders([...basePacks, policy]);
    const passive = await run(kit, v);
    const smaller = await run(kit, v, undefined, "travel-coffer:design");
    expect(passive.result).toMatchObject({ kind: "Committed" });
    expect(smaller.result).toMatchObject({ kind: "Committed" });
    expect(reads).toHaveLength(0);
    const independent = await Promise.all(
      [passive, smaller].map(async (sample) => {
        const gaps = await Promise.all(
          (["near", "far"] as const).map(async (detail) => {
            const actual = await inspect(sample, kit, detail);
            return Number(clearance(emitted(actual, v.left), emitted(actual, v.right)));
          }),
        );
        return Math.min(...gaps);
      }),
    );
    const [wide, narrow] = independent;
    if (wide === undefined || narrow === undefined) throw Error("Missing independent baseline");
    expect(narrow - wide).toBeGreaterThan(0.12);
    const cm = Math.round((wide + narrow) * 50);
    const live = await run(kit, v, cm);
    expect(live.result, canonicalJson(live.trace.slice(-16))).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const trials = live.trace.filter(({ phase }) => phase === "providers");
    const suppliers = trials.flatMap(
      ({ offers }) =>
        offers?.filter(({ role }) => role === v.left).map(({ provider }) => provider) ?? [],
    );
    expect(suppliers).toEqual(["joined-timber:build", "travel-coffer:build"]);
    expect(
      live.trace.find((e) => e.phase === "specialist" && e.branch === trials[0]?.branch),
    ).toMatchObject({ reason: "SearchExhausted" });
    expect(reads[0]).toMatchObject({ form: "joined-timber:Stock", gap: wide });
    expect(reads.at(-1)).toMatchObject({ form: "travel-coffer:Stock", gap: narrow });
    expect(
      reads.every(
        ({ target }) =>
          target.role === v.left && target.peer === v.right && target.metres === cm / 100,
      ),
    ).toBe(true);
    const pin = live.journal.read().asset(id("site:" + v.left));
    expect(pin?.recipe.provider).toBe("travel-coffer:build");
    const saved = live.journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const otherKit = await installSiteProviders([policy, ...[...basePacks].reverse()]);
    const cold = { ...live, journal: WorldJournal.recover(live.root, structuredClone(saved)) };
    for (const detail of ["near", "far"] as const) {
      const checked = await inspect(cold, otherKit, detail);
      expect(checked.plan.placed.find(({ id }) => id === v.left)).toMatchObject({
        at: point(v, false),
        turn: v.sideways ? 1 : 0,
        style: caseScopes.stowage,
      });
      expect(checked.plan.placed.find(({ id }) => id === v.right)).toMatchObject({
        at: point(v, true),
        turn: v.sideways ? 1 : 0,
        style: caseScopes.worktop,
      });
      expect(checked.request.measurements).toEqual([
        { operation, role: v.left, peer: v.right, metres: cm / 100 },
      ]);
      expect(payload({ op: "plan", request: checked.request })).toMatchObject({ op: "plan" });
      const proof = reads.at(-1)?.target.common;
      expect(proof?.owner[detail]).toEqual(emitted(checked, v.left));
      expect(proof?.peer[detail]).toEqual(emitted(checked, v.right));
    }
    expect(cold.journal.read().asset(id("site:" + v.left))).toEqual(pin);
    expect(cold.journal.captureRootCheckpoint()).toEqual(saved);

    const forged = await altered(saved, (record) => {
      const changed = {
        ...record.request,
        measurements: [{ operation, role: v.left, peer: spare, metres: cm / 100 }],
      };
      // The farther peer really fits. This counterfeit must fail authority,
      // not only because of a physically impossible changed measurement.
      expect(verifySite(changed, record.plan, otherKit.stock)).toBe(true);
      return { ...record, request: changed };
    });
    await expect(
      restoreSite(WorldJournal.recover(live.root, forged), undefined, otherKit),
    ).rejects.toThrow();

    const scoped = await altered(saved, (record) => {
      const refinish = <P extends { id: string; style: SiteSketch["style"] }>(p: P) =>
        p.id === v.right
          ? {
              ...p,
              style: { ...p.style, period: 0.8 },
            }
          : p;
      return {
        ...record,
        request: { ...record.request, items: record.request.items.map(refinish) },
        plan: { ...record.plan, placed: record.plan.placed.map(refinish) },
      };
    });
    await expect(
      restoreSite(WorldJournal.recover(live.root, scoped), undefined, otherKit),
    ).rejects.toThrow("RejectedAssignment");

    // A design and pose were explicitly bound to the broad solution. Its
    // measured failure must not silently select the compact substitute.
    const fixed = await run(kit, v, cm, "joined-timber:design");
    expect(fixed.result).toEqual({ kind: "Unresolved", reason: "SearchExhausted" });
    expect(fixed.trace.filter(({ phase }) => phase === "providers")).toHaveLength(1);
    noPublication(fixed);
  },
  25_000,
);

function noPublication(run: Run) {
  expect(run.journal.head()).toBe(run.before.head);
  expect(run.journal.read()).toBe(run.before.view);
  expect(run.journal.batches(undefined, 2)).toEqual([]);
  expect(run.journal.receipt(id("site:generate"))).toBeUndefined();
}

it("keeps unread evidence, a local limit, and incompatible operands separate", async () => {
  const v = variants[0];
  if (!v) throw Error("Missing held-out survey");
  for (const [mode, reason] of [
    ["unread", "IncompleteContext"],
    ["exhausted", "BudgetExceeded"],
  ] as const) {
    const kit = await installSiteProviders([...basePacks, assessor([], mode)]);
    const actual = await run(kit, v, 100, "joined-timber:design");
    expect(actual.result).toEqual({ kind: "Unresolved", reason });
    expect(actual.trace.filter(({ phase }) => phase === "providers")).toHaveLength(1);
    noPublication(actual);
  }
  const kit = await installSiteProviders([...basePacks, assessor([])]);
  // The same real receiver charges indexed and optical slot work; a checked
  // candidate must still fail when that compute allowance loses one unit.
  const good = await run(kit, v, 50);
  expect(good.result).toMatchObject({ kind: "Committed" });
  const { request, plan } = await restoreSite(good.journal, undefined, kit);
  const metered = new SpatialBudget(2_000_000);
  expect(verifySite(request, plan, kit.stock, metered)).toBe(true);
  const oneShort = new SpatialBudget(metered.used - 1);
  expect(() => verifySite(request, plan, kit.stock, oneShort)).toThrow(oneShort.exhausted);
  const flipped = await run(kit, v, 100, undefined, true);
  expect(flipped.result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
  noPublication(flipped);
  await expect(
    installSiteProviders([...basePacks, assessor([], "wrong-signature")]),
  ).rejects.toThrow("Boolean signature");
  expect(validSiteMeasurements([{ operation, role: v.left, peer: v.left, metres: 1 }])).toBe(false);
  expect(
    validSiteMeasurements([{ operation, role: v.left, peer: spare, metres: 1, common: {} }]),
  ).toBe(false);
}, 15_000);

it("never borrows a reserved approach envelope as actual emitted stock", async () => {
  const v = variants[0];
  if (!v) throw Error("Missing held-out survey");
  // This linked variant really only emits its native body at a dry road
  // terminal. The old maximum envelope is physically wide enough, but it
  // cannot satisfy a pair at a bare surveyed station.
  const supportedOnly: SiteProviderPack = {
    ...broad,
    version: "1.1.0",
    recipes: broad.recipes.map((recipe) => ({
      ...recipe,
      build(frame, item, width, depth, seed, access, debit) {
        if (access) recipe.build(frame, item, width, depth, seed, access, debit);
      },
    })),
  };
  const reads: Reading[] = [];
  const kit = await installSiteProviders([
    ...basePacks.filter((pack) => pack !== broad),
    supportedOnly,
    assessor(reads),
  ]);
  const result = await run(kit, v, 50, "joined-timber:design");
  expect(result.result).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(result.trace.filter(({ phase }) => phase === "providers")).toHaveLength(1);
  expect(reads).toEqual([]);
  noPublication(result);
});
