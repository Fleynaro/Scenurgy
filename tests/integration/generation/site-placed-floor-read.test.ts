import {
  applyPose,
  decodePlacedFloorRead,
  placedFloorSupportQuery,
  validatePreparedAsset,
  type InstalledProvider,
  type LocalPose,
  type ProviderInput,
  type ProviderResult,
  type ProviderData,
} from "@scenurgy/asset-sdk";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { fitWorkroom } from "@scenurgy/buildings-pack/workroom-fit-out";
import {
  author,
  canonicalHash,
  GenerationGateway,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { furnitureSiteV1 } from "@scenurgy/furniture-pack/site-stock";
import {
  executeSpecialists,
  InstalledLayoutRegistry,
  measureStaticPlacement,
  placedFloorSource,
  verifyPlacedFloorUseBinding,
  type GenerationExecution,
  type PlacedFloorLease,
  type PlacedFloorUseLease,
} from "@scenurgy/generation";
import {
  functionalInteriorManifest,
  linkInteriorChair,
  linkInteriorTable,
} from "@scenurgy/interior-pack";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { workroomRooms } from "@scenurgy/levels-pack/workroom-site-stock";
import { supportRelation, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  restoreSiteFloor,
  restoreSiteFloorClearance,
  restoreSiteFloorUse,
  retainedSourceSiteCore,
  siteAuthority,
  siteDraft,
  siteGeneration,
  siteLayoutCapability,
  type SiteFloorClearanceDemand,
  type SiteFloorDemand,
  type SiteFloorUseDemand,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import {
  linkWorkroomSemantics,
  siteWorkroomType,
  siteWorkroomUse,
  workroomSitePack,
} from "@scenurgy/settlement-pack/specialists/workroom";
import { WorldJournal, type AssetBinding, type WorldHead } from "@scenurgy/world";
import { assert, expect, it } from "vitest";

const signal = new AbortController().signal;
const chair = parseSymbol("interior:joineryChair", ""),
  output = parseSymbol("interior:Chair", ""),
  table = parseSymbol("interior:joineryTable", ""),
  tableOutput = parseSymbol("interior:Table", ""),
  receiver = parseDurableId("annexe:looseSeat", "");

/** Real independently linked Asset SDK joinery receiver. Declare it as external
 * stock, so the Site solver cannot run it or treat its output as a Site form. */
const readOnlyStock: SiteProviderPack = {
  namespace: functionalInteriorManifest.namespace,
  version: "1.2.1",
  symbols: functionalInteriorManifest.symbols.map((s) =>
    s.id !== chair ? s : { ...s, planReads: [placedFloorSupportQuery.contract] },
  ),
  recipes: [],
  externalStock: [
    { provider: chair, output, version: "joinery/floor-read/test" },
    { provider: table, output: tableOutput, version: "joinery/table/test" },
  ],
};

/** Independently linked receiver can advertise the same query without
 * acquiring another receiver's already measured exact scope. */
const dualReadOnlyStock: SiteProviderPack = {
  ...readOnlyStock,
  version: "1.2.2-dual-reader-control",
  symbols: readOnlyStock.symbols.map((symbol) =>
    symbol.id !== table ? symbol : { ...symbol, planReads: [placedFloorSupportQuery.contract] },
  ),
};

const samples = [
  { name: "quiet", seed: 823190, pin: [11, 8], compact: true, width: 1.62, delta: 0.09 },
  { name: "receiving", seed: 942801, pin: [9, 10], compact: false, width: 1.86, delta: 0.045 },
] as const;

type Sample = (typeof samples)[number];

/** @param dropFarContact - Compile an intentionally incomplete alternative
 * supplier under its own manifest. Geometry and the optimistic original
 * verifier still see the panel; only the actual detached far tier lacks proof.
 * @param allowNativeAppend - Use the historical ordinary plan ABI, which can add local stock.
 * @param receivers - Independently loaded SDK pin for this held-out case.
 * @returns Both real producers and the external read-only receiver in one exact lock. */
async function installed(
  dropFarContact = false,
  allowNativeAppend = false,
  receivers = readOnlyStock,
) {
  const core = allowNativeAppend ? undefined : retainedSourceSiteCore;
  const only = await installSiteProviders([workroomSitePack], [], core);
  const contract = only.metadata.packPin(workroomSitePack.namespace);
  assert(contract);
  const original = workroomRooms(contract);
  const nativePart = original.contacts?.find((c) => c.interior)?.interior?.surface;
  assert(nativePart);
  const rooms: SiteProviderPack = dropFarContact
    ? {
        ...original,
        version: "1.1.2-far-contact-control",
        recipes: original.recipes.map((row) => ({
          ...row,
          version: row.version + "/far-contact-control",
          build(frame, item, w, d, seed, access, debit) {
            if (access || frame.mesh.detail !== "far" || item.floors !== 1) {
              row.build(frame, item, w, d, seed, access, debit);
              return;
            }
            const emitted: typeof frame.mesh = {
              ...frame.mesh,
              face(...args) {
                // This support quad carries no flight annotation. Drop only the
                // declared native solid membership, after the unchanged optical field.
                if (args[1] === nativePart) args.length = 9;
                frame.mesh.face(...args);
              },
            };
            // Preserve the native constructor and all Stock operations. A relative
            // child inherits the same patched sink because it reads `this.mesh`.
            const filtered = new Proxy(frame, {
              get(target, field, guest): unknown {
                return field === "mesh" ? emitted : Reflect.get(target, field, guest);
              },
            });
            row.build(filtered, item, w, d, seed, access, debit);
          },
        })),
      }
    : original;
  return installSiteProviders(
    [workroomSitePack, fitWorkroom(partitions, contract), rooms, furnitureSiteV1, receivers],
    await linkWorkroomSemantics(only.pin, contract),
    core,
  );
}

/** @param kit - Exact link; no installing fallback on an existing World.
 * @param sample - Distinct director-authored roles, placement and style.
 * @returns Real public-generation journal and its scoped producer authorization. */
async function authorRoom(kit: SiteInstallation, sample: Sample) {
  const root = {
    world: parseDurableId("annexe:" + sample.name, ""),
    timeline: parseDurableId("annexe:main", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(sample.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(root);
  const [x, z] = sample.pin;
  const sketch: SiteSketch = {
    size: 19,
    cellSize: 2.4,
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0.1,
    style: { period: sample.compact ? 0.63 : 0.38, richness: 0.41, hue: 81 },
    samples: [],
    links: [],
    items: [
      {
        id: sample.name,
        form: siteWorkroomType,
        uses: [siteWorkroomUse],
        pin: sample.pin,
        ...(sample.compact && { region: [x - 3, z - 3, x + 3, z + 3] }),
      },
    ],
    limits: [
      { form: "site:Table", max: 0 },
      { form: "site:Seat", max: 0 },
      { form: "site:Bench", max: 0 },
      ...(!sample.compact ? [{ form: "rooms:Interior" as const, max: 0 }] : []),
    ],
  };
  const host = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const base = siteDraft(root, sketch);
  const generated = await host.handle(journal, canonicalJson(base), signal);
  expect(generated, canonicalJson(generated)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const { plan, edges } = await restoreSite(journal, undefined, kit);
  const durable = parseDurableId("site:" + sample.name, "");
  const served = edges.find(
    (link) => link.from === durable && link.relation === supportRelation,
  )?.to;
  const dependent = plan.placed.find((place) => "site:" + place.id === served);
  const bound = journal.read().asset(durable);
  assert(dependent && dependent.bay && bound);
  expect(bound.recipe.outputType).toBe(sample.compact ? "rooms:Gallery" : "built:OpenHouse");
  const { parent, dependency } = dependent.bay;
  const contact = kit.stock.policy.contacts.find(
    (c) => c.parent === parent && c.dependency === dependency,
  )?.interior;
  assert(contact);
  const [X, Y, Z] = bound.pose.position;
  const demand: SiteFloorDemand = {
    recipient: receiver,
    source: placedFloorSource(bound, contact.surface),
    served: parseDurableId("site:" + dependent.id, ""),
    scope: {
      frame: bound.frame,
      min: [X - sample.width / 2, Y, Z - 0.95],
      max: [X + sample.width / 2, Y + 1.8, Z + 0.85],
    },
  };
  return { root, journal, demand, base };
}

/** @param head - Actual producer World view used for the detached recipe trial.
 * @param demand - Exact granted recipient volume.
 * @returns Same fenced ProviderInput grammar used by production providers. */
function job(head: WorldHead, demand: SiteFloorDemand): ProviderInput<ProviderData> {
  return {
    frame: demand.scope.frame,
    scope: { min: demand.scope.min, max: demand.scope.max },
    catalog: head.catalog,
    seed: head.seed,
    feature: receiver,
    params: {},
    reads: [],
    dependencyFingerprint: "0".repeat(64),
    token: {
      world: head.world,
      timeline: head.timeline,
      writerEpoch: head.writerEpoch,
      revision: head.revision,
      session: receiver,
      branch: parseLocalId("local", ""),
      job: parseLocalId("reference", ""),
    },
    budget: { bytes: 1024 * 1024, triangles: 12000, work: 128 },
  };
}

/** @param kit - Same lock as the source; a same-named different pack cannot take its place.
 * @param steps - Records actual calls without replacing native prepare, build or reference measurement.
 * @param assignedWidth - Optional independent chair setting which still needs a physical fit.
 * @returns A real SDK chair with one advisory placement read and provider-owned parameter mapping. */
function recipient(kit: SiteInstallation, steps: string[], assignedWidth?: number) {
  const pin = kit.metadata.packPin(readOnlyStock.namespace);
  assert(pin);
  const joinery = linkInteriorChair(pin);
  const linked: InstalledProvider = {
    ...joinery,
    open() {
      const real = joinery.open();
      return {
        ...real,
        plan(input): Promise<ProviderResult<ProviderData>> {
          steps.push("plan");
          const [reading] = input.reads;
          if (!reading)
            return Promise.resolve({ kind: "NeedsDependencies", reads: [placedFloorSupportQuery] });
          const evidence = decodePlacedFloorRead(reading);
          if (!evidence || input.reads.length !== 1 || evidence.floor.frame !== input.frame)
            return Promise.resolve({ kind: "Unknown", reason: "IncompleteContext" });
          const { min, max, height } = evidence.floor;
          // The receiving pack interprets metre geometry itself. No product
          // or Site part names appear in the portable dependency/pose contract.
          return Promise.resolve({
            kind: "Witness",
            value: [(min[0] + max[0]) / 2, height, (min[1] + max[1]) / 2],
          });
        },
        prepare(input, control) {
          steps.push("prepare");
          const [read] = input.reads;
          const evidence = read && decodePlacedFloorRead(read);
          assert(evidence);
          const { min, max } = evidence.floor;
          return real.prepare(
            { ...input, params: { wood: "walnut", width: assignedWidth ?? (max[0] - min[0]) / 3 } },
            control,
          );
        },
        build(input, control) {
          steps.push("build");
          return real.build(input, control);
        },
      };
    },
  };
  return new AssetRegistry(kit.metadata, [linked]).open(output, chair, {
    setting: "site:setting",
  });
}

it.each(samples)(
  "reads one actual producer floor for an independent SDK recipient in $name",
  async (sample) => {
    const kit = await installed();
    const { root, journal, demand } = await authorRoom(kit, sample);
    const before = journal.captureRootCheckpoint();
    const selected = journal.snapshot();
    const input = job(selected.head, demand);
    const steps: string[] = [];
    const operation = recipient(kit, steps);
    const control = { signal };
    const pending = await operation.plan?.(input, control);
    assert(pending?.kind === "NeedsDependencies");
    let captured: PlacedFloorLease | undefined,
      emissions = 0;
    const result = await executeSpecialists<
      | { readonly read: PlacedFloorLease }
      | {
          readonly pose: LocalPose;
          readonly prepared: Awaited<ReturnType<typeof operation.prepare>>;
        }
    >(
      [
        {
          key: "native-floor",
          reads: [],
          async run({ signal: lifetime }) {
            emissions++;
            const observed = await restoreSiteFloor(journal, kit, demand, lifetime);
            if (observed.kind !== "Witness") return observed;
            captured = observed.value;
            return { kind: "Produced", value: { read: observed.value } };
          },
        },
        {
          key: "receiver",
          reads: ["native-floor"],
          async run({ inputs }) {
            const floor = inputs.get("native-floor");
            assert(floor && "read" in floor);
            const proof = await floor.read.bind(input, operation, pending.reads);
            if (proof.kind !== "Witness")
              return { kind: "Unresolved", reason: "IncompleteContext" };
            const exact = {
              ...input,
              reads: [proof.read],
              dependencyFingerprint: proof.fingerprint,
            };
            const planned = await operation.plan?.(exact, control);
            assert(
              planned?.kind === "Witness" &&
                Array.isArray(planned.value) &&
                planned.value.length === 3,
            );
            const [x, y, z] = planned.value as readonly unknown[];
            assert(typeof x === "number" && typeof y === "number" && typeof z === "number");
            const prepared = await operation.prepare(exact, control);
            return {
              kind: "Produced",
              value: { prepared, pose: { position: [x, y, z], rotation: [0, 0, 0, 1] } },
            };
          },
        },
      ],
      {
        signal,
        current: () =>
          journal.read() === selected.view &&
          journal.head().writerEpoch === selected.head.writerEpoch,
        parallelism: 1,
        maxRuns: 2,
      },
    );
    expect(result, result.kind === "Unresolved" ? result.reason : undefined).toMatchObject({
      kind: "Complete",
      runs: 2,
      replans: 0,
    });
    assert(result.kind === "Complete" && captured);
    const placed = result.values.get("receiver");
    assert(placed && "prepared" in placed && placed.prepared.kind === "Witness");
    const recipe = validatePreparedAsset(placed.prepared.value);
    const build = (token: ProviderInput<unknown>["token"]) =>
      operation.build({ prepared: recipe, level: 0, token, budget: input.budget }, control);
    const mesh = await build(input.token);
    assert(mesh.kind === "Witness");
    const floor = captured.evidence.floor;
    const checks = { frame: input.frame, scope: input.scope, pose: placed.pose, floor };
    const verified = measureStaticPlacement(recipe, mesh.value, checks);
    expect(steps).toEqual(["plan", "plan", "prepare", "build"]);
    expect(emissions).toBe(1);
    expect(verified.kind).toBe("Witness");
    assert(verified.kind === "Witness");
    expect(verified.contacts.every((contact) => contact.includes("ground"))).toBe(true);
    expect(verified.contacts).toHaveLength(4);
    expect(verified.bounds.min[1]).toBeCloseTo(floor.height, 6);
    expect(verified.bounds.max[0] - verified.bounds.min[0]).toBeCloseTo(sample.width / 3, 5);
    expect(floor.height - demand.source.pose.position[1]).toBeCloseTo(sample.delta, 6);
    expect(captured.evidence.source).toEqual(demand.source);
    expect(journal.captureRootCheckpoint()).toEqual(before);

    const cold = WorldJournal.recover(root, structuredClone(before));
    cold.acquireWriter();
    const freshKit = await installed();
    const restored = await restoreSiteFloor(cold, freshKit, demand);
    assert(restored.kind === "Witness");
    const nextJob = job(cold.head(), demand);
    const recovered = await restored.value.bind(nextJob, operation, pending.reads);
    expect(recovered).toMatchObject({
      kind: "Witness",
      fingerprint: recipe.dependencyFingerprint,
    });
    expect(await canonicalHash(restored.value.evidence)).toBe(
      await canonicalHash(captured.evidence),
    );
    const rebuilt = await build(nextJob.token);
    assert(rebuilt.kind === "Witness");
    expect(measureStaticPlacement(recipe, rebuilt.value, checks)).toEqual(verified);
    expect(steps).toEqual(["plan", "plan", "prepare", "build", "build"]);
    expect(cold.read().asset(receiver)).toBeUndefined();
    expect(cold.batches(undefined, 2)).toEqual(before.batches);

    const unknown = { kind: "Unknown", reason: "IncompleteContext" };
    for (const amended of [
      { ...input, frame: parseDurableId("annexe:otherFrame", "") },
      { ...input, token: { ...input.token, revision: input.token.revision - 1 } },
      {
        ...input,
        scope: {
          ...input.scope,
          min: [input.scope.min[0] + 0.01, input.scope.min[1], input.scope.min[2]] as const,
        },
      },
    ])
      expect(await captured.bind(amended, operation, pending.reads)).toEqual(unknown);
    expect(
      await captured.bind(input, operation, [placedFloorSupportQuery, placedFloorSupportQuery]),
    ).toEqual(unknown);
    expect(
      await captured.bind(input, operation, [
        { ...placedFloorSupportQuery, request: { selected: demand.source.owner } },
      ]),
    ).toEqual(unknown);
    expect(await captured.bind(input, { ...operation, planReads: [] }, pending.reads)).toEqual({
      kind: "Unknown",
      reason: "Unsupported",
    });

    expect(
      await captured.bind(
        input,
        {
          ...operation,
          provider: parseSymbol("interior:joineryTable", ""),
          outputType: parseSymbol("interior:Table", ""),
        },
        pending.reads,
      ),
    ).toEqual({ kind: "Unknown", reason: "Unsupported" });
    const other = parseDurableId("annexe:other", "");
    expect(
      await captured.bind(
        { ...input, feature: other, token: { ...input.token, session: other } },
        operation,
        pending.reads,
      ),
    ).toEqual(unknown);

    if (sample.compact) {
      const refused = { kind: "Unresolved", reason: "RejectedAssignment" };
      expect(
        await restoreSiteFloor(journal, kit, { ...demand, served: demand.source.owner }),
      ).toEqual(refused);
      expect(
        await restoreSiteFloor(journal, kit, {
          ...demand,
          source: { ...demand.source, recipeDigest: "a".repeat(64) },
        }),
      ).toEqual(refused);
      expect(
        await restoreSiteFloor(journal, kit, {
          ...demand,
          source: { ...demand.source, surface: "decorative.soffit" },
        }),
      ).toEqual(refused);
      expect(
        await restoreSiteFloor(journal, kit, {
          ...demand,
          scope: {
            ...demand.scope,
            min: [demand.scope.min[0] - 15, demand.scope.min[1], demand.scope.min[2]],
          },
        }),
      ).toEqual(refused);
    }
    const retired = captured.bind(input, operation, pending.reads);
    journal.acquireWriter();
    expect(await retired).toEqual({ kind: "Unknown", reason: "Stale" });
    expect(await captured.bind(input, operation, pending.reads)).toEqual({
      kind: "Unknown",
      reason: "Stale",
    });
    expect(journal.batches(undefined, 2)).toEqual(before.batches);
    expect(journal.commandReceipts(undefined, 2)).toEqual(before.receipts);
  },
  24_000,
);

it("does not project an optimistic bearing when the delivered far plate lacks solid evidence", async () => {
  const incomplete = await installed(true);
  const { journal, demand, root } = await authorRoom(incomplete, samples[0]);
  const saved = journal.captureRootCheckpoint();
  const recovered = WorldJournal.recover(root, structuredClone(saved));
  // This intentionally legal older reader still verifies the original envelope.
  expect((await restoreSite(recovered, undefined, incomplete)).plan.placed).toHaveLength(3);
  expect(await restoreSiteFloor(recovered, incomplete, demand)).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  expect(await restoreSiteFloorClearance(recovered, incomplete, singleClearance(demand))).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  const lifetime = new AbortController();
  const cancelled = restoreSiteFloor(recovered, incomplete, demand, lifetime.signal);
  lifetime.abort();
  await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
  expect(recovered.captureRootCheckpoint()).toEqual(saved);
}, 20_000);

it("keeps the legacy Site grant closed to independent Asset SDK recipes", async () => {
  const kit = await installed(false, true);
  const { root, journal, demand, base } = await authorRoom(kit, samples[1]);
  const before = journal.captureRootCheckpoint();
  const original = journal.read();
  const surface = original.byType("site:Surface", undefined, 2)[0];
  assert(surface);
  const offered = original.asset(demand.source.owner)?.recipe.outputType;
  assert(offered);
  const appendix = {
    ...base,
    commandId: "annexe:independent",
    entities: [
      { id: "soil", type: "site:Surface", reuse: "existing-only" as const, worldRef: surface.id },
      {
        id: "donor",
        type: offered,
        reuse: "existing-only" as const,
        worldRef: demand.source.owner,
      },
      { id: "extra", type: output, reuse: "new" as const },
    ],
    shapes: {},
    constraints: [
      ...base.constraints.filter((c) => c.id === "spacing" || c.id === "land" || c.id === "style"),
      author.require("use", supportRelation, author.ref("donor"), author.ref("extra")),
    ],
  };
  expect(
    await new GenerationGateway(kit.metadata, siteAuthority(root, kit)).admit(appendix),
  ).toMatchObject({ kind: "Admitted" });
  expect(kit.metadata.hasActiveProviderOutput(chair, output, { setting: "site:setting" })).toBe(
    true,
  );
  expect(kit.stock.offer(chair, output)).toBeUndefined();
  const observation = await restoreSiteFloor(journal, kit, demand, signal);
  assert(observation.kind === "Witness");
  const operation = recipient(kit, []);
  const bound = await observation.value.bind(job(journal.head(), demand), operation, [
    placedFloorSupportQuery,
  ]);
  expect(bound.kind).toBe("Witness");
  const host = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const rejected = await host.handle(journal, canonicalJson(appendix), signal);
  expect(rejected, canonicalJson(rejected)).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  expect(journal.batches(undefined, 2)).toEqual(before.batches);
  expect(journal.commandReceipts(undefined, 2)).toEqual(before.receipts);
  expect(journal.read()).toBe(original);
  const control = WorldJournal.recover(root, structuredClone(before));
  const previousOwner = control.read().asset(demand.source.owner);
  const native = await host.handle(
    control,
    canonicalJson({
      ...appendix,
      commandId: "annexe:native",
      entities: [
        ...appendix.entities.slice(0, 2),
        { id: "extra", type: "furnish:Bookcase", reuse: "new" },
      ],
    }),
    signal,
  );
  expect(native, canonicalJson(native)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 2 },
  });
  assert(native.kind === "Committed");
  expect(control.read().asset(demand.source.owner)).toBe(previousOwner);
  const cold = WorldJournal.recover(root, structuredClone(control.captureRootCheckpoint()));
  const reopened = await restoreSite(cold, undefined, kit);
  expect(reopened.edges).toContainEqual({
    from: demand.source.owner,
    to: native.outcome.bindings.extra,
    relation: supportRelation,
  });
  expect(cold.read().asset(demand.source.owner)).toEqual(previousOwner);
  const fresh = native.outcome.bindings.extra;
  assert(fresh);
  const birth = cold.birthBatch(fresh);
  assert(birth);
  const boundary = cold.readPublicationBoundary(birth, "before");
  assert(boundary);
  const originalRoom = await restoreSite(boundary.source, undefined, kit);
  expect(originalRoom.edges).not.toContainEqual({
    from: demand.source.owner,
    to: fresh,
    relation: supportRelation,
  });
  expect(boundary.source.read().asset(fresh)).toBeUndefined();
  expect(boundary.source.read().asset(demand.source.owner)).toEqual(previousOwner);
}, 20_000);

// This composition is a test of the existing generic verification seam, not
// a product recipient. Public Site remains intentionally unable to append
// that independent SDK stock or publish a cross-domain site:servedBy edge.
it("transfers an exact cleared body to a separately prepared recipient under the existing F11 grant", async () => {
  const kit = await installed(false, false, dualReadOnlyStock);
  const controls = await authorRoom(kit, samples[1]);
  const { root, base, journal } = controls;
  const saved = journal.captureRootCheckpoint();
  const old = await restoreSite(journal, undefined, kit);
  const donor = journal.read().asset(controls.demand.source.owner);
  assert(donor?.recipe.outputType);
  const donorId = donor.owner;
  const [x, y, z] = applyPose([2.2, 0, 0], donor.pose);
  const mm = (v: number) => Math.round(v * 1000) / 1000;
  const demand: SiteFloorDemand = {
    ...controls.demand,
    scope: {
      frame: donor.frame,
      min: [mm(x - 0.8), y, mm(z - 0.72)],
      max: [mm(x + 0.8), y + 1.8, mm(z + 0.72)],
    },
  };
  const use: SiteFloorUseDemand = {
    ...demand,
    reader: { provider: chair, outputType: output },
    body: {
      min: [mm(x - 0.71), mm(z - 0.36)],
      max: [mm(x - 0.09), mm(z + 0.36)],
      height: 1.4,
    },
    keepClear: [
      {
        min: [mm(x + 0.06), mm(z - 0.66)],
        max: [mm(x + 0.76), mm(z + 0.66)],
        height: 1.72,
      },
    ],
  };
  const draft = {
    ...base,
    commandId: "annexe:verifiedPlacement",
    expectedRevision: 1,
    scope: { ...demand.scope, unit: "m" as const },
    entities: [
      {
        id: "donor",
        type: donor.recipe.outputType,
        reuse: "existing-only" as const,
        worldRef: donor.owner,
      },
      { id: "extra", type: output, reuse: "new" as const },
    ],
    shapes: {
      bearing: {
        kind: "volume" as const,
        min: [use.body.min[0], y, use.body.min[1]] as const,
        max: [use.body.max[0], y + 1.5, use.body.max[1]] as const,
      },
    },
    constraints: [
      author.require("bounded", "site:inside", author.ref("extra"), author.shape("bearing")),
    ],
  };
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(root, kit)).admit(draft);
  assert(admitted.kind === "Admitted");
  const admittedHash = admitted.hash;
  const role = parseLocalId("extra", "");
  const pin = kit.metadata.packPin(readOnlyStock.namespace);
  assert(pin);
  const packageDigest = pin.digest;
  const intruder = parseDurableId("annexe:secondActor", "");
  const borrowedEdge = { from: donor.owner, to: receiver, relation: supportRelation };

  // The floor lease alone is still not a certificate for spare room.
  // Use the same independent native check as an ordinary retained reader,
  // not a hand-written metadata/bounds shortcut in the authorized test host.
  const usable = { ...demand, clearances: [use.body, ...use.keepClear] };
  const clear = await restoreSiteFloorClearance(journal, kit, usable);

  /** @param mode - Control for the native pose, body dimensions, existing donor
   * relationship, receiver lifetime, an unproved second aisle occupant, or a
   * downgrade to bearing-only.
   * @returns Authority-gated result, immutable source and exact measured phase counts. */
  async function transaction(
    mode:
      | "keep"
      | "oversized"
      | "wrong-plane"
      | "donor-edge"
      | "retired"
      | "bearing-only"
      | "shared-aisle",
  ) {
    const ready = WorldJournal.recover(root, structuredClone(saved));
    const before = ready.snapshot();
    const phases: string[] = [];
    const width = mode === "oversized" ? 0.685 : 0.51;
    const operation = recipient(kit, phases, width);
    let lease: PlacedFloorUseLease | undefined;
    let verdict: Awaited<ReturnType<typeof verifyPlacedFloorUseBinding>> | undefined;
    const execution: GenerationExecution = {
      authorize(ticket, snapshot) {
        if (
          ticket.intent.hash !== admittedHash ||
          snapshot.view !== before.view ||
          clear.kind !== "Witness"
        )
          return;
        // Existing World grant authority, supplied by the explicit test host.
        // Neither the floor observation nor the provider can add permissions.
        return {
          world: snapshot.head.world,
          timeline: snapshot.head.timeline,
          continuity: ticket.ir.context.continuity,
          genesisTypes: [output],
          subjectGenesis: [],
          destroyIds: [],
          roles: ["donor", role, ...(mode === "shared-aisle" ? ["intruder"] : [])],
          // For this negative only, a permissive enclosing grant makes the
          // extra relation structurally valid, so this proof has to refuse it.
          relationWrites: mode === "donor-edge" ? [borrowedEdge] : [],
          assetBindings: [receiver, ...(mode === "shared-aisle" ? [intruder] : [])].map(
            (owner) => ({
              owner,
              frame: demand.scope.frame,
              provider: operation.provider,
              packageDigest,
            }),
          ),
        };
      },
      async solve(ctx) {
        const source = await restoreSiteFloorUse(ready, kit, use, { signal: ctx.signal });
        if (source.kind !== "Witness") return source;
        lease = source.value;
        const input = job(ctx.snapshot.head, { ...demand, scope: lease.scope });
        const early = new AbortController();
        const first = await operation.plan?.(input, { signal: early.signal });
        assert(first?.kind === "NeedsDependencies");
        const checkedEarly = await lease.support.bind(input, operation, first.reads);
        assert(checkedEarly.kind === "Witness");
        early.abort();

        // A different linked provider instance and separately named job can
        // take this exact read. The previous plan task's stop doesn't transfer
        // its worker, widen the authorized body, or retire the physical World.
        const nextPeriod = {
          ...input,
          token: {
            ...input.token,
            branch: parseLocalId("independent", ""),
            job: parseLocalId("prepare", ""),
          },
        };
        const resumedOperation = recipient(kit, phases, width);
        const proof = await lease.support.bind(nextPeriod, resumedOperation, first.reads);
        expect(proof).toEqual(checkedEarly);
        assert(proof.kind === "Witness");
        expect(
          await lease.support.bind(job(ctx.snapshot.head, demand), operation, first.reads),
        ).toEqual({
          kind: "Unknown",
          reason: "IncompleteContext",
        });
        const control = { signal: ctx.signal };
        const exact = {
          ...nextPeriod,
          reads: [proof.read],
          dependencyFingerprint: proof.fingerprint,
        };
        const resumed = await resumedOperation.plan?.(exact, control);
        assert(
          resumed?.kind === "Witness" && Array.isArray(resumed.value) && resumed.value.length === 3,
        );
        const [u, v, w] = resumed.value as readonly unknown[];
        assert(typeof u === "number" && typeof v === "number" && typeof w === "number");
        const result = await resumedOperation.prepare(exact, control);
        assert(result.kind === "Witness");
        const asset: AssetBinding = {
          schemaVersion: 1,
          owner: receiver,
          frame: input.frame,
          pose: {
            position: [u, v + (mode === "wrong-plane" ? 0.19 : 0), w],
            rotation: [0, 0, 0, 1],
          },
          recipe: result.value,
        };
        return {
          kind: "Candidate",
          proposal: {
            bindings: {
              donor: donorId,
              extra: receiver,
              ...(mode === "shared-aisle" && { intruder }),
            },
            events: [
              { kind: "Entity.Genesis", entity: { id: receiver, types: [output] } },
              { kind: "Asset.Bind", binding: asset },
              ...(mode === "shared-aisle"
                ? [
                    { kind: "Entity.Genesis" as const, entity: { id: intruder, types: [output] } },
                    {
                      kind: "Asset.Bind" as const,
                      binding: {
                        ...asset,
                        owner: intruder,
                        pose: { ...asset.pose, position: [x + 0.4, v, z] as const },
                      },
                    },
                  ]
                : []),
              ...(mode === "donor-edge"
                ? [{ kind: "Relation.Add" as const, edge: borrowedEdge }]
                : []),
            ],
          },
        };
      },
      async verify(candidate, ctx) {
        assert(lease);
        const scoped = { ...demand, scope: lease.scope };
        let particular = lease;
        if (mode === "bearing-only") {
          const broad = await restoreSiteFloor(ready, kit, scoped, ctx.signal);
          assert(broad.kind === "Witness");
          particular = { scope: lease.scope, support: broad.value };
        }
        const independent = recipient(kit, phases, width);
        verdict = await verifyPlacedFloorUseBinding(
          candidate,
          particular,
          {
            role,
            job: job(ctx.snapshot.head, scoped),
            reader:
              mode === "retired"
                ? {
                    ...independent,
                    async build(input, control) {
                      const built = await independent.build(input, control);
                      ready.acquireWriter();
                      return built;
                    },
                  }
                : independent,
          },
          { signal: ctx.signal },
        );
        if (mode === "oversized") {
          // The older plane-only contract really can host this exact larger
          // body. The refusal therefore comes from the new small clear
          // envelope, not malformed provider input or a missing floor.
          const legacy = await restoreSiteFloor(ready, kit, demand, ctx.signal);
          assert(legacy.kind === "Witness");
          const large = candidate.after.asset(receiver);
          assert(large);
          const prepared = validatePreparedAsset(large.recipe);
          const proving = recipient(kit, [], width);
          const built = await proving.build(
            {
              prepared,
              level: 0,
              token: job(ctx.snapshot.head, demand).token,
              budget: job(ctx.snapshot.head, demand).budget,
            },
            { signal: ctx.signal },
          );
          assert(built.kind === "Witness");
          expect(
            measureStaticPlacement(prepared, built.value, {
              scope: demand.scope,
              frame: demand.scope.frame,
              pose: large.pose,
              floor: legacy.value.evidence.floor,
            }).kind,
          ).toBe("Witness");
        }
        return verdict;
      },
    };
    const host = new InstalledLayoutRegistry([
      {
        catalog: kit.metadata.lock,
        open: (target, trace) =>
          siteGeneration(target, undefined, {
            ...trace,
            installation: kit,
            maxAttempts: 1,
            compose: () => execution,
          }),
      },
    ]);
    const result = await host.handle(ready, canonicalJson(draft), signal);
    expect(ready.read().asset(donorId)).toBe(before.view.asset(donorId));
    expect(ready.read().entity(donorId)).toBe(before.view.entity(donorId));
    expect(phases).toEqual([
      "plan",
      "plan",
      "prepare",
      ...(mode === "donor-edge" || mode === "bearing-only" || mode === "shared-aisle"
        ? []
        : ["build"]),
    ]);
    return { result, verdict, ready };
  }

  expect(clear.kind).toBe("Witness");
  for (const mode of [
    "wrong-plane",
    "oversized",
    "bearing-only",
    "shared-aisle",
    "donor-edge",
    "retired",
  ] as const) {
    const { result, verdict, ready } = await transaction(mode);
    const refusal = {
      kind: "Unresolved",
      reason:
        mode === "retired"
          ? "Stale"
          : mode === "bearing-only"
            ? "IncompleteContext"
            : "RejectedAssignment",
    };
    expect(result).toEqual(refusal);
    expect(verdict).toEqual(refusal);
    expect(ready.batches(undefined, 2)).toEqual(saved.batches);
    expect(ready.commandReceipts(undefined, 2)).toEqual(saved.receipts);
    expect(ready.read().asset(receiver)).toBeUndefined();
    expect(ready.read().asset(intruder)).toBeUndefined();
  }
  const { result, verdict, ready } = await transaction("keep");
  expect(verdict).toBe(true);
  expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 2 } });
  expect(
    ready
      .batches(undefined, 2)
      .at(-1)
      ?.events.map((e) => e.kind),
  ).toEqual(["Entity.Genesis", "Asset.Bind"]);
  const cold = WorldJournal.recover(root, structuredClone(ready.captureRootCheckpoint()));
  const reopened = await restoreSite(cold, undefined, kit);
  expect(reopened.edges).toEqual(old.edges);
  const birth = cold.birthBatch(receiver);
  assert(birth);
  expect(birth.outcome.hash).toBe(admittedHash);
  const beforeReceiver = cold.readPublicationBoundary(birth, "before");
  assert(beforeReceiver);
  expect(await restoreSiteFloorClearance(beforeReceiver.source, kit, usable)).toEqual(clear);
  // The new SDK body is really present, but no Site optical/contact reader
  // has proved its occupancy. Never ignore it or mistake it for initial space.
  expect(await restoreSiteFloorClearance(cold, kit, usable)).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  // Reissue for the same original *admitted* physical input, not from an opaque
  // proof in the recipient's recipe or a weakened read of the later World.
  const prior = WorldJournal.recover(root, structuredClone(saved));
  prior.acquireWriter();
  const rebuilt = await restoreSiteFloorUse(prior, kit, use);
  assert(rebuilt.kind === "Witness");
  const phases: string[] = [];
  const actual = recipient(kit, phases, 0.51);
  const input = job(prior.head(), { ...demand, scope: rebuilt.value.scope });
  const recipe = cold.read().asset(receiver);
  assert(recipe);
  const proof = await rebuilt.value.support.bind(input, actual, [placedFloorSupportQuery]);
  expect(proof).toMatchObject({
    kind: "Witness",
    fingerprint: recipe.recipe.dependencyFingerprint,
  });
  const alternate = new AssetRegistry(kit.metadata, [linkInteriorTable(pin)]).open(
    tableOutput,
    table,
    { setting: "site:setting" },
  );
  expect(alternate.planReads).toContain(placedFloorSupportQuery.contract);
  expect(await rebuilt.value.support.bind(input, alternate, [placedFloorSupportQuery])).toEqual({
    kind: "Unknown",
    reason: "Unsupported",
  });
  const onlyEvents = WorldJournal.replay(root, saved.batches, saved.head.writerEpoch);
  expect(await restoreSiteFloorClearance(onlyEvents, kit, usable)).toEqual(clear);
  expect(await restoreSiteFloorUse(onlyEvents, kit, use)).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  const aisle = use.keepClear[0];
  assert(aisle);
  const amended = await restoreSiteFloorUse(prior, kit, {
    ...use,
    keepClear: [{ ...aisle, height: 1.68 }],
  });
  assert(amended.kind === "Witness");
  const altered = await amended.value.support.bind(input, actual, [placedFloorSupportQuery]);
  assert(altered.kind === "Witness");
  expect(altered.fingerprint).not.toBe(recipe.recipe.dependencyFingerprint);
  expect(await restoreSiteFloorUse(prior, kit, { ...use, keepClear: [use.body] })).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  const prepared = validatePreparedAsset(recipe.recipe);
  const mesh = await actual.build(
    { token: input.token, level: 0, budget: input.budget, prepared },
    { signal },
  );
  assert(mesh.kind === "Witness");
  const floor = rebuilt.value.support.evidence.floor;
  const checked = measureStaticPlacement(prepared, mesh.value, {
    floor,
    frame: demand.scope.frame,
    scope: rebuilt.value.scope,
    pose: recipe.pose,
  });
  assert(checked.kind === "Witness");
  expect(checked.contacts).toHaveLength(4);
  expect(phases).toEqual(["build"]);
}, 28_000);

/** @param demand - Original exact support/query scope. @returns A body-sized
 * operation clearance, excluding only the independently measured plate below. */
function singleClearance(demand: SiteFloorDemand): SiteFloorClearanceDemand {
  const { min, max } = demand.scope;
  return {
    ...demand,
    clearances: [{ min: [min[0], min[2]], max: [max[0], max[2]], height: 1.69 }],
  };
}

it.each(samples)(
  "measures a full aisle near an older native chair in $name",
  async (sample) => {
    const kit = await installed();
    const { root, journal, demand } = await authorRoom(kit, sample);
    const saved = journal.captureRootCheckpoint();
    const { plan } = await restoreSite(journal, undefined, kit);
    const chair = plan.placed.find((body) => body.form === "furnish:SpindleChair");
    assert(chair && chair.joint);
    const retained = journal.read().asset(parseDurableId("site:" + chair.id, ""));
    assert(retained);
    const [x, floorY, z] = retained.pose.position;
    // Choose a short through-aisle alongside the *actual* old chair, including
    // its 730 mm use inset. Keep its centre, footprint length and observer fixed,
    // then demand a second width which meets the occupied native leg/seat.
    const min = [x - 0.82, demand.scope.min[1], z + 0.04] as const,
      max = [x + 0.82, floorY + 1.9, z + 1.5] as const;
    const aisle: SiteFloorClearanceDemand = {
      ...demand,
      scope: { frame: demand.scope.frame, min, max },
      clearances: [
        { min: [min[0], z + 0.36], max: [max[0], z + 1.14], height: 1.76 },
        { min: [x + 0.27, z + 1.2], max: [x + 0.78, z + 1.48], height: 1.34 },
      ],
    };
    const obstructed: SiteFloorClearanceDemand = {
      ...aisle,
      clearances: [{ min: [min[0], z + 0.05], max: [max[0], z + 1.45], height: 1.76 }],
    };
    const widened = await restoreSiteFloorClearance(journal, kit, obstructed);
    expect(widened).toMatchObject({
      kind: "Unresolved",
      reason: "RejectedAssignment",
      obstruction: { owner: retained.owner, detail: "near", index: 0 },
    });
    const clear = await restoreSiteFloorClearance(journal, kit, aisle);
    expect(clear).toEqual({
      kind: "Witness",
      source: demand.source,
      recipient: demand.recipient,
      height: floorY,
      clearances: aisle.clearances,
    });
    const recovered = WorldJournal.recover(root, structuredClone(saved));
    const original = recovered.birthBatch(retained.owner);
    assert(original);
    const historical = recovered.readPublicationBoundary(original, "after", 1);
    assert(historical);
    // Original same-frame contacts and active prior occupancy survive cold,
    // rather than trusting a cold caller's assertion that the lane is empty.
    expect(await restoreSiteFloorClearance(historical.source, kit, aisle)).toEqual(clear);
    expect(await restoreSiteFloorClearance(historical.source, kit, obstructed)).toEqual(widened);
    expect(await restoreSiteFloorClearance(recovered, kit, aisle, { maxWork: 1 })).toEqual({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    expect(
      await restoreSiteFloorClearance(recovered, kit, {
        ...aisle,
        clearances: [{ min: [min[0] - 0.02, min[2]], max: [max[0], max[2]], height: 1 }],
      }),
    ).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(journal.captureRootCheckpoint()).toEqual(saved);
    expect(recovered.captureRootCheckpoint()).toEqual(saved);
    const pending = restoreSiteFloorClearance(recovered, kit, aisle, { signal });
    recovered.acquireWriter();
    expect(await pending).toEqual({ kind: "Unresolved", reason: "Stale" });
    expect(recovered.batches(undefined, 2)).toEqual(saved.batches);
    expect(recovered.commandReceipts(undefined, 2)).toEqual(saved.receipts);
  },
  20_000,
);
