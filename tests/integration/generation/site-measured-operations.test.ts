import { expect, it } from "vitest";
import {
  author,
  canonicalHash,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { installGenerationPacks, type GenerationPack } from "@scenurgy/generation/installation";
import type { LinkedSemantics } from "@scenurgy/generation/planning";
import { defineRule, ensureExists, entity, quantity, require as need } from "@scenurgy/rule-sdk";
import furniture from "@scenurgy/furniture-pack/site-stock";
import {
  stockExtents,
  validSiteMeasurements,
  verifySite,
  supportRelation,
  type SiteMeasuredTarget,
  type SiteRequest,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  type SiteProviderLink,
  type SiteProviderPack,
  type SiteRecord,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type WorldReplayCheckpoint } from "@scenurgy/world";
import { altered } from "../settlement/site-source";
import { payload } from "../../../apps/client/compute/site/packet";

const ownerType = "displaywork:Display";
const mount = "displaywork:Mount";
const compactDesign = "displaywork:short-design";
const operation = "caseaudit:minimumEnvelope";
const unlinked = "caseaudit:unlinked";
const local = "north-bank-retail";
const signal = new AbortController().signal;
const style = { period: 0.52, richness: 0.35, hue: 18 };

function realFurniture(): SiteProviderPack {
  const recipes = ["LinenChest", "Bookcase"].map((name, index): SiteProviderLink => {
    const source = furniture.recipes.find((row) => row.form === "furnish:" + name);
    if (!source?.parcel) throw Error("Missing furniture stock");
    const id = index === 0 ? "compact" : "upright";
    return {
      ...source,
      form: "displaywork:" + id,
      provider: "displaywork:build." + id,
      type: ownerType,
      ...(index === 0 && { design: compactDesign }),
      parcel: {
        ...source.parcel,
        affinity: index === 0 ? style : { period: 0.1, richness: 0.95 },
      },
    };
  });
  const counter = furniture.recipes.find((row) => row.form === "furnish:WritingDesk");
  if (!counter) throw Error("Missing native counter");
  recipes.push({
    ...counter,
    form: mount,
    type: mount,
    provider: "displaywork:build.mount",
    services: [mount],
  });
  return {
    namespace: "displaywork",
    version: "1.0.0",
    symbols: [
      {
        id: ownerType,
        kind: "type",
        label: "Measured furniture display",
        parents: ["site:Storage"],
      },
      { id: mount, kind: "type", label: "Counter with optional display" },
      {
        id: "displaywork:use.mount",
        kind: "operation",
        label: "Use a counter for a display",
        signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
      },
      {
        id: compactDesign,
        kind: "design",
        label: "Exactly the short chest",
        design: { type: ownerType, edition: "v1" },
      },
      ...recipes.map((r) => ({
        id: r.provider,
        kind: "provider" as const,
        label: "Build " + r.form,
        outputs: [r.type],
      })),
    ],
    recipes,
    uses: [{ type: mount, operation: "displaywork:use.mount" }],
    contacts: [{ parent: mount, dependency: "site:Storage" }],
  };
}

type ReaderMode = "real" | "noEvidence" | "cannotRead" | "wrongSignature";

function independentReader(reads: number[], mode: ReaderMode = "real"): SiteProviderPack {
  const measurement = {
    kind: "operation" as const,
    label: "Require a minimum actual vertical envelope",
    signature: {
      args: [
        { kind: "entity" as const },
        { kind: "number" as const, dimension: "length" as const },
      ],
      result: { kind: "boolean" as const },
    },
  };
  return {
    namespace: "caseaudit",
    version: "1.0.0",
    symbols: [
      { id: operation, ...measurement },
      { id: unlinked, ...measurement },
    ].map((entry) =>
      mode === "wrongSignature" && entry.id === operation
        ? { ...entry, signature: { ...entry.signature, args: [{ kind: "entity" }] } }
        : entry,
    ),
    recipes: [],
    assessments: [
      {
        id: "caseaudit:reader",
        description: "Independently measures both realized furniture LODs",
        version: mode,
        measures: [{ operation, ownerType: "site:Storage" }],
        project(_request, _candidate, targets) {
          if (mode === "noEvidence") return;
          return {
            goals: [],
            methods: new Map(
              targets?.map((target) => [
                target.key,
                [
                  {
                    id: "caseaudit:height",
                    cost: 0,
                    propose() {
                      if (mode === "cannotRead")
                        return { kind: "Unresolved", reason: "IncompleteContext" };
                      const height = minimumHeight(target);
                      reads.push(height);
                      return { kind: "Produced", value: height >= target.metres };
                    },
                    // A successfully sampled value need not imply the predicate passed.
                    // The common coordinator must insist on positive Boolean evidence.
                    verify: () => true,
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

function minimumHeight({ bounds }: SiteMeasuredTarget) {
  return Math.min(bounds.near.max[1] - bounds.near.min[1], bounds.far.max[1] - bounds.far.min[1]);
}

function place(form: SiteSketch["items"][number]["form"] = ownerType, id = local): SiteSketch {
  return {
    size: 9,
    cellSize: 3,
    items: [{ id, form, pin: [4, 4] }],
    links: [],
    samples: [],
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    style,
  };
}

async function standard(
  packs: readonly SiteProviderPack[],
  sketch: SiteSketch,
  threshold?: number,
  op = operation,
  setup?: {
    readonly semantics: readonly LinkedSemantics[];
    readonly draft?: (draft: GenerationDraft) => GenerationDraft;
  },
) {
  const installation = await installSiteProviders(packs, setup?.semantics);
  const head = {
    world: parseDurableId("review:role-measure", ""),
    timeline: parseDurableId("review:history", ""),
    seed: parseWorldSeed(413),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
    catalog: installation.metadata.lock,
  };
  const journal = new WorldJournal(head);
  const base = siteDraft(head, sketch);
  const command = setup?.draft?.(base) ?? base;
  const target = sketch.items[0]?.id;
  if (!target) throw Error("Missing Director role");
  const exact =
    threshold === undefined
      ? command
      : {
          ...command,
          constraints: [
            ...command.constraints,
            author.require("author.height", op, author.ref(target), {
              value: threshold,
              unit: "cm",
            }),
          ],
        };
  const writer = await siteGeneration(journal, undefined, { installation });
  const result = await writer.handle(exact, signal);
  return { installation, head, journal, result };
}

it("composes independent native furniture and a typed physical rule via ordinary World.Generate and cold restore", async () => {
  const reads: number[] = [];
  const supplier = realFurniture();
  const reader = independentReader(reads);
  const baseline = await standard([supplier, reader], place());
  expect(baseline.result).toMatchObject({ kind: "Committed" });
  expect(
    (await restoreSite(baseline.journal, undefined, baseline.installation)).plan.placed[0]?.form,
  ).toBe("displaywork:compact");
  expect(reads).toHaveLength(0);

  const { journal, head, result } = await standard([reader, supplier], place(), 160);
  expect(result).toMatchObject({ kind: "Committed" });
  expect(reads[0]).toBeLessThan(1.6);
  expect(reads.at(-1)).toBeGreaterThan(1.6);
  expect(journal.batches(undefined, 4)).toHaveLength(1);
  const exact = await installSiteProviders([supplier, reader]);
  const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
  const restored = await restoreSite(cold, undefined, exact);
  expect(restored.request.measurements).toEqual([{ operation, role: local, metres: 1.6 }]);
  const picked = restored.plan.placed[0];
  if (!picked) throw Error("Missing accepted furniture owner");
  expect(picked).toMatchObject({ id: local, form: "displaywork:upright", at: [4, 4] });
  const heights = { near: -Infinity, far: -Infinity };
  const lows = { near: Infinity, far: Infinity };
  expect(
    stockExtents(
      picked,
      restored.request.cellSize,
      restored.request.seed,
      undefined,
      exact.stock,
      (_part, points, lod, _material, approachOnly) => {
        if (approachOnly) return;
        for (const point of points) {
          heights[lod] = Math.max(heights[lod], point[1]);
          lows[lod] = Math.min(lows[lod], point[1]);
        }
      },
    ),
  ).toBeDefined();
  expect(heights.near - lows.near).toBeGreaterThan(1.6);
  expect(heights.far - lows.far).toBeGreaterThan(1.6);

  const saved = journal.captureRootCheckpoint();
  for (const edit of ["lower", "omit-measurement", "omit-source"] as const) {
    const counterfeit = await altered(saved, (record) => {
      const {
        request: { measurements, ...base },
        plan,
        edges,
        decisions,
      } = record;
      if (!measurements?.[0]) throw Error("Missing authored measurement");
      const changed =
        edit === "lower" ? { ...base, measurements: [{ ...measurements[0], metres: 0.1 }] } : base;
      // This is a physically sound offer, with its cooked Asset.Bind digest
      // recomputed. Verification fails only because exact authoring diverged.
      expect(verifySite(changed, plan, exact.stock)).toBe(true);
      return edit === "omit-source"
        ? { request: changed, plan, edges, decisions }
        : { ...record, request: changed };
    });
    const recovered = WorldJournal.recover(head, counterfeit);
    await expect(restoreSite(recovered, undefined, exact)).rejects.toThrow();
  }
  expect(payload({ op: "plan", request: restored.request })).toMatchObject({
    request: { measurements: [{ operation, role: local, metres: 1.6 }] },
  });
  expect(() =>
    payload({
      op: "plan",
      request: { ...restored.request, measurements: [{ operation, role: local, metres: -1 }] },
    }),
  ).toThrow();

  // The same physical rule has no knowledge of the user's role spelling.
  const alternate = await standard([supplier, reader], place(ownerType, "wall-stock"), 159);
  expect(alternate.result).toMatchObject({ kind: "Committed" });
  expect(
    (await restoreSite(alternate.journal, undefined, alternate.installation)).plan.placed[0],
  ).toMatchObject({ id: "wall-stock", form: "displaywork:upright" });
});

it("never issues events for a missing reader, wrong owner, unlinked predicate or physical contradiction", async () => {
  const supplier = realFurniture();
  const reader = independentReader([]);
  const attempts = await Promise.all([
    standard([supplier, reader], place(), 405),
    standard([supplier, reader], place("rock"), 10),
    standard([supplier, reader], place(), 160, unlinked),
    standard([supplier, independentReader([], "noEvidence")], place(), 160),
    standard([supplier, independentReader([], "cannotRead")], place(), 160),
  ]);
  expect(attempts[0].result).toMatchObject({ kind: "Unresolved" });
  expect(attempts[1].result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(attempts[2].result).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  expect(attempts[3].result).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(attempts[4].result).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  for (const { journal } of attempts) {
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 4)).toEqual([]);
  }
  await expect(
    installSiteProviders([supplier, independentReader([], "wrongSignature")]),
  ).rejects.toThrow("requires one owned");
});

it("only serializes closed measurement data", () => {
  const row = { operation, role: local, metres: 1.6 };
  expect(validSiteMeasurements([row])).toBe(true);
  const malformed: unknown[] = [
    [row, row],
    [{ ...row, metres: Infinity }],
    [{ ...row, assertion: true }],
    [{ ...row, role: "other/role" }],
    [row, null],
    [],
  ];
  for (const candidate of malformed) expect(validSiteMeasurements(candidate)).toBe(false);
});

const ruleSource = "tests/integration/generation/site-measured-operations.test.ts";
const installedOwner = "book-counter";

/** @param packs - Separated physical suppliers and measuring authority.
 * @param threshold - Hard authored policy operand in centimetres. @param pinned - Declare reader dependency.
 * @returns Independently compiled ordinary Rule SDK semantics, not a second solver or custom predicate. */
async function displayPolicy(packs: readonly SiteProviderPack[], threshold: number, pinned = true) {
  const base = await installSiteProviders(packs);
  const readerPin = base.metadata.packPin("caseaudit"),
    stockPin = base.metadata.packPin("displaywork");
  if (!readerPin || !stockPin) throw Error("Missing cross-pack pins");
  const counter = entity("displayMount", mount);
  const cabinet = ensureExists("displaypolicy:display", ownerType, {
    owner: counter,
    via: supportRelation,
  });
  const policy: GenerationPack = {
    id: "displaypolicy",
    semantics: () =>
      Promise.resolve([
        {
          namespace: "displaypolicy",
          version: "1.0.0",
          pack: "Reviewed display policy",
          source: ruleSource,
          dependencies: [base.pin, stockPin, ...(pinned ? [readerPin] : [])],
          rules: [
            defineRule({
              id: "displaypolicy:display",
              name: "Provide a viable display",
              description: "A counter needs a display with a physically measured minimum height.",
              source: ruleSource,
              match: counter,
              then: [
                cabinet,
                need("support", supportRelation, counter, cabinet),
                need("physical-height", operation, cabinet, quantity(threshold, "cm")),
              ],
            }),
          ],
          predicates: [],
        },
      ]),
  };
  return { semantics: await installGenerationPacks([policy]).semantics("site:setting") };
}

it("replays an installed policy's implicit service and measured geometry from the original receipt", async () => {
  const observations: number[] = [];
  const packs = [realFurniture(), independentReader(observations)];
  const policy = await displayPolicy(packs, 160);
  const placed = place(mount, installedOwner);
  const { journal, result, head } = await standard(packs, placed, undefined, undefined, policy);
  expect(result).toMatchObject({ kind: "Committed" });
  expect(observations[0]).toBeLessThan(1.6);
  expect(observations.at(-1)).toBeGreaterThan(1.6);
  const saved = journal.captureRootCheckpoint();
  const kit = await installSiteProviders([...packs].reverse(), policy.semantics);
  const record = await restoreSite(
    WorldJournal.recover(head, structuredClone(saved)),
    undefined,
    kit,
  );
  const display = record.plan.placed.find((item) => item.id !== installedOwner);
  if (!display) throw Error("Missing derived display role");
  expect(display.form).toBe("displaywork:upright");
  expect(record.plan.placed.find((item) => item.id === installedOwner)?.at).toEqual([4, 4]);
  expect(record.request.measurements).toEqual([{ role: display.id, operation, metres: 1.6 }]);
  expect(record.edges).toEqual([
    { from: "site:" + installedOwner, to: "site:" + display.id, relation: supportRelation },
  ]);
  expect(record.decisions.find((d) => d.id === display.id)?.supports).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ rule: "displaypolicy:display", source: installedOwner }),
    ]),
  );
  for (const alteration of ["erase-effect", "relax-threshold", "replace-endpoint"] as const) {
    const forged = await altered(saved, ({ request, ...proof }) => {
      const source = proof.siteSource?.ir;
      if (!source) throw Error("Missing authenticated roots");
      expect(source.entities.some((r) => r.id === display.id)).toBe(false);
      expect(
        source.constraints.some(
          (c) => c.expression.kind === "call" && c.expression.op === operation,
        ),
      ).toBe(false);
      const { measurements, ...base } = request;
      const effect = measurements?.[0];
      if (!effect) throw Error("No measurement");
      const edited =
        alteration === "erase-effect"
          ? base
          : {
              ...base,
              measurements: [
                {
                  ...effect,
                  ...(alteration === "relax-threshold"
                    ? { metres: 0.05 }
                    : { role: installedOwner }),
                },
              ],
            };
      if (alteration !== "replace-endpoint")
        expect(verifySite(edited, proof.plan, kit.stock)).toBe(true);
      return { ...proof, request: edited };
    });
    await expect(restoreSite(WorldJournal.recover(head, forged), undefined, kit)).rejects.toThrow();
  }
  const changedPolicy = await displayPolicy(packs, 5);
  const changedLock = await installSiteProviders(packs, changedPolicy.semantics);
  await expect(
    restoreSite(WorldJournal.recover(head, saved), undefined, changedLock),
  ).rejects.toThrow("Unsupported site edition");
});

it("preserves explicit supplier designs and refuses an ambiguous or unauthorized derivation without writing", async () => {
  const packs = [realFurniture(), independentReader([])];
  const policy = await displayPolicy(packs, 160);
  const unable = await displayPolicy(packs, 430);
  const unsigned = await displayPolicy(packs, 160, false);
  await expect(installSiteProviders(packs, unsigned.semantics)).rejects.toThrow(
    "exact physical reader pin",
  );
  const origin = place(mount, installedOwner);
  const pinned: SiteSketch = {
    ...origin,
    items: [...origin.items, { id: "explicit-stock", form: ownerType, pin: [4, 5] }],
    links: [{ kind: "servedBy", from: installedOwner, to: "explicit-stock" }],
  };
  const withShortDesign = {
    ...policy,
    draft: (draft: GenerationDraft) => ({
      ...draft,
      entities: draft.entities.map((r) =>
        r.id === "explicit-stock" ? { ...r, design: compactDesign } : r,
      ),
    }),
  };
  const pinnedResult = await standard(packs, pinned, undefined, undefined, withShortDesign);
  expect(pinnedResult.result).toMatchObject({ kind: "Unresolved", reason: "SearchExhausted" });
  const alwaysFails = await standard(packs, origin, undefined, undefined, unable);
  expect(alwaysFails.result).toMatchObject({ kind: "Unresolved" });
  const semanticAmbiguity = await standard(
    packs,
    {
      ...pinned,
      items: [...pinned.items, { id: "second-stock", form: ownerType, pin: [5, 4] }],
      links: [...pinned.links, { kind: "servedBy", from: installedOwner, to: "second-stock" }],
    },
    undefined,
    undefined,
    policy,
  );
  expect(semanticAmbiguity.result).toMatchObject({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  for (const outcome of [pinnedResult, alwaysFails, semanticAmbiguity]) {
    expect(outcome.journal.head().revision).toBe(0);
    expect(outcome.journal.batches(undefined, 1)).toEqual([]);
  }
}, 12_000);

const heldDisplay = "retained-display";
const alternateDisplay = "other-display";
const alias = "selected-stock";

/** @returns Two actual native bookcases in an ordinary genesis, with distinct owners but
 * equal capability. The second can physically satisfy a forged retarget as well. */
async function measuredOccupied() {
  const packs = [realFurniture(), independentReader([])];
  const initial = place(ownerType, heldDisplay);
  return standard(
    packs,
    {
      ...initial,
      items: [...initial.items, { id: alternateDisplay, form: ownerType, pin: [6, 4] }],
    },
    160,
    operation,
    {
      semantics: [],
      draft: (draft) => ({
        ...draft,
        constraints: [
          ...draft.constraints,
          author.require("second.minimum", operation, author.ref(alternateDisplay), 1.6),
        ],
      }),
    },
  );
}

/** @param world - Actual immutable current writer head.
 * @param metres - Exact new requirement. @param dependent - Add an independently built counter.
 * @returns The ordinary reviewed amendment with an explicit prior-revision and owner pin. */
function measuredAmendment(
  world: WorldJournal,
  metres: number,
  dependent = false,
): GenerationDraft {
  const head = world.head();
  const ground = world.read().byType("site:Surface", undefined, 2)[0];
  if (!ground) throw Error("No containing survey");
  return {
    ...siteDraft(head, place()),
    expectedRevision: head.revision,
    commandId: dependent ? "review:add-dependent" : "review:measure-stock",
    entities: [
      { id: "at-survey", type: "site:Surface", reuse: "existing-only", worldRef: ground.id },
      { id: alias, type: ownerType, reuse: "existing-only", worldRef: "site:" + heldDisplay },
      ...(dependent ? [{ id: "new-counter", type: mount, reuse: "new" as const }] : []),
    ],
    constraints: [
      author.require("require.actual-height", operation, author.ref(alias), metres),
      ...(dependent
        ? [
            author.require(
              "use-display",
              supportRelation,
              author.ref("new-counter"),
              author.ref(alias),
            ),
          ]
        : []),
    ],
    shapes: {},
  };
}

it("records immutable stock measurements, then adds a dependent without binding the old stock again", async () => {
  const { result, head, journal, installation } = await measuredOccupied();
  expect(result).toMatchObject({ kind: "Committed" });
  const prior = await restoreSite(journal, undefined, installation);
  const durable = parseDurableId("site:" + heldDisplay, "");
  const oldBinding = journal.read().asset(durable);
  if (!oldBinding) throw Error("Missing independently bound bookcase");
  const writer = await siteGeneration(journal, undefined, {
    installation,
    recordConstraints: true,
  });
  // An unresolved delivery can leave a protocol claim pending. Test the domain
  // rollback on a cold twin, separately from saving the accepted revisions.
  const rejected = WorldJournal.recover(head, journal.captureRootCheckpoint());
  const refusedWriter = await siteGeneration(rejected, undefined, {
    installation,
    recordConstraints: true,
  });
  const denied = await refusedWriter.handle(
    { ...measuredAmendment(rejected, 4.1), commandId: "review:impossible" },
    signal,
  );
  expect(denied).toMatchObject({ kind: "Unresolved" });
  expect(rejected.head().revision).toBe(1);
  expect(rejected.read().asset(durable)).toEqual(oldBinding);
  expect(rejected.batches(undefined, 10)).toHaveLength(1);

  const measured = measuredAmendment(journal, 1.7);
  expect(await writer.handle(measured, signal)).toMatchObject({
    kind: "Committed",
    outcome: { bindings: { [alias]: durable }, revision: 2 },
  });
  expect(journal.batchAtRevision(2)?.events.map((e) => e.kind)).toEqual(["Constraint.Append"]);
  expect(journal.read().asset(durable)).toEqual(oldBinding);
  const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
  const middle = await restoreSite(cold, undefined, installation);
  expect(middle.plan).toEqual(prior.plan);
  expect(middle.request.measurements).toEqual([
    ...(prior.request.measurements ?? []),
    { operation, role: heldDisplay, metres: 1.7 },
  ]);
  const restarted = await siteGeneration(cold, undefined, {
    installation,
    recordConstraints: true,
  });
  expect(await restarted.handle(measured, signal)).toMatchObject({ kind: "GenerationFinalized" });

  const second = await restarted.handle(measuredAmendment(cold, 1.72, true), signal);
  expect(second).toMatchObject({
    kind: "Committed",
    outcome: { bindings: { [alias]: durable, "new-counter": "site:new-counter" }, revision: 3 },
  });
  expect(cold.batchAtRevision(3)?.events.map((e) => e.kind)).toEqual([
    "Entity.Genesis",
    "Relation.Add",
    "Asset.Bind",
  ]);
  expect(cold.read().asset(durable)).toEqual(oldBinding);
  const recovered = WorldJournal.recover(head, structuredClone(cold.captureRootCheckpoint()));
  const final = await restoreSite(recovered, undefined, installation);
  expect(final.edges).toContainEqual({
    from: "site:new-counter",
    to: durable,
    relation: supportRelation,
  });
  expect(final.plan.placed.find((piece) => piece.id === heldDisplay)).toEqual(
    prior.plan.placed.find((piece) => piece.id === heldDisplay),
  );
  expect(final.plan.placed.find((piece) => piece.id === "new-counter")?.form).toBe(mount);
  expect(final.request.measurements).toEqual([
    ...(middle.request.measurements ?? []),
    { operation, role: heldDisplay, metres: 1.72 },
  ]);
});

it("rejects changed thresholds and aliases even when the revised appendix digest and both physical bodies are valid", async () => {
  const { head, journal, installation } = await measuredOccupied();
  const writer = await siteGeneration(journal, undefined, {
    installation,
    recordConstraints: true,
  });
  const request = measuredAmendment(journal, 1.7);
  const maybe = request.entities.map(({ worldRef, ...role }) => ({
    ...role,
    ...(role.id !== alias && worldRef !== undefined && { worldRef }),
  }));
  const rejected = WorldJournal.recover(head, journal.captureRootCheckpoint());
  const refusedWriter = await siteGeneration(rejected, undefined, {
    installation,
    recordConstraints: true,
  });
  const inexact = await refusedWriter.handle(
    { ...request, commandId: "review:inexact", entities: maybe },
    signal,
  );
  expect(inexact).toMatchObject({ kind: "Unresolved" });
  expect((await writer.handle(request, signal)).kind).toBe("Committed");
  const saved = journal.captureRootCheckpoint();
  const stable = await restoreSite(journal, undefined, installation);
  for (const edit of [
    "drop-old-threshold",
    "relax-new-threshold",
    "retarget",
    "strip-source",
  ] as const) {
    const forged = await changeMeasuredAppendix(
      saved,
      (facts) => {
        const { siteSource, ...plain } = facts;
        if (!siteSource) throw Error("Missing exact typed amendment");
        expect(siteSource.ir.entities.find((r) => r.id === alias)?.worldRef).toBe(
          "site:" + heldDisplay,
        );
        const items = facts.request.measurements ?? [];
        const changed: SiteRequest = {
          ...facts.request,
          measurements: items.flatMap((proof) =>
            edit === "drop-old-threshold" && proof.role === heldDisplay && proof.metres === 1.6
              ? []
              : [
                  proof.metres === 1.7 && edit === "relax-new-threshold"
                    ? { ...proof, metres: 1.61 }
                    : proof.metres === 1.7 && edit === "retarget"
                      ? { ...proof, role: alternateDisplay }
                      : proof,
                ],
          ),
        };
        expect(verifySite(changed, stable.plan, installation.stock)).toBe(true);
        return edit === "strip-source" ? plain : { ...facts, request: changed };
      },
      edit === "retarget" ? "site:" + alternateDisplay : undefined,
    );
    await expect(
      restoreSite(WorldJournal.recover(head, forged), undefined, installation),
    ).rejects.toThrow();
  }
});

async function changeMeasuredAppendix(
  saved: WorldReplayCheckpoint,
  change: (facts: Omit<SiteRecord, "plan">) => Omit<SiteRecord, "plan">,
  retarget?: string,
): Promise<WorldReplayCheckpoint> {
  const type = "site:Obligations";
  let amended = 0;
  const batches = await Promise.all(
    saved.batches.map(async (batch) => {
      const changeAlias =
        retarget !== undefined && batch.revision === 2
          ? { [alias]: parseDurableId(retarget, "") }
          : undefined;
      return {
        ...batch,
        events: await Promise.all(
          batch.events.map(async (event) => {
            if (event.kind !== "Constraint.Append" || event.constraint.type !== type) return event;
            const { constraint } = event;
            const body = constraint.data[type] as
              | {
                  readonly facts: Omit<SiteRecord, "plan">;
                  readonly bindings: Record<string, string>;
                }
              | undefined;
            if (!body) throw Error("Missing occupied constraint");
            ++amended;
            const data = {
              ...constraint.data,
              [type]: {
                ...body,
                facts: change(body.facts),
                ...(changeAlias && { bindings: { ...body.bindings, ...changeAlias } }),
              },
            };
            return {
              ...event,
              constraint: { ...constraint, data, digest: await canonicalHash(data) },
            };
          }),
        ),
      };
    }),
  );
  expect(amended).toBe(1);
  return { ...saved, batches };
}
