import {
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
  canonicalHash,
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
  type PlacedFloorLease,
} from "@scenurgy/generation";
import { functionalInteriorManifest, linkInteriorChair } from "@scenurgy/interior-pack";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { workroomRooms } from "@scenurgy/levels-pack/workroom-site-stock";
import { supportRelation, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  restoreSiteFloor,
  retainedSourceSiteCore,
  siteDraft,
  siteLayoutCapability,
  type SiteFloorDemand,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import {
  linkWorkroomSemantics,
  siteWorkroomType,
  siteWorkroomUse,
  workroomSitePack,
} from "@scenurgy/settlement-pack/specialists/workroom";
import { WorldJournal, type WorldHead } from "@scenurgy/world";
import { assert, expect, it } from "vitest";

const signal = new AbortController().signal;
const chair = parseSymbol("interior:joineryChair", ""),
  output = parseSymbol("interior:Chair", ""),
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
    { provider: "interior:joineryTable", output: "interior:Table", version: "joinery/table/test" },
  ],
};

const samples = [
  { name: "quiet", seed: 823190, pin: [11, 8], compact: true, width: 1.62, delta: 0.09 },
  { name: "receiving", seed: 942801, pin: [9, 10], compact: false, width: 1.86, delta: 0.045 },
] as const;

type Sample = (typeof samples)[number];

/** @param dropFarContact - Compile an intentionally incomplete alternative
 * supplier under its own manifest. Geometry and the optimistic original
 * verifier still see the panel; only the actual detached far tier lacks proof.
 * @returns Both real producers and the external read-only receiver in one exact lock. */
async function installed(dropFarContact = false) {
  const core = retainedSourceSiteCore;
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
    [workroomSitePack, fitWorkroom(partitions, contract), rooms, furnitureSiteV1, readOnlyStock],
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
  const generated = await host.handle(journal, canonicalJson(siteDraft(root, sketch)), signal);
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
  return { root, journal, demand };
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
 * @returns A real SDK chair with one advisory placement read and provider-owned parameter mapping. */
function recipient(kit: SiteInstallation, steps: string[]) {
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
            { ...input, params: { wood: "walnut", width: (max[0] - min[0]) / 3 } },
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
  const lifetime = new AbortController();
  const cancelled = restoreSiteFloor(recovered, incomplete, demand, lifetime.signal);
  lifetime.abort();
  await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
  expect(recovered.captureRootCheckpoint()).toEqual(saved);
}, 20_000);
