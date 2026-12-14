import { assert, expect, it } from "vitest";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import { installGenerationPacks, type GenerationPack } from "@scenurgy/generation/installation";
import {
  defineRule,
  ensureExists,
  entity,
  memberOf,
  relation,
  require as need,
} from "@scenurgy/rule-sdk";
import furniture from "@scenurgy/furniture-pack/site-stock";
import props from "@scenurgy/indoor-props-pack/site-stock";
import {
  buildSiteGeometry,
  solveSite,
  supportRelation,
  verifySite,
  type SiteRequest,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  countedRelationalSourceSitePack,
  countedRetainedSourceSiteCore,
  installSiteProviders,
  relationalSourceSitePack,
  retainedSourceSiteCore,
  restoreSite,
  siteDraft,
  siteFrame,
  siteLayoutCapability,
  type SiteInstallation,
  type SiteProviderPack,
  type SiteRecord,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { altered } from "../settlement/site-source";

const source = "tests/integration/generation/site-relational-treatment.test.ts";
const support: SiteProviderPack = {
  namespace: "accessstore",
  version: "1.0.0",
  symbols: [],
  recipes: [],
  contacts: [{ parent: "site:Work", dependency: "site:Storage" }],
};
const base = { period: 0.27, richness: 0.45, hue: 48 };
const finish = { period: 0.73, richness: 0.43, hue: 210 };
const signal = new AbortController().signal;
const work = "worktop",
  seat = "reading-seat",
  distant = "a-reserve",
  reachable = "z-accessible";

const providers = [furniture, props, support];

async function workStorage(plain: SiteInstallation) {
  const contact = plain.metadata.packPin(support.namespace);
  assert(contact);
  const top = entity("worktop", "site:Work");
  const chair = memberOf(top, supportRelation, entity("seating", "site:Rest"));
  const nearby = ensureExists("safehandling:store", "site:Storage", {
    owner: top,
    via: supportRelation,
  });
  const program: GenerationPack = {
    id: "safehandling",
    semantics: () =>
      Promise.resolve([
        {
          namespace: "safehandling",
          pack: "Working storage policy",
          version: "1.0.0",
          source,
          dependencies: [plain.pin, contact],
          rules: [
            defineRule({
              id: "safehandling:seated",
              name: "Supply organized seated work",
              description: "Seated work needs nearby storage finished for the same protected use.",
              source,
              match: relation(chair),
              then: [
                nearby,
                need("assign", supportRelation, top, nearby),
                need("reachable", "site:near", top, nearby, 3),
                need("finish", "site:finish", nearby, finish.period, finish.richness, finish.hue),
              ],
            }),
          ],
          predicates: [],
        },
      ]),
  };
  return installGenerationPacks([program]).semantics("site:setting");
}

async function kits() {
  const plain = await installSiteProviders(providers);
  const linked = await workStorage(plain);
  return {
    plain,
    installed: await installSiteProviders(providers, linked),
    linked: await installSiteProviders([relationalSourceSitePack, ...providers], linked),
    counted: await installSiteProviders([countedRelationalSourceSitePack, ...providers], linked),
    reopenCounted: () =>
      installSiteProviders(
        [...providers].reverse().concat(countedRelationalSourceSitePack),
        linked,
      ),
    reopen: () =>
      installSiteProviders([...providers].reverse().concat(relationalSourceSitePack), linked),
  };
}

/** @param kit - Real separately installed supplier and policy definitions.
 * @param explicit - Positive control: spell out the same complete obligations.
 * @param conflict - Retain a contradictory authored finish and disallow extra storage.
 * @param count - Optional exact population containing both native storage positions.
 * @param storageLimit - Independent concrete provider cap intersected with the population interval.
 * @param retainedFixtures - Extra idle, explicitly pinned owners for the appendix test.
 * @returns Result and true local verifier observations, before independent F11. */
async function run(
  kit: SiteInstallation,
  explicit: boolean,
  conflict = false,
  count?: readonly [number, number],
  storageLimit?: number,
  retainedFixtures = false,
) {
  const root = {
    world: parseDurableId("relational-treatment:world", ""),
    timeline: parseDurableId("relational-treatment:live", ""),
    seed: parseWorldSeed(46123),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const sketch: SiteSketch = {
    size: 16,
    cellSize: 1,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: base,
    samples: [],
    links: [],
    items: [
      { id: work, form: "table", pin: [6, 5] },
      { id: seat, form: "bench", pin: [6, 6] },
      { id: distant, form: "furnish:LinenChest", pin: [12, 11] },
      { id: reachable, form: "props:Hamper", pin: [4, 5] },
      ...(retainedFixtures
        ? [
            { id: "retained-stall", form: "stall" as const, pin: [9, 5] as const },
            { id: "retained-lamp", form: "lamp" as const, pin: [9, 8] as const },
            { id: "unused-seat", form: "bench" as const, pin: [9, 11] as const },
          ]
        : []),
      ...(count
        ? [
            {
              id: "shared-store",
              form: "storage" as const,
              amount: count,
              include: [distant, reachable],
            },
          ]
        : []),
    ],
  };
  const original = siteDraft(root, sketch);
  const draft = {
    ...original,
    constraints: [
      ...original.constraints,
      author.require("activate-work", "site:use.work", author.ref(work)),
      ...(storageLimit === undefined
        ? []
        : [author.require("bound-stored-stock", "site:limit", "storage", storageLimit)]),
      ...(conflict
        ? [
            author.require(
              "authored-keep-finish",
              "site:finish",
              author.ref(reachable),
              base.period,
              base.richness,
              base.hue,
            ),
            author.require("no-new-storage", "site:limit", "storage", 2),
          ]
        : []),
      ...(explicit
        ? [
            author.require(
              "attach-store",
              supportRelation,
              author.ref(work),
              author.ref(reachable),
            ),
            author.require(
              "put-within-reach",
              "site:near",
              author.ref(work),
              author.ref(reachable),
              3,
            ),
            author.require(
              "exact-work-finish",
              "site:finish",
              author.ref(reachable),
              finish.period,
              finish.richness,
              finish.hue,
            ),
          ]
        : []),
    ],
  };
  const world = new WorldJournal(root),
    before = world.snapshot();
  const trace: GenerationDecision[] = [];
  const probes: {
    readonly required: SiteRequest["items"];
    readonly routes: SiteRequest["links"];
    readonly outcome: string;
    readonly valid: boolean;
  }[] = [];
  const host = new InstalledLayoutRegistry(
    [
      siteLayoutCapability(kit, (request, stop) => {
        const result = solveSite(request, { stock: kit.stock, signal: stop });
        probes.push({
          required: request.items,
          routes: request.links,
          outcome: result.kind === "Witness" ? result.kind : result.reason,
          valid: result.kind === "Witness" && verifySite(request, result.plan, kit.stock),
        });
        return Promise.resolve(result);
      }),
    ],
    { trace: (event) => trace.push(event) },
  );
  const result = await host.handle(world, canonicalJson(draft), signal);
  return { result, world, before, root, probes, trace, host, draft };
}

it("retains the exact explicit archive and refuses an unauthenticated legacy premise", async () => {
  const { plain, installed } = await kits();
  const explicit = await run(plain, true);
  assert(
    explicit.result.kind === "Committed",
    JSON.stringify({ result: explicit.result, probes: explicit.probes }),
  );
  const { plan } = await restoreSite(
    WorldJournal.recover(explicit.root, explicit.world.captureRootCheckpoint()),
    undefined,
    plain,
  );
  expect(plan.placed.find((item) => item.id === reachable)).toMatchObject({
    style: finish,
    form: "props:Hamper",
  });

  const derived = await run(installed, false);
  expect(await canonicalHash(explicit.world.captureRootCheckpoint())).toBe(
    "c97511e0df5cc394deeb97b6b215bb82f0005f35379dcc0a608e38e3baa621c5",
  );
  const [first, second] = derived.probes;
  expect(first).toMatchObject({ outcome: "RejectedAssignment", valid: false });
  expect(first?.required.find((r) => r.id === distant)?.style).toEqual(finish);
  expect(second).toMatchObject({ outcome: "Witness", valid: true });
  expect(second?.required.find((r) => r.id === reachable)?.style).toEqual(finish);
  expect(second?.routes).toContainEqual({ from: work, to: reachable, kind: "near", distance: 3 });
  expect(
    derived.trace.find((event) => event.phase === "specialist" && event.branch === 2)?.reason,
  ).toBe("RejectedAssignment");
  expect(derived.probes).toHaveLength(32);
  expect(derived.result).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(derived.world.head()).toBe(derived.before.head);
  expect(derived.world.read()).toBe(derived.before.view);
  expect(derived.world.batches(undefined, 1)).toEqual([]);
}, 18_000);

it("replays the exact transitive treatment after a native symbolic alternative fails", async () => {
  const { linked, reopen } = await kits();
  const ok = await run(linked, false);
  expect(ok.result, canonicalJson(ok.trace.slice(-6))).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect(ok.probes.map((p) => p.outcome)).toEqual(["RejectedAssignment", "Witness"]);
  expect(ok.probes[0]?.required.find((r) => r.id === distant)?.style).toEqual(finish);
  expect(ok.probes[1]?.required.find((r) => r.id === reachable)?.style).toEqual(finish);

  const saved = ok.world.captureRootCheckpoint();
  const readKit = await reopen();
  const cold = WorldJournal.recover(ok.root, structuredClone(saved));
  const record = await restoreSite(cold, undefined, readKit);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  expect(record.plan.placed.find((r) => r.id === distant)).toMatchObject({
    at: [12, 11],
    style: base,
    form: "furnish:LinenChest",
  });
  expect(record.plan.placed.find((r) => r.id === reachable)).toMatchObject({
    at: [4, 5],
    style: finish,
    form: "props:Hamper",
  });
  expect(record.edges.map(({ from, to }) => from + "/" + to).sort()).toEqual([
    "site:" + work + "/site:" + seat,
    "site:" + work + "/site:" + reachable,
  ]);
  expect(record.request.links).toContainEqual({
    from: work,
    to: reachable,
    kind: "near",
    distance: 3,
  });
  const reasons = record.decisions.find((r) => r.id === reachable)?.supports;
  expect(reasons).toHaveLength(1);
  expect(reasons?.[0]).toMatchObject({
    rule: "safehandling:seated",
    grounding: { owner: work, member: seat },
  });
  expect(reasons?.[0]?.source).toMatch(/^require\./u);

  // Read actual material lanes in both independent outputs. Compare the exact
  // same native prop, pose, and seed against the untouched style. Neither a
  // role category nor a changed unrelated body can prove the treatment.
  const untreated = {
    ...record.plan,
    placed: record.plan.placed.map((piece) =>
      piece.id === reachable ? { ...piece, style: base } : piece,
    ),
  };
  for (const detail of ["near", "far"] as const) {
    const rgba = (plan: typeof record.plan) =>
      buildSiteGeometry(plan, detail, 0, plan.size, undefined, readKit.stock).batches.flatMap(
        ({ indices, parts, colors }) =>
          parts
            .filter((part) => part.owner === reachable)
            .flatMap((part) =>
              Array.from(
                indices.subarray(part.firstFace * 3, (part.firstFace + part.faceCount) * 3),
              ).map((index) => Array.from(colors.subarray(index * 4, index * 4 + 4)).join(",")),
            ),
      );
    const nativeFinish = rgba(record.plan);
    expect(nativeFinish.length).toBeGreaterThan(12);
    expect(nativeFinish).not.toEqual(rgba(untreated));
  }

  const surface = saved.batches[0]?.events.find(
    (event) => event.kind === "Asset.Bind" && event.binding.recipe.outputType === "site:Surface",
  );
  assert(surface?.kind === "Asset.Bind");
  const sourceRecord = (surface.binding.recipe.construction as SiteRecord).siteSource;
  assert(sourceRecord?.choices?.length);
  const target = sourceRecord.choices.findIndex(([key]) => key.includes("safehandling:store"));
  expect(target).toBeGreaterThanOrEqual(0);
  const [key, count, selected] = sourceRecord.choices[target] ?? [];
  assert(key !== undefined && count !== undefined && selected !== undefined && selected > 0);
  // These archives keep the same actual fit. Resealing the terrain recipe
  // cannot select another peer, rename a parent or omit a consumed choice.
  for (const digits of [
    sourceRecord.choices.filter((_choice, i) => i !== target),
    sourceRecord.choices.map((digit, i) => (i === target ? ([key, count, 0] as const) : digit)),
    sourceRecord.choices.map((digit, i) =>
      i === target ? ([key + "/bad-parent", count, selected] as const) : digit,
    ),
    [...sourceRecord.choices, [key, count, selected] as const],
  ]) {
    const tampered = await altered(saved, (r) => ({
      ...r,
      siteSource: { ...sourceRecord, choices: digits },
    }));
    await expect(
      restoreSite(WorldJournal.recover(ok.root, tampered), undefined, readKit),
    ).rejects.toThrow();
  }
}, 18_000);

it("cannot erase a hard authored finish or publish a partially satisfied chain", async () => {
  const { linked } = await kits();
  const denied = await run(linked, false, true);
  expect(denied.result).toMatchObject({ kind: "Unresolved" });
  expect(denied.probes.length).toBeGreaterThan(0);
  expect(denied.probes.length).toBeLessThan(32);
  expect(
    denied.probes.every(
      ({ required }) => required.find((i) => i.id === reachable)?.style.hue === base.hue,
    ),
  ).toBe(true);
  expect(denied.probes[0]).toMatchObject({ outcome: "RejectedAssignment", valid: false });
  expect(denied.world.head()).toBe(denied.before.head);
  expect(denied.world.read()).toBe(denied.before.view);
  expect(denied.world.batches(undefined, 1)).toEqual([]);
}, 18_000);

it("never treats a counted inventory as the unchanged original source in edition 1.0", async () => {
  const { linked, plain } = await kits();
  const count = [3, 3] as const;
  const explicit = await run(plain, true, false, count);
  expect(explicit.result).toMatchObject({ kind: "Committed" });
  const record = await restoreSite(
    WorldJournal.recover(explicit.root, explicit.world.captureRootCheckpoint()),
    undefined,
    plain,
  );
  expect(record.request.populations).toHaveLength(1);
  expect(record.request.populations?.[0]?.ids).toEqual([distant, reachable, "shared-store"]);
  const previous = await run(linked, false, false, count);
  expect(previous.result).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  expect(previous.probes).toHaveLength(0);
  expect(previous.world.head()).toBe(previous.before.head);
  expect(previous.world.batches(undefined, 1)).toEqual([]);
}, 18_000);

it("checks the exact counted stock roster before replaying a transitive service choice", async () => {
  const { counted, reopenCounted, linked } = await kits();
  expect(counted.metadata.lock).not.toBe(linked.metadata.lock);
  const accepted = await run(counted, false, false, [4, 4]);
  expect(accepted.result, canonicalJson(accepted.trace.slice(-8))).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect(accepted.probes[0]).toMatchObject({ outcome: "RejectedAssignment", valid: false });
  expect(accepted.probes[0]?.required.find((r) => r.id === distant)?.style).toEqual(finish);
  // The third and fourth roles are created by the ordinary multiplicity kernel,
  // not named in the Director request or chosen by the worker.
  const saved = accepted.world.captureRootCheckpoint();
  const another = await reopenCounted();
  const cold = WorldJournal.recover(accepted.root, structuredClone(saved));
  const scene = await restoreSite(cold, undefined, another);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  const group = scene.request.populations?.[0];
  assert(group);
  expect(group).toEqual({
    role: "shared-store",
    min: 4,
    max: 4,
    members: [distant, reachable],
    ids: [distant, reachable, "shared-store", "population.1"],
  });
  expect(scene.plan.placed.find((r) => r.id === distant)).toMatchObject({
    at: [12, 11],
    form: "furnish:LinenChest",
    style: base,
  });
  expect(scene.plan.placed.find((r) => r.id === reachable)).toMatchObject({
    at: [4, 5],
    form: "props:Hamper",
    style: finish,
  });
  expect(scene.edges.map(({ from, to }) => from + "/" + to).sort()).toEqual([
    "site:worktop/site:reading-seat",
    "site:worktop/site:z-accessible",
  ]);
  expect(scene.plan.placed.filter((r) => r.style.hue === finish.hue).map(({ id }) => id)).toEqual([
    reachable,
  ]);
  for (const detail of ["near", "far"] as const) {
    const mesh = buildSiteGeometry(
      scene.plan,
      detail,
      0,
      scene.plan.size,
      undefined,
      another.stock,
    );
    const emitters = new Set(mesh.batches.flatMap(({ parts }) => parts.map(({ owner }) => owner)));
    expect(group.ids.every((id) => emitters.has(id))).toBe(true);
  }

  // All three claims can keep the same geometry and physical role IDs. This
  // still cannot change who's counted, the authored bound or drop the roster.
  for (const populations of [
    [{ ...group, ids: [distant, reachable, seat, "population.1"] }],
    [{ ...group, max: 5 }],
    [],
  ]) {
    const forged = await altered(saved, (r) => {
      const request = { ...r.request, populations };
      expect(verifySite(request, r.plan, another.stock)).toBe(true);
      return { ...r, request };
    });
    await expect(
      restoreSite(WorldJournal.recover(accepted.root, forged), undefined, another),
    ).rejects.toThrow();
  }
}, 18_000);

it("retains both endpoints of a ranged count and never spends the lower bound to fit", async () => {
  const { counted } = await kits();
  const accepted = await run(counted, false, false, [2, 3], 2);
  expect(accepted.result, canonicalJson(accepted.trace.slice(-8))).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const recovered = await restoreSite(
    WorldJournal.recover(accepted.root, accepted.world.captureRootCheckpoint()),
    undefined,
    counted,
  );
  expect(recovered.request.populations).toEqual([
    {
      role: "shared-store",
      min: 2,
      max: 3,
      members: [distant, reachable],
      ids: [distant, reachable],
    },
  ]);
  const denied = await run(counted, false, false, [3, 4], 2);
  expect(denied.result).toMatchObject({ kind: "Unresolved" });
  expect(denied.world.head()).toBe(denied.before.head);
  expect(denied.world.read()).toBe(denied.before.view);
  expect(denied.world.batches(undefined, 1)).toEqual([]);
}, 18_000);

/** @param edition - Exact installed core, without an extra package or command mode.
 * @param count - Optional authored direct count for the shared native roster. */
async function successorAppend(
  edition: typeof retainedSourceSiteCore | typeof countedRetainedSourceSiteCore,
  count?: readonly [number, number],
) {
  const baseKit = await installSiteProviders(providers, [], edition);
  const programs = await workStorage(baseKit);
  const kit = await installSiteProviders(providers, programs, edition);
  expect(kit.pin.namespace).toBe("site");
  expect(kit.pin.version.startsWith(edition.version + "-")).toBe(true);
  expect(kit.metadata.packPin(relationalSourceSitePack.namespace)).toBeUndefined();
  if (!count) {
    const outside = await run(kit, false, false, [4, 4], undefined, true);
    expect(outside.result).toEqual({ kind: "Unresolved", reason: "Unsupported" });
    expect(outside.probes).toHaveLength(0);
    expect(outside.world.batches(undefined, 1)).toEqual([]);
  }
  const first = await run(kit, false, false, count, undefined, true);
  expect(first.result, canonicalJson(first.trace.slice(-8))).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect(first.probes[0]?.outcome).toBe("RejectedAssignment");
  expect(first.probes[0]?.required.find(({ id }) => id === distant)?.style).toEqual(finish);
  expect(first.probes.at(-1)?.required.find(({ id }) => id === reachable)?.style).toEqual(finish);
  const savedBirth = first.world.captureRootCheckpoint();
  const exact = await installSiteProviders([...providers].reverse(), programs, edition);
  expect(exact.metadata.lock).toBe(kit.metadata.lock);
  const open = WorldJournal.recover(first.root, structuredClone(savedBirth));
  const birth = await restoreSite(open, undefined, exact);
  const supportDecision = birth.decisions.find((d) => d.id === reachable);
  const grounded = supportDecision?.supports[0];
  assert(grounded);
  expect(grounded).toMatchObject({
    rule: "safehandling:seated",
    grounding: { owner: work, member: seat },
  });
  expect(birth.plan.placed.find((r) => r.id === reachable)).toMatchObject({
    form: "props:Hamper",
    style: finish,
    at: [4, 5],
  });
  const group = birth.request.populations?.[0];
  if (count)
    expect(group).toEqual({
      role: "shared-store",
      min: 4,
      max: 4,
      members: [distant, reachable],
      ids: [distant, reachable, "shared-store", "population.1"],
    });
  else expect(group).toBeUndefined();
  const allAssets = open.read().occupancy(siteFrame, 20).assets;
  const [terrain] = open.read().byType("site:Surface", undefined, 2);
  assert(terrain);
  const append = {
    ...first.draft,
    commandId: "source-core:activate-light",
    expectedRevision: 1,
    shapes: {},
    entities: [
      { id: "surface", type: "site:Surface", reuse: "existing-only", worldRef: terrain.id },
      {
        id: "stall-alias",
        type: "site:Stall",
        reuse: "existing-only",
        worldRef: "site:retained-stall",
      },
      {
        id: "lamp-alias",
        type: "site:Lamp",
        reuse: "existing-only",
        worldRef: "site:retained-lamp",
      },
    ],
    constraints: [
      author.require(
        "relate",
        supportRelation,
        author.ref("stall-alias"),
        author.ref("lamp-alias"),
      ),
      author.require("use", "site:use.light", author.ref("lamp-alias")),
    ],
  };
  const host = new InstalledLayoutRegistry([siteLayoutCapability(exact)]);
  const refused = WorldJournal.recover(first.root, structuredClone(savedBirth));
  const before = refused.snapshot();
  const invalid = {
    ...append,
    commandId: "source-core:unproved-new-grounding",
    entities: [
      { id: "surface", type: "site:Surface", reuse: "existing-only", worldRef: terrain.id },
      { id: "table-alias", type: "site:Table", reuse: "existing-only", worldRef: "site:" + work },
      {
        id: "seat-alias",
        type: "site:Bench",
        reuse: "existing-only",
        worldRef: "site:unused-seat",
      },
    ],
    constraints: [
      author.require("activate-work", "site:use.work", author.ref("table-alias")),
      author.require(
        "attach-new-seat",
        supportRelation,
        author.ref("table-alias"),
        author.ref("seat-alias"),
      ),
    ],
  };
  expect(await host.handle(refused, canonicalJson(invalid), signal)).toMatchObject({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(refused.read()).toBe(before.view);
  expect(refused.head()).toBe(before.head);
  expect(refused.batchAtRevision(2)).toBeUndefined();

  const added = await host.handle(open, canonicalJson(append), signal);
  expect(added, canonicalJson(added)).toMatchObject({
    kind: "Committed",
    outcome: {
      revision: 2,
      bindings: { "stall-alias": "site:retained-stall", "lamp-alias": "site:retained-lamp" },
    },
  });
  const saved = open.captureRootCheckpoint();
  expect(saved.batches[0]).toEqual(savedBirth.batches[0]);
  expect(saved.batches[1]?.events.map(({ kind }) => kind).sort()).toEqual([
    "Constraint.Append",
    "Relation.Add",
  ]);
  const cold = WorldJournal.recover(first.root, structuredClone(saved));
  const result = await restoreSite(cold, undefined, exact);
  expect(result.plan).toEqual(birth.plan);
  expect(result.request.populations).toEqual(birth.request.populations);
  if (group) {
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(
        result.plan,
        detail,
        0,
        result.plan.size,
        undefined,
        exact.stock,
      );
      const observed = new Set(
        mesh.batches.flatMap((batch) => batch.parts.map((part) => part.owner)),
      );
      expect(group.ids.every((id) => observed.has(id))).toBe(true);
    }
  }
  expect(result.decisions.find((d) => d.id === reachable)).toEqual(supportDecision);
  expect(result.decisions.find((d) => d.id === "retained-lamp")?.uses).toContain("site:Light");
  expect(cold.read().occupancy(siteFrame, 20).assets).toEqual(allAssets);
  expect(cold.captureRootCheckpoint()).toEqual(saved);

  if (group) {
    const changedBirth = await altered(savedBirth, (record) => {
      const request = { ...record.request, populations: [{ ...group, max: 5 }] };
      expect(verifySite(request, record.plan, exact.stock)).toBe(true);
      return { ...record, request };
    });
    await expect(
      restoreSite(WorldJournal.recover(first.root, changedBirth), undefined, exact),
    ).rejects.toThrow("RejectedAssignment");
  }

  const stripped = await altered(savedBirth, (record) => {
    const copy = { ...record };
    delete copy.siteSource;
    return copy;
  });
  await expect(
    restoreSite(WorldJournal.recover(first.root, stripped), undefined, exact),
  ).rejects.toThrow("Unsupported");

  const [genesis, appendix] = saved.batches;
  assert(genesis && appendix);
  // Reseal a physically consistent forbidden addition. Even an authentic
  // old grounding cannot authorize a second support with a fresh source ID.
  // The retained proof check rejects it after the ordinary survey validation.
  const forgedAppend = async (
    edit: (facts: Omit<SiteRecord, "plan">) => Omit<SiteRecord, "plan">,
  ) => {
    const events = await Promise.all(
      appendix.events.map(async (event) => {
        if (event.kind !== "Constraint.Append") return event;
        const name = "site:Obligations";
        const body = event.constraint.data[name] as { readonly facts: Omit<SiteRecord, "plan"> };
        expect(Object.hasOwn(body.facts, "siteSource")).toBe(false);
        const facts = edit(body.facts);
        expect(verifySite(facts.request, birth.plan, exact.stock)).toBe(true);
        const data = { [name]: { ...body, facts } };
        return {
          ...event,
          constraint: { ...event.constraint, data, digest: await canonicalHash(data) },
        };
      }),
    );
    return { ...saved, batches: [genesis, { ...appendix, events }] };
  };
  const unsupported = await forgedAppend((facts) => ({
    ...facts,
    decisions: facts.decisions.map((decision) =>
      decision.id === reachable
        ? {
            ...decision,
            supports: [...decision.supports, { ...grounded, source: "unverified-reason" }],
          }
        : decision,
    ),
  }));
  await expect(
    restoreSite(WorldJournal.recover(first.root, unsupported), undefined, exact),
  ).rejects.toThrow("RejectedAssignment");

  if (group) {
    // A valid, already-present bench replaces the generated storage in
    // the claimed roster. The geometry still fits but lineage is exact.
    const wrongMember = await forgedAppend((facts) => ({
      ...facts,
      request: {
        ...facts.request,
        populations: [{ ...group, ids: [distant, reachable, "shared-store", "unused-seat"] }],
      },
    }));
    await expect(
      restoreSite(WorldJournal.recover(first.root, wrongMember), undefined, exact),
    ).rejects.toThrow("Changed retained geometry");
  }
}

it(
  "retains the exact grounded birth through one ordinary direct successor appendix from cold",
  () => successorAppend(retainedSourceSiteCore),
  20_000,
);

it(
  "retains four exact members through one ordinary counted successor appendix from cold",
  () => successorAppend(countedRetainedSourceSiteCore, [4, 4]),
  20_000,
);
