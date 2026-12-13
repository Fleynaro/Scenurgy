import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import { installGenerationPacks, type GenerationPack } from "@scenurgy/generation/installation";
import {
  defineRule,
  entity,
  ensureExists,
  memberOf,
  quantity,
  relation,
  require as need,
} from "@scenurgy/rule-sdk";
import furniture from "@scenurgy/furniture-pack/site-stock";
import props from "@scenurgy/indoor-props-pack/site-stock";
import {
  buildSiteGeometry,
  siteRangeBehavior,
  supportRelation,
  validSiteMeasurements,
  verifySite,
  type SiteBounds,
  type SiteGeometry,
  type SiteMeasuredTarget,
  type SiteObservedEnvelope,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  countedRelationalSourceSitePack,
  countedRetainedSourceSiteCore,
  disjointSignedRetainedSourceSiteCore,
  installSiteProviders,
  retainedSourceSiteCore,
  restoreSite,
  signedRetainedSourceSiteCore,
  siteDraft,
  siteLayoutCapability,
  siteOrientationPack,
  spatialPaletteSitePack,
  type SiteProviderPack,
  type SiteRecord,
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

const benchReady = "benchservices:ready";
const chainTypes: SiteProviderPack = {
  namespace: "benchservices",
  version: "1.0.0",
  recipes: [],
  symbols: [benchReady, "benchservices:stowage"].map((id) => ({
    id,
    kind: "operation",
    label: "Activate an exact functional interface",
    signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
  })),
  uses: [
    { type: peerType, operation: benchReady },
    { type: roleType, operation: "benchservices:stowage" },
  ],
  contacts: [
    { parent: peerType, dependency: roleType },
    { parent: roleType, dependency: "site:Light" },
  ],
};
const ruleSource = "tests/integration/generation/site-paired-measurements.test.ts";
/** Ordinary physical implementation, enrolled for a new semantic interface in
 * this optional edition. Code, datums and geometries remain those of the source.
 * Multiple compatible stock editions are deliberately supplied in quota controls. */
function chainStock(pack: SiteProviderPack, type: string, count = 1): SiteProviderPack {
  const recipes = pack.recipes.map((r) =>
    r.type === type || type === roleType ? { ...r, services: [...r.services, type] } : r,
  );
  if (count === 1) return { ...pack, version: "1.1.0", recipes };
  const repeated = recipes[0];
  if (!repeated) throw Error("Missing selectable graded stock");
  const rows = Array.from({ length: count }, (_, i) => ({
    ...repeated,
    form: repeated.form + "." + String(i),
    provider: repeated.provider + "." + String(i).padStart(2, "0"),
  }));
  return {
    ...pack,
    version: "1.2.0",
    recipes: rows,
    symbols: [
      ...pack.symbols.filter((p) => p.kind !== "provider"),
      ...rows.map(({ type, provider }) => ({
        id: provider,
        kind: "provider" as const,
        label: "Independent stock offer",
        outputs: [type],
      })),
    ],
  };
}

/** Two separately hashed constructive packs. The second cannot see a
 * provisional provider ID: its ordered formals come from the first's edge. */
async function linkedChain(
  v: Variant,
  reads: Reading[],
  {
    count = 1,
    pin = true,
  }: {
    count?: number;
    pin?: boolean;
  } = {},
) {
  const policy = assessor(reads);
  const packs = [
    vocabulary,
    chainTypes,
    spatialPaletteSitePack,
    siteOrientationPack,
    policy,
    chainStock(furniture, peerType),
    chainStock(broad, roleType, count),
    chainStock(compact, roleType),
  ];
  const base = await installSiteProviders(packs);
  const dep = (namespace: string) => {
    const selected = base.metadata.packPin(namespace);
    if (!selected) throw Error("Missing independent policy dependency " + namespace);
    return selected;
  };
  const first = entity("requested-desk", peerType, { operation: benchReady });
  const shelf = ensureExists("layout-work:stowage", roleType, {
    owner: first,
    via: supportRelation,
  });
  const support = entity("matched-desk", peerType);
  const stock = memberOf(support, supportRelation, entity("matched-stock", roleType));
  const lamp = ensureExists("clearance-light:lamp", "site:Light", {
    owner: stock,
    via: supportRelation,
  });
  const packaging: GenerationPack = {
    id: "layout-work",
    semantics: () =>
      Promise.resolve([
        {
          namespace: "layout-work",
          pack: "Workshop storage program",
          version: "1.0.0",
          source: ruleSource,
          dependencies: [
            base.pin,
            dep("avenuekit"),
            dep("benchservices"),
            dep("furnish"),
            dep("palette"),
            dep("orientation"),
          ],
          predicates: [],
          rules: [
            defineRule({
              id: "layout-work:stock",
              name: "Assign freestanding stowage",
              description:
                "A declared workbench requires stowage one cell along the authorized access axis.",
              source: ruleSource,
              match: first,
              then: [
                shelf,
                need("assigned", supportRelation, first, shelf),
                need("work-distance", "site:near", shelf, first, 1),
                need("work-axis", v.sideways ? "site:north" : "site:west", shelf, first, 1),
                need("stock-direction", "orientation:facing", shelf, v.sideways ? "east" : "south"),
                need("stock-period", "palette:period", shelf, caseScopes.stowage.period),
                need("stock-richness", "palette:richness", shelf, caseScopes.stowage.richness),
              ],
            }),
          ],
        },
      ]),
  };
  const inspection: GenerationPack = {
    id: "clearance-light",
    requires: [packaging.id],
    semantics: (_setting, predecessors) =>
      Promise.resolve([
        {
          namespace: "clearance-light",
          pack: "Required work envelope and lighting",
          version: "1.0.0",
          source: ruleSource,
          dependencies: [
            base.pin,
            dep("avenuekit"),
            dep("benchservices"),
            dep("furnish"),
            dep("orientation"),
            ...(predecessors.get(packaging.id) ?? []),
            ...(pin ? [dep("sweepaudit")] : []),
          ],
          predicates: [],
          rules: [
            defineRule({
              id: "clearance-light:inspect",
              name: "Keep the service area lit and clear",
              description:
                "A real assigned stowage body needs light and a minimum usable separation from the workbench it serves.",
              source: ruleSource,
              match: relation(stock),
              then: [
                lamp,
                need("assigned", supportRelation, stock, lamp),
                need("measured-use", operation, stock, support, quantity(119, "cm")),
                need("light-distance", "site:near", lamp, stock, 2),
                need("light-north", "site:north", lamp, stock, 2),
                need("light-direction", "orientation:facing", lamp, "north"),
              ],
            }),
          ],
        },
      ]),
  };
  const semantics = await installGenerationPacks([inspection, packaging]).semantics("site:setting");
  const kit = await installSiteProviders(packs, semantics);
  return { kit, semantics, packs };
}

/** @returns A real public root where neither inferred role is in the command.
 * An optional ambiguity control supplies two equally typed authored peers. */
async function runChain(kit: Installation, v: Variant, ambiguous = false) {
  const root = {
    world: id("chain:everyday"),
    timeline: id("chain:live"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(v.seed),
    catalog: kit.metadata.lock,
  };
  const draft = siteDraft(root, {
    size: 11,
    cellSize: 2.4,
    style: { period: 0.5, richness: 0.7, hue: 99 },
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    relief: 0,
    samples: [],
    items: [
      {
        id: v.right,
        form: peerType,
        pin: point(v, true),
        facing: v.sideways ? "east" : "south",
        uses: [benchReady],
        style: { ...caseScopes.worktop, hue: 43 },
      },
      ...(ambiguous
        ? ["left-alternative", "other-alternative"].map((id): SiteSketch["items"][number] => ({
            id,
            form: roleType,
          }))
        : []),
    ],
    links: ambiguous
      ? ["left-alternative", "other-alternative"].map((to) => ({
          from: v.right,
          to,
          kind: "servedBy" as const,
        }))
      : [],
  });
  const journal = new WorldJournal(root),
    before = journal.snapshot();
  const trace: GenerationDecision[] = [];
  const writer = new InstalledLayoutRegistry([siteLayoutCapability(kit)], {
    trace: (event) => trace.push(event),
  });
  const result = await writer.handle(journal, canonicalJson(draft), signal);
  return { root, journal, before, trace, result };
}

it.each(variants)(
  "derives a transitive lamp and ordered measured pair from an installed service edge (seed $seed)",
  async (v) => {
    const measurements: Reading[] = [];
    const { kit, packs, semantics } = await linkedChain(v, measurements);
    const actual = await runChain(kit, v);
    expect(actual.result, canonicalJson(actual.trace.slice(-12))).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const trials = actual.trace.filter((r) => r.phase === "providers");
    expect(trials).toHaveLength(2);
    expect(
      actual.trace.find((r) => r.phase === "specialist" && r.branch === trials[0]?.branch),
    ).toMatchObject({ reason: "SearchExhausted" });
    expect(measurements[0]).toMatchObject({ form: "joined-timber:Stock" });
    expect(measurements[0]?.gap).toBeLessThan(1.19);
    expect(measurements.at(-1)).toMatchObject({ form: "travel-coffer:Stock" });
    expect(measurements.at(-1)?.gap).toBeGreaterThan(1.19);

    const saved = actual.journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const exact = await installSiteProviders([...packs].reverse(), [...semantics].reverse());
    const journal = WorldJournal.recover(actual.root, structuredClone(saved));
    const restored = await restoreSite(journal, undefined, exact);
    const shelf = restored.plan.placed.find((r) => r.form === "travel-coffer:Stock"),
      lamp = restored.plan.placed.find((r) => r.form === "lamp");
    if (!shelf || !lamp) throw Error("Missing published transitive service roles");
    expect(restored.plan.placed).toHaveLength(3);
    expect(restored.plan.placed.find((r) => r.id === v.right)).toMatchObject({
      at: point(v, true),
      turn: v.sideways ? 1 : 0,
      style: caseScopes.worktop,
    });
    expect(shelf).toMatchObject({
      at: point(v, false),
      turn: v.sideways ? 1 : 0,
      style: caseScopes.stowage,
    });
    expect(lamp.at).toEqual([shelf.at[0], shelf.at[1] - 2]);
    expect(restored.request.measurements).toEqual([
      { operation, role: shelf.id, peer: v.right, metres: 1.19 },
    ]);
    expect(restored.edges).toEqual(
      expect.arrayContaining([
        { from: "site:" + v.right, to: "site:" + shelf.id, relation: supportRelation },
        { from: "site:" + shelf.id, to: "site:" + lamp.id, relation: supportRelation },
      ]),
    );
    expect(restored.edges).toHaveLength(2);
    const surface = saved.batches[0]?.events.find(
      (e) => e.kind === "Asset.Bind" && e.binding.recipe.outputType === "site:Surface",
    );
    if (surface?.kind !== "Asset.Bind") throw Error("Missing original normalized source");
    const authored = (surface.binding.recipe.construction as SiteRecord).siteSource?.ir;
    const activation = authored?.constraints.find(
      ({ expression }) => expression.kind === "call" && expression.op === benchReady,
    );
    if (!activation) throw Error("No original adopted use");
    const shelfSupport = restored.decisions.find((r) => r.id === shelf.id)?.supports[0];
    expect(shelfSupport).toMatchObject({
      rule: "layout-work:stock",
      source: activation.id,
      grounding: { owner: v.right },
    });
    expect(activation.id).not.toBe(v.right);
    const lampSupport = restored.decisions.find((r) => r.id === lamp.id)?.supports[0];
    expect(lampSupport).toMatchObject({
      rule: "clearance-light:inspect",
      grounding: { owner: v.right, member: shelf.id },
    });
    expect(typeof lampSupport?.source).toBe("string");
    expect(lampSupport?.source).not.toBe(shelf.id);
    expect(journal.captureRootCheckpoint()).toEqual(saved);
    expect(journal.read().asset(id("site:" + lamp.id))?.recipe.provider).toBe("site:build.lamp");
    for (const detail of ["near", "far"] as const) {
      const drawn = buildSiteGeometry(
        restored.plan,
        detail,
        0,
        restored.plan.size,
        undefined,
        exact.stock,
      );
      expect(
        drawn.batches.some((b) =>
          b.parts.some((part) => part.owner === lamp.id && part.faceCount > 0),
        ),
      ).toBe(true);
    }

    const archive = await altered(saved, (record) => {
      expect(record.siteSource?.ir.entities.map(({ id }) => id)).not.toContain(shelf.id);
      expect(record.siteSource?.ir.entities.map(({ id }) => id)).not.toContain(lamp.id);
      expect(
        record.siteSource?.ir.constraints.some(
          ({ expression }) => expression.kind === "call" && expression.op === operation,
        ),
      ).toBe(false);
      const request = {
        ...record.request,
        measurements: [{ operation, role: shelf.id, peer: v.right, metres: 0.1 }],
      };
      // The relaxed geometry would be accepted if cold read trusted the stored
      // calculation. Neither a cooked digest nor a valid pose changes the rule.
      expect(verifySite(request, record.plan, exact.stock)).toBe(true);
      return { ...record, request };
    });
    await expect(
      restoreSite(WorldJournal.recover(actual.root, archive), undefined, exact),
    ).rejects.toThrow();
    const cause = await altered(saved, (record) => ({
      ...record,
      decisions: record.decisions.map((d) =>
        d.id === lamp.id
          ? { ...d, supports: d.supports.map((s) => ({ ...s, source: "other-support" })) }
          : d,
      ),
    }));
    // The derived pair and both directed World edges are intact. The checked
    // source must still reject a forged causal reference with valid role bindings.
    await expect(
      restoreSite(WorldJournal.recover(actual.root, cause), undefined, exact),
    ).rejects.toThrow("RejectedAssignment");

    const ambiguous = await runChain(kit, v, true);
    expect(ambiguous.result).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
    expect(ambiguous.trace.filter((r) => r.phase === "providers")).toHaveLength(0);
    noPublication(ambiguous);
  },
  20_000,
);

it("charges every rejected transitive pair to one provider budget, without publishing the lamp", async () => {
  const v = variants[0];
  if (!v) throw Error("Missing held-out request");
  const reads: Reading[] = [];
  const { kit } = await linkedChain(v, reads, { count: 33 });
  const outcome = await runChain(kit, v);
  expect(outcome.result, canonicalJson(outcome.trace.slice(-8))).toEqual({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  const trials = outcome.trace.filter((r) => r.phase === "providers");
  expect(trials).toHaveLength(32);
  const choices = new Set(
    trials.flatMap(
      (r) =>
        r.offers
          ?.filter(({ provider }) => provider.startsWith("joined-timber:"))
          .map(({ provider }) => provider) ?? [],
    ),
  );
  expect(choices.size).toBe(32);
  expect(
    trials.every(({ offers }) =>
      offers?.some(({ type }) => kit.metadata.isSubtype(type, "site:Light")),
    ),
  ).toBe(true);
  expect(reads.length).toBeGreaterThan(31);
  expect(reads.every((x) => x.gap < 1.19)).toBe(true);
  noPublication(outcome);
  await expect(linkedChain(v, [], { pin: false })).rejects.toThrow("exact physical reader pin");
}, 25_000);

it("keeps independent source grammars pinned before any paired layout or archive choice", async () => {
  const v = variants[0];
  if (!v) throw Error("Missing fixed paired control");
  const reads: Reading[] = [];
  const { kit, packs, semantics } = await linkedChain(v, reads);
  expect(kit.metadata.packPin("site")).toEqual(kit.pin);
  expect(kit.stock.hasMeasuredPairRules).toBe(true);
  const original = await runChain(kit, v);
  expect(original.result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  const saved = original.journal.captureRootCheckpoint();
  const exact = await installSiteProviders([...packs].reverse(), [...semantics].reverse());
  expect(exact.metadata.lock).toBe(kit.metadata.lock);
  const valid = WorldJournal.recover(original.root, structuredClone(saved));
  const checked = await restoreSite(valid, undefined, exact);
  expect(checked.request.measurements?.[0]).toMatchObject({ operation, metres: 1.19 });
  expect(checked.edges).toHaveLength(2);
  expect(valid.captureRootCheckpoint()).toEqual(saved);

  // The original command hash, actual checked layout and real paired
  // operation are untouched. Resealing the terrain cannot grant a second
  // source reader or reinterpret which grammar verified this receipt.
  const counterfeit = await altered(saved, (record) => {
    const source = record.siteSource;
    if (!source) throw Error("Missing typed paired source");
    expect(Object.hasOwn(source, "choices")).toBe(false);
    return { ...record, siteSource: { ...source, choices: [] } };
  });
  await expect(
    restoreSite(WorldJournal.recover(original.root, counterfeit), undefined, exact),
  ).rejects.toThrow("Unsupported");

  // This test inventory is deliberately below the Standard package cap:
  // even when the two standalone contracts fit in the catalog, installing
  // their namespaces is not authorization to mix the two proof grammars.
  const uncomposed = await installSiteProviders(
    [...packs, countedRelationalSourceSitePack],
    semantics,
  );
  expect(uncomposed.metadata.lock).not.toBe(kit.metadata.lock);
  expect(uncomposed.pin).toEqual(kit.pin);
  expect(uncomposed.metadata.packPin(countedRelationalSourceSitePack.namespace)).toBeDefined();
  expect(uncomposed.stock.hasMeasuredPairRules).toBe(true);
  const beforeReads = reads.length;
  const declined = await runChain(uncomposed, v);
  expect(declined.result).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  expect(declined.trace.filter(({ phase }) => phase === "providers")).toHaveLength(0);
  expect(reads).toHaveLength(beforeReads);
  noPublication(declined);
  await expect(
    restoreSite(WorldJournal.recover(original.root, saved), undefined, uncomposed),
  ).rejects.toThrow("Unsupported site edition");
  expect(original.journal.captureRootCheckpoint()).toEqual(saved);
}, 15_000);

it.each([
  retainedSourceSiteCore,
  countedRetainedSourceSiteCore,
  signedRetainedSourceSiteCore,
  disjointSignedRetainedSourceSiteCore,
])(
  "keeps a paired length demand outside the successor source grammar ($version)",
  async (edition) => {
    const v = variants[0];
    if (!v) throw Error("Missing paired control");
    const reads: Reading[] = [];
    const versioned = await installSiteProviders([...basePacks, assessor(reads)], [], edition);
    expect(versioned.stock.hasMeasurements).toBe(true);
    const attempt = await run(versioned, v, 1.19);
    expect(attempt.result).toEqual({ kind: "Unresolved", reason: "Unsupported" });
    expect(attempt.trace.filter(({ phase }) => phase === "providers")).toHaveLength(0);
    expect(reads).toHaveLength(0);
    noPublication(attempt);
  },
  15_000,
);
