import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  planarOverlaps,
  planarTicks,
  type DurableId,
  type PlanarBounds,
} from "@scenurgy/contracts";
import { siteRoot, type SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";
import {
  occupiedAssetBounds,
  WorldJournal,
  type AssetBinding,
  type CommandIntent,
  type MutationGrant,
  type PlanarReservation,
  type PlanarReservationUse,
  type Proposal,
} from "@scenurgy/world";
import { expect, it } from "vitest";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import {
  nativeConnectGeneration,
  nativeConnectSite,
  restoreNativeConnection,
  reviewNativeConnection,
} from "../../../apps/client/composition/transport/native-connect";
import {
  nativeConnectDraft,
  nativeConnectorOwner,
  routeConnect,
} from "../../../apps/client/composition/transport/native-connect-contract";
import {
  measureNativeConnection,
  type NativeConnectDemand,
} from "../../../apps/client/composition/transport/native-connect-geometry";
import { readIndexedRoadSite } from "../../../apps/client/composition/transport/grade-replay";
import { bindNativeConnection } from "../../../apps/client/composition/transport/native-connect-stock";

const id = (name: string) => parseDurableId("connect-test:" + name, "");
const signal = new AbortController().signal;
const profile: NativeConnectDemand = {
  stations: [
    [5, 7],
    [12, 7],
  ],
  widthMm: 2000,
  gradePermille: 120,
  headroomMm: 2750,
};
const site: SiteSketch = {
  size: 20,
  cellSize: 4.5,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  style: { period: 0.7, richness: 0.5, hue: 213 },
  samples: [],
  links: [],
  items: [{ id: "planter", form: "street-fixtures:Planter", pin: [7, 11] }],
  courses: [
    {
      id: "first",
      layer: "road",
      vertices: [
        [2, 7],
        [5, 7],
      ],
    },
    {
      id: "second",
      layer: "road",
      vertices: [
        [12, 7],
        [17, 7],
      ],
    },
  ],
};

async function create(sketch: SiteSketch) {
  const kit = await nativeConnectSite(),
    host = await nativeConnectGeneration();
  const genesis = {
    world: id("bounded"),
    timeline: id("main"),
    seed: parseWorldSeed(71104),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const generated = await host.handle(journal, siteDraft(genesis, sketch), signal);
  expect(generated, canonicalJson(generated)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  return { host, genesis, journal };
}

it("commits one native Routes owner across real retained pavement through the ordinary dispatcher and cold recovery", async () => {
  expect((await nativeConnectSite()).metadata.lock).not.toBe((await bundledSite()).metadata.lock);
  const { host, genesis, journal } = await create(site);
  const original = journal.captureRootCheckpoint();
  const command = canonicalJson(nativeConnectDraft(journal.head(), id("build"), profile));
  const stale = canonicalJson(nativeConnectDraft(journal.head(), id("stale"), profile));
  const approval = await reviewNativeConnection(journal, command, signal);
  if (!approval) throw Error("No verified actual route review");
  expect(journal.captureRootCheckpoint()).toEqual(original);
  const result = await host.handle(journal, command, signal, approval);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const owner = nativeConnectorOwner(result.outcome.hash),
    saved = journal.captureRootCheckpoint();
  expect(result.outcome.bindings[routeConnect.role]).toEqual(owner);
  expect(saved.batches[0]).toEqual(original.batches[0]);
  expect(saved.batches[1]?.events.map((e) => e.kind)).toEqual(["Entity.Genesis", "Asset.Bind"]);
  expect(journal.read().asset(owner)?.recipe.provider).toBe(routeConnect.provider);
  const cold = WorldJournal.recover(genesis, structuredClone(saved));
  const verified = await restoreNativeConnection(cold, owner, signal);
  if (!verified) throw Error("Native append cannot be cold reconstructed");
  expect(verified.asset).toEqual(journal.read().asset(owner));
  expect(verified.geometry.map((draw) => draw.id)).toEqual(["entrance", "road", "exit"]);
  expect(verified.geometry[1]?.indices.length).toBeGreaterThan(36);
  expect(verified.contacts).toHaveLength(3);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  expect(await host.handle(journal, command, signal)).toMatchObject({
    kind: "GenerationFinalized",
  });
  await expect(host.handle(journal, stale, signal)).rejects.toMatchObject({
    code: "StaleRevision",
  });
  expect(journal.captureRootCheckpoint()).toEqual(saved);
}, 25_000);

const unsupportedGrade: SiteSketch = {
  ...site,
  relief: 2,
  samples: [
    ...[2, 3, 4, 5, 6, 11, 12, 13, 14, 15, 16, 17].flatMap((x) =>
      [6, 7, 8].map((z) => ({ at: [x, z] as const, layer: "height" as const, value: 0 })),
    ),
    ...[7, 8, 9, 10].flatMap((x) =>
      [6, 7, 8].map((z) => ({ at: [x, z] as const, layer: "height" as const, value: 0.5 })),
    ),
  ],
};

it("declines a physically identical-looking gap with an unlevel ground seam and publishes nothing", async () => {
  const { journal } = await create(unsupportedGrade);
  const before = journal.captureRootCheckpoint();
  const blocked = canonicalJson(nativeConnectDraft(journal.head(), id("blocked"), profile));
  expect(await reviewNativeConnection(journal, blocked, signal)).toBeUndefined();
  expect(journal.captureRootCheckpoint()).toEqual(before);
}, 25_000);

it("uses a rotated native section even when its internal stations aren't on the 125 mm end grid", async () => {
  const vertical: SiteSketch = {
    ...site,
    size: 19,
    cellSize: 6.25,
    style: { period: 0.28, richness: 0.41, hue: 95 },
    items: [{ id: "clock", form: "civic-fixtures:PublicClock", pin: [8, 9] }],
    courses: [
      {
        id: "short",
        layer: "road",
        vertices: [
          [10, 2],
          [10, 6],
        ],
      },
      {
        id: "other",
        layer: "road",
        vertices: [
          [10, 9],
          [10, 13],
        ],
      },
    ],
  };
  const demand: NativeConnectDemand = {
    stations: [
      [10, 9],
      [10, 6],
    ],
    widthMm: 2500,
    headroomMm: 3000,
    gradePermille: 140,
  };
  const { host, journal, genesis } = await create(vertical);
  const command = canonicalJson(nativeConnectDraft(journal.head(), id("northward"), demand));
  const accepted = await host.handle(journal, command, signal);
  if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const found = await restoreNativeConnection(
    cold,
    nativeConnectorOwner(accepted.outcome.hash),
    signal,
  );
  const native = found?.geometry.find((p) => p.id === "road");
  if (!native) throw Error("Missing retained native road mesh");
  expect(native.positions.some((v, i) => i % 3 === 2 && !Number.isInteger(v * 2000))).toBe(true);
}, 20000);

it("leaves the ordinary journal saveable when Stop wins the F11 barrier", async () => {
  const { journal } = await create(site);
  const original = journal.captureRootCheckpoint();
  const command = canonicalJson(nativeConnectDraft(journal.head(), id("stop"), profile));
  const approval = await reviewNativeConnection(journal, command, signal);
  if (!approval) throw Error("Missing approved route");
  const stop = new AbortController();
  let inspected = false;
  const host = await nativeConnectGeneration({
    trace(row) {
      if (row.phase === "verification" && row.outcome === "verified") {
        inspected = true;
        stop.abort();
      }
    },
  });
  await expect(host.handle(journal, command, stop.signal, approval)).rejects.toMatchObject({
    code: "Cancelled",
  });
  expect(inspected).toBe(true);
  const stopped = journal.captureRootCheckpoint();
  expect(stopped.batches).toEqual(original.batches);
  expect(stopped.head.revision).toBe(original.head.revision);
  expect(journal.receipt(id("stop"))?.kind).toBe("Cancelled");
}, 20000);

/** Exercise the generic World binding with real locally sourced Routes stock.
 * This fixture is NOT installed as another road writer and has no far writer. */
it("binds a genuinely measured native connector to only its held subarea, atomically and once", async () => {
  const kit = await nativeConnectSite();
  const { genesis, journal } = await create(site);
  const [terrain] = journal.read().byType(siteRoot, undefined, 2);
  if (!terrain) throw Error("Missing retained terrain carrier");
  const owner = id("realized"),
    obligation = id("hold-group"),
    holdIds = [id("hold-east"), id("hold-west")] as const,
    alien = id("different-hold"),
    useIntent = await canonicalHash({ capability: "test:BoundedRoadUse", owner, profile });
  const pin = kit.metadata.packPin(routeConnect.namespace);
  const original = journal.read().asset(terrain.id);
  if (!pin || !original) throw Error("Missing exact Routes/terrain installation");
  const packageDigest = pin.digest;

  async function indexedNative(
    current: WorldJournal,
    target: DurableId,
    hash: string,
    expected?: AssetBinding,
  ) {
    const { head, view } = current.snapshot();
    const carrier = view.asset(originalOwner);
    if (!carrier || (expected && carrier.recipe.digest !== expected.recipe.digest)) return;
    const unchanged = () => head === current.head() && view === current.read();
    const source = await readIndexedRoadSite(current, kit, unchanged, signal, true);
    if (!source || !unchanged()) return;
    const visibleOwners = new Set([
      carrier.owner,
      ...source.plan.placed.map(({ id }) => "site:" + id),
    ]);
    if (view.reservationUse(target)) visibleOwners.add(target);
    const occupancy = view.occupancy(carrier.frame, 100);
    if (
      occupancy.assets.length !== visibleOwners.size ||
      occupancy.assets.some(({ owner }) => !visibleOwners.has(owner))
    )
      return;
    const measured = await measureNativeConnection(source, carrier, target, profile, signal);
    if (!measured || !unchanged()) return;
    const native = await bindNativeConnection(
      head,
      hash,
      packageDigest,
      target,
      measured,
      {
        version: 1,
        source: carrier.owner,
        sourceRecipe: carrier.recipe.digest,
        demand: profile,
        witness: measured.fingerprint,
      },
      routeConnect,
    );
    if (!unchanged()) return;
    return { native, occupancy };
  }

  const originalOwner = original.owner;
  const measured = await indexedNative(journal, owner, useIntent);
  if (!measured) throw Error("No actual indexed native road measurement");
  const builtAsset = { ...measured.native.asset };
  const { frame } = original,
    { min, max } = occupiedAssetBounds(builtAsset);
  // A conservative millimetre rectangle must contain the emitted asset,
  // rather than snapping the original visible/contact streams into the hold.
  const low = (n: number) => Math.floor(n * 1000) / 1000;
  const high = (n: number) => Math.ceil(n * 1000) / 1000;
  const used: PlanarBounds = { min: [low(min[0]), low(min[2])], max: [high(max[0]), high(max[2])] };
  const split = low((used.min[0] + used.max[0]) / 2);
  const west: PlanarBounds = {
    min: [used.min[0] - 1, used.min[1] - 1],
    max: [split, used.max[1] + 1],
  };
  const east: PlanarBounds = { min: [split, west.min[1]], max: [used.max[0] + 1, west.max[1]] };
  const unrelated: PlanarBounds = {
    min: [east.max[0], east.min[1]],
    max: [east.max[0] + 1, east.max[1]],
  };
  const witness = await canonicalHash({
    west,
    east,
    owner: originalOwner,
    terrain: original.recipe.digest,
  });
  const claims: readonly PlanarReservation[] = [
    { id: holdIds[0], bounds: east, obligation, witness },
    { id: holdIds[1], bounds: west, obligation, witness },
    { id: alien, bounds: unrelated, obligation: alien, witness: "b".repeat(64) },
  ].map((claim) => ({
    ...claim,
    frame,
    owner: originalOwner,
    catalog: genesis.catalog,
    verifiedRevision: 2,
  }));

  const base = {
    world: genesis.world,
    timeline: genesis.timeline,
    continuity: id("bound-continuity"),
    genesisTypes: [],
    subjectGenesis: [],
    destroyIds: [],
    roles: [],
  } satisfies MutationGrant;
  const intent = (current: WorldJournal, name: string, hash: string): CommandIntent => ({
    world: base.world,
    timeline: base.timeline,
    catalog: current.head().catalog,
    expectedRevision: current.head().revision,
    commandId: id(name),
    hash,
  });
  async function hold(current: WorldJournal, records: readonly PlanarReservation[], hash: string) {
    const born = current.begin(intent(current, "hold", hash), {
      ...base,
      planarClaims: records.map(({ owner, obligation, frame, bounds }) => ({
        owner,
        obligation,
        frame,
        bounds,
      })),
    });
    if (born.kind !== "Attempt") throw Error("No hold attempt");
    current.commit(
      await current.prepare(
        born.attempt,
        {
          events: records.map((reservation) => ({ kind: "Reservation.Claim", reservation })),
          bindings: {},
        },
        ({ before, after }) =>
          before.asset(originalOwner) === after.asset(originalOwner) &&
          records.every(
            (claim) => canonicalJson(after.reservation(claim.id)) === canonicalJson(claim),
          ),
      ),
    );
  }
  await hold(journal, claims, witness);
  const held = journal.captureRootCheckpoint();

  const use: PlanarReservationUse = {
    id: owner,
    recipe: builtAsset.recipe.digest,
    obligation,
    frame,
    bounds: used,
    claims: holdIds,
    witness,
    catalog: genesis.catalog,
    verifiedRevision: 3,
  };
  const offer = (value: PlanarReservationUse, asset: AssetBinding): Proposal => ({
    // Use comes first intentionally: predecessor claims and same-batch bindings
    // are checked in their respective immutable views, never by event order.
    events: [
      { kind: "Reservation.Use", use: value },
      { kind: "Asset.Bind", binding: asset },
      { kind: "Entity.Genesis", entity: { id: asset.owner, types: [routeConnect.type] } },
    ],
    bindings: { [routeConnect.role]: asset.owner },
  });
  const grant = (use: PlanarReservationUse, asset: AssetBinding): MutationGrant => {
    const { id, obligation, frame, bounds, claims, witness, recipe } = use;
    return {
      ...base,
      roles: [routeConnect.role],
      genesisTypes: [routeConnect.type],
      assetBindings: [
        { owner: asset.owner, frame, provider: routeConnect.provider, packageDigest },
      ],
      planarUses: [{ id, obligation, frame, bounds, claims, witness, recipe }],
    };
  };
  const proposal = offer(use, builtAsset),
    command = intent(journal, "use", useIntent),
    authority = grant(use, builtAsset);
  const noAuthority = WorldJournal.recover(genesis, structuredClone(held));
  const omitted = noAuthority.begin(command, { ...authority, planarUses: [] });
  if (omitted.kind !== "Attempt") throw Error("No unauthorized control attempt");
  await expect(noAuthority.prepare(omitted.attempt, proposal, () => true)).rejects.toMatchObject({
    code: "Unauthorized",
  });

  async function rejected(
    name: string,
    attemptUse: PlanarReservationUse,
    message: string,
    asset = builtAsset,
  ) {
    const independent = WorldJournal.recover(genesis, structuredClone(held));
    const begin = independent.begin(intent(independent, name, useIntent), grant(attemptUse, asset));
    if (begin.kind !== "Attempt") throw Error("No rejected control attempt");
    await expect(
      independent.prepare(begin.attempt, offer(attemptUse, asset), () => true),
    ).rejects.toMatchObject({ message });
    expect(independent.read().reservationUse(asset.owner)).toBeUndefined();
    expect(independent.read().asset(asset.owner)).toBeUndefined();
  }

  // Even a granted command cannot count a different intact obligation or a
  // missing sliver as part of its own coverage.
  await rejected(
    "foreign-bound",
    {
      ...use,
      bounds: { min: used.min, max: [unrelated.min[0] + 0.125, used.max[1]] },
    },
    "Claim union does not cover the entire offered use",
  );
  await rejected(
    "wrong-source",
    { ...use, claims: [alien, ...holdIds].sort() },
    "Reservation use does not match a live prior claim",
  );
  await rejected(
    "short-footprint",
    {
      ...use,
      bounds: { min: [used.min[0] + 0.25, used.min[1]], max: used.max },
    },
    "Bound asset extends outside the authorized use",
  );

  const begin = journal.begin(command, authority);
  if (begin.kind !== "Attempt") throw Error("No use attempt");
  await expect(
    journal.prepare(
      begin.attempt,
      {
        events: [{ kind: "Reservation.Use", use }],
        bindings: {},
      },
      () => true,
    ),
  ).rejects.toMatchObject({
    message: "Reservation use requires a matching initial asset in the same batch",
  });
  const prepared = await journal.prepare(begin.attempt, proposal, async (candidate) => {
    const second = await indexedNative(journal, owner, useIntent, original);
    // Independently remeasure BOTH indexed streams, dry-grade support and
    // occupied assets at F11. World links the actual rebuilt asset, not a
    // worker-supplied success bit or an inferred unoccupied frame.
    if (
      !second ||
      candidate.before !== journal.read() ||
      canonicalJson(candidate.after.reservationUse(owner)) !== canonicalJson(use) ||
      canonicalJson(candidate.after.asset(owner)) !== canonicalJson(second.native.asset) ||
      second.occupancy.reservations.some(
        (claim) =>
          !holdIds.some((id) => id === claim.id) &&
          planarOverlaps(planarTicks(use.bounds, ""), planarTicks(claim.bounds, "")),
      )
    )
      return false;
    return second.native.contacts.length === 3;
  });
  expect(journal.read().asset(owner)).toBeUndefined();
  expect(journal.read().reservationUse(owner)).toBeUndefined();
  const result = journal.commit(prepared);
  const saved = journal.captureRootCheckpoint();
  expect(saved.batches[2]?.events.map(({ kind }) => kind)).toEqual([
    "Reservation.Use",
    "Asset.Bind",
    "Entity.Genesis",
  ]);
  expect(journal.begin(command, authority)).toEqual({ kind: "Duplicate", outcome: result });
  const cold = WorldJournal.recover(genesis, structuredClone(saved));
  expect(cold.read().reservationUse(owner)).toEqual(use);
  expect(cold.read().asset(owner)).toEqual(builtAsset);
  for (const claim of claims) expect(cold.read().reservation(claim.id)).toEqual(claim);
  expect(cold.read().occupancy(frame, 100).reservations).toHaveLength(3);
  const rebuilt = await indexedNative(cold, owner, useIntent, original);
  expect(rebuilt?.native.geometry).toEqual(measured.native.geometry);
  expect(rebuilt?.native.contacts).toEqual(measured.native.contacts);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  expect(() => cold.begin({ ...command, commandId: id("stale-distinct") }, authority)).toThrow(
    "Explicit revision mismatch",
  );

  // The logical hold itself does not certify dry grade. Retain the exact
  // same scope in a separate real source with an unlevel approach. Use an
  // exact matching host grant, but let F11 reject the freshly measured bed.
  const { journal: graded } = await create(unsupportedGrade);
  const gradeTerrain = graded.read().asset(originalOwner);
  if (!gradeTerrain) throw Error("Missing independent unlevel source");
  expect(gradeTerrain.recipe.digest).not.toBe(original.recipe.digest);
  const gradeWitness = await canonicalHash({ west, east, terrain: gradeTerrain.recipe.digest });
  await hold(
    graded,
    claims.map((claim) =>
      claim.obligation === obligation ? { ...claim, witness: gradeWitness } : claim,
    ),
    gradeWitness,
  );
  const gradeUse = { ...use, witness: gradeWitness };
  const gradeCommand = intent(graded, "grade-control", useIntent);
  const gradeAttempt = graded.begin(gradeCommand, grant(gradeUse, builtAsset));
  if (gradeAttempt.kind !== "Attempt") throw Error("Missing grade control attempt");
  let gradeChecked = false;
  await expect(
    graded.prepare(gradeAttempt.attempt, offer(gradeUse, builtAsset), async (candidate) => {
      gradeChecked = true;
      const { head, view } = graded.snapshot();
      const source = await readIndexedRoadSite(
        graded,
        kit,
        () => head === graded.head() && view === graded.read(),
        signal,
        true,
      );
      if (!source) throw Error("The unlevel Site must remain an authenticated terrain source");
      return (
        (await measureNativeConnection(source, gradeTerrain, owner, profile, signal)) !==
          undefined && candidate.before === graded.read()
      );
    }),
  ).rejects.toMatchObject({ message: "Independent verifier rejected candidate" });
  expect(gradeChecked).toBe(true);
  expect(graded.read().reservationUse(owner)).toBeUndefined();
  expect(graded.read().asset(owner)).toBeUndefined();
  for (const claim of holdIds) expect(graded.read().reservation(claim)?.witness).toBe(gradeWitness);

  const secondOwner = id("would-double-build"),
    duplicateAsset = { ...builtAsset, owner: secondOwner },
    overlappingUse = { ...use, id: secondOwner, verifiedRevision: 4 };
  const again = cold.begin(
    intent(cold, "use-again", useIntent),
    grant(overlappingUse, duplicateAsset),
  );
  if (again.kind !== "Attempt") throw Error("No duplication control attempt");
  await expect(
    cold.prepare(again.attempt, offer(overlappingUse, duplicateAsset), () => true),
  ).rejects.toMatchObject({
    code: "ReservationConflict",
    message: "Exclusive reservation overlaps protected area",
  });
  expect(cold.read().reservationUse(secondOwner)).toBeUndefined();
  expect(cold.read().asset(secondOwner)).toBeUndefined();
}, 30_000);
