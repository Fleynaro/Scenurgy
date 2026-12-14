import { expect, it } from "vitest";
import { sealAssetRecipe } from "@scenurgy/asset-sdk";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import {
  canonicalHash,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { sampleWorldMechanism, verifyMechanismContinuation, WorldJournal } from "@scenurgy/world";
import type { CommandPhase, WorldGenesis } from "@scenurgy/world";
import { InstalledWorldMechanisms, WorldAccess } from "../../../apps/world-host/world-access";
import type { WorldInteractionDraft } from "../../../apps/world-host/world-access";
import { baseFinish, buildModule } from "@scenurgy/levels-pack";

const id = (key: string) => parseDurableId(`test:${key}`, "");
const symbol = (key: string) => parseSymbol(`fixture:${key}`, "");
const owner = id("connectedLevel");
const catalog = "a".repeat(64);
const genesis: WorldGenesis = {
  world: id("world"),
  timeline: id("timeline"),
  seed: parseWorldSeed(37),
  catalog,
  revision: 0,
  nextSequence: 1,
  writerEpoch: 1,
};
const signal = new AbortController().signal;
const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
const recipePin = {
  catalog,
  provider: symbol("doors"),
  packageDigest: "c".repeat(64),
  recipeVersion: 3,
};

const stops = [
  { id: "lower", label: "Lower deck", value: 0 },
  { id: "mezzanine", label: "Mezzanine", value: 0.6 },
  { id: "upper", label: "Upper deck", value: 1 },
] as const;

async function install(
  options: {
    static?: boolean;
    badPart?: boolean;
    namedStops?: boolean;
    observe?: (phase: CommandPhase) => void;
  } = {},
) {
  const journal = new WorldJournal(genesis, {
    instrumentation: {
      start(phase) {
        options.observe?.(phase);
        return { finish: () => undefined };
      },
    },
  });
  const parts = new Set<string>();
  // Exercise the real Levels gate geometry twice, but under a new TEST
  // provider pin. This never changes the signed, static Levels World edition.
  const controls: MechanismManifest["controls"][number][] = [];
  for (const [i, side] of ["west", "east"].entries()) {
    const common = { width: 2, height: 2.5, profile: "chamfer", via: side } as const;
    const { mesh, mechanism } = await buildModule(
      {
        id: side,
        from: "source",
        to: "sink",
        door: "swing",
        open: false,
        turn: 0,
        length: 3,
        steps: 0,
        finish: baseFinish,
        a: { ...common, yaw: 0, at: [i * 8, 0, 0] },
        b: { ...common, yaw: Math.PI, at: [i * 8 + 3, 0, 0] },
      },
      42,
      2,
      signal,
      true,
    );
    if (!mechanism) throw Error("Missing public Levels mechanism");
    for (const draw of mesh)
      for (const surface of draw.surfaces ?? [])
        if (surface.part.startsWith("link." + side + ".door.")) parts.add(surface.part);
    for (const output of mechanism.outputs) expect(parts.has(output.part)).toBe(true);
    controls.push({
      ...mechanism,
      id: "open",
      path: [side],
      label: "Open",
      initial: 0,
      durationTicks: 60,
      ...(options.namedStops ? { stops } : {}),
      outputs: options.badPart
        ? mechanism.outputs.map((output) => ({ ...output, part: "missing.part" }))
        : mechanism.outputs,
    });
  }
  const definitions = [...parts].map((name) => ({
    id: parseLocalId(name, ""),
    type: symbol("DoorPart"),
    pose,
  }));
  const recipe = await sealAssetRecipe({
    ...recipePin,
    dependencyFingerprint: "e".repeat(64),
    construction: {
      schemaVersion: 1,
      bounds: { min: [-4, -1, -4], max: [12, 4, 4] },
      accuracy: "conservative",
      parts: definitions,
      slots: [],
      attachments: [],
      supports: [],
      colliders: [],
      body: { kind: "static" },
      fracture: { kind: "none", reason: symbol("Fixture") },
      lods: [
        {
          level: 0,
          deviation: 0,
          maxTriangles: 10_000,
          maxBytes: 900_000,
          exactParts: definitions.map((part) => part.id),
          ports: [],
        },
      ],
    },
    ...(options.static ? {} : { mechanisms: { schemaVersion: 1, controls } }),
  });
  const attempt = journal.begin(
    {
      world: genesis.world,
      timeline: genesis.timeline,
      catalog,
      commandId: id("bind"),
      hash: await canonicalHash("fixture-door-set"),
      expectedRevision: 0,
    },
    {
      world: genesis.world,
      timeline: genesis.timeline,
      continuity: genesis.world,
      roles: [],
      genesisTypes: ["fixture:ConnectedLevel"],
      subjectGenesis: [],
      destroyIds: [],
      assetBindings: [
        {
          owner,
          frame: genesis.world,
          provider: recipe.provider,
          packageDigest: recipe.packageDigest,
        },
      ],
    },
  );
  if (attempt.kind !== "Attempt") throw Error("Expected fixture birth");
  journal.commit(
    await journal.prepare(
      attempt.attempt,
      {
        events: [
          { kind: "Entity.Genesis", entity: { id: owner, types: ["fixture:ConnectedLevel"] } },
          {
            kind: "Asset.Bind",
            binding: { schemaVersion: 1, owner, frame: genesis.world, pose, recipe },
          },
        ],
        bindings: {},
      },
      () => true,
    ),
  );
  return journal;
}

function wire(): WorldInteractionDraft {
  return {
    schemaVersion: 1,
    op: "World.Interact",
    world: genesis.world,
    timeline: genesis.timeline,
    catalog,
    commandId: id("useWest"),
    expectedRevision: 1,
    address: { owner, occurrencePath: ["west"], controlId: "open" },
    action: { kind: "target", target: 1 },
  };
}

function capabilities(modify = recipePin) {
  return new InstalledWorldMechanisms([
    { ...modify, read: (recipe) => ("mechanisms" in recipe ? recipe.mechanisms : undefined) },
  ]);
}

const unsupported = () => Promise.reject(Error("Mistakenly dispatched to generation"));

it("dispatches a reusable door occurrence from cold World data, accepting wire retries without regenerating a level", async () => {
  const original = await install();
  const journal = WorldJournal.recover(genesis, structuredClone(original.captureRootCheckpoint()));
  const access = new WorldAccess(journal, unsupported, {
    installed: capabilities(),
    tick: () => 40,
    authorize: (command) =>
      command.address.owner === owner && command.address.occurrencePath[0] === "west",
  });
  const request = wire();
  await expect(access.handle(JSON.stringify(request), signal)).resolves.toMatchObject({
    kind: "Committed",
    outcome: { revision: 2 },
  });
  await expect(access.handle(request, signal)).resolves.toMatchObject({
    kind: "Duplicate",
    outcome: { revision: 2 },
  });
  const track = journal.read().mechanism(request.address);
  if (!track) throw Error("Missing committed trajectory");
  expect(sampleWorldMechanism(track, 70)).toBe(0.5);
  expect(
    journal.read().mechanism({ ...request.address, occurrencePath: ["east"] }),
  ).toBeUndefined();
  await expect(
    access.handle(
      { ...request, address: { ...request.address, occurrencePath: ["east"] } },
      signal,
    ),
  ).rejects.toMatchObject({ code: "Unauthorized" });
});

it("does not promote read-only sessions, locked-out actors, legacy static geometry or mismatched recipe pins", async () => {
  const live = await install();
  const session = { installed: capabilities(), tick: () => 0, authorize: () => true };
  await expect(new WorldAccess(live, unsupported).handle(wire(), signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  await expect(
    new WorldAccess(live, unsupported, { ...session, authorize: () => false }).handle(
      wire(),
      signal,
    ),
  ).rejects.toMatchObject({ code: "Unauthorized" });
  const staticWorld = await install({ static: true });
  await expect(
    new WorldAccess(staticWorld, unsupported, session).handle(wire(), signal),
  ).rejects.toMatchObject({ code: "Unauthorized" });
  const otherVersion = capabilities({ ...recipePin, recipeVersion: 1 });
  await expect(
    new WorldAccess(live, unsupported, { ...session, installed: otherVersion }).handle(
      wire(),
      signal,
    ),
  ).rejects.toMatchObject({ code: "Unauthorized" });
  const wrongPart = await install({ badPart: true });
  await expect(
    new WorldAccess(wrongPart, unsupported, session).handle(wire(), signal),
  ).rejects.toMatchObject({ code: "InvalidAsset" });
  expect(live.head().revision).toBe(1);
});

it("refuses client-supplied authority and preserves the original ordinary admission wire", async () => {
  const authenticated = { installed: capabilities(), tick: () => 0, authorize: () => true };
  const live = await install();
  const access = new WorldAccess(live, (source) => Promise.resolve(source), authenticated);
  const ordinary = '{"op":"World.Generate","selector":123.00000000000000001}';
  await expect(access.handle(ordinary, signal)).resolves.toBe(ordinary);
  for (const injected of [{ acceptedTick: 11 }, { profile: { durationTicks: 1, initial: 1 } }]) {
    await expect(access.handle({ ...wire(), ...injected }, signal)).rejects.toMatchObject({
      code: "InvalidProposal",
    });
  }
  expect(live.head().revision).toBe(1);
});

it("accepts only installed named destinations but holds between floors and restarts from cold replay", async () => {
  const live = await install({ namedStops: true });
  let tick = 0;
  const session = { installed: capabilities(), tick: () => tick, authorize: () => true };
  const access = new WorldAccess(live, unsupported, session);
  const start = wire();
  await expect(
    access.handle({ ...start, action: { kind: "target", target: 0.6 + Number.EPSILON } }, signal),
  ).rejects.toThrow("not an installed mechanism destination");
  expect(live.receipt(start.commandId)).toBeUndefined();
  await expect(access.handle(start, signal)).resolves.toMatchObject({ kind: "Committed" });
  tick = 15;
  const stopped = {
    ...start,
    commandId: id("halt"),
    expectedRevision: 2,
    action: { kind: "stop" },
  } as const;
  await expect(access.handle(stopped, signal)).resolves.toMatchObject({ kind: "Committed" });

  const checkpoint = live.captureRootCheckpoint();
  const cold = WorldJournal.recover(genesis, structuredClone(checkpoint));
  const held = cold.read().mechanism(start.address);
  if (!held) throw Error("Missing stopped track");
  expect(held.profile.stops).toEqual(stops);
  expect(Object.isFrozen(held.profile.stops?.[0])).toBe(true);
  expect(sampleWorldMechanism(held, 85)).toBe(0.25);

  const restored = new WorldAccess(cold, unsupported, session);
  tick = 85;
  const restart = {
    ...start,
    commandId: id("mezzanine"),
    expectedRevision: 3,
    action: { kind: "target", target: 0.6 },
  } as const;
  await expect(restored.handle(restart, signal)).resolves.toMatchObject({ kind: "Committed" });
  const resumed = cold.read().mechanism(start.address);
  if (!resumed) throw Error("Missing resumed track");
  expect(sampleWorldMechanism(resumed, 85)).toBe(0.25);
  expect(sampleWorldMechanism(resumed, 140)).toBe(0.6);

  const tampered = checkpoint.batches.map((batch) => ({
    ...batch,
    events: batch.events.map((event) =>
      event.kind === "Mechanism.Command" && event.mechanism.action.kind === "target"
        ? {
            ...event,
            mechanism: { ...event.mechanism, action: { kind: "target", target: 0.34 } as const },
          }
        : event,
    ),
  }));
  expect(() => WorldJournal.recover(genesis, { ...checkpoint, batches: tampered })).toThrow(
    "not an installed mechanism destination",
  );
});

it("reconciles a pre-stop-field receipt without conversion and enriches only future commands under its original recipe", async () => {
  const live = await install({ namedStops: true });
  // Emulate an older host which had the exact recipe but projected only the
  // original initial+duration profile into the journal.
  const legacy = new InstalledWorldMechanisms([
    {
      ...recipePin,
      read: (recipe) => {
        if (!("mechanisms" in recipe)) return undefined;
        const manifest = recipe.mechanisms as MechanismManifest;
        return {
          ...manifest,
          controls: manifest.controls.map((control) => {
            const copy = { ...control };
            delete copy.stops;
            return copy;
          }),
        };
      },
    },
  ]);
  const access = new WorldAccess(live, unsupported, {
    installed: legacy,
    tick: () => 0,
    authorize: () => true,
  });
  const old = { ...wire(), action: { kind: "target", target: 0.3 } } as const;
  await expect(access.handle(old, signal)).resolves.toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(genesis, structuredClone(live.captureRootCheckpoint()));
  const originalTrack = cold.read().mechanism(old.address);
  if (!originalTrack) throw Error("Missing legacy mechanism");
  expect(originalTrack.profile).toEqual({ initial: 0, durationTicks: 60 });
  expect(sampleWorldMechanism(originalTrack, 31)).toBe(0.3);

  const modern = new WorldAccess(cold, unsupported, {
    installed: capabilities(),
    tick: () => 31,
    authorize: () => true,
  });
  await expect(modern.handle(old, signal)).resolves.toMatchObject({ kind: "Duplicate" });
  await expect(
    modern.handle({ ...wire(), commandId: id("modern"), expectedRevision: 2 }, signal),
  ).resolves.toMatchObject({ kind: "Committed" });
  expect(cold.read().mechanism(old.address)?.profile.stops).toEqual(stops);
  const outdated = new WorldAccess(cold, unsupported, {
    installed: legacy,
    tick: () => 50,
    authorize: () => true,
  });
  await expect(
    outdated.handle({ ...wire(), commandId: id("downgrade"), expectedRevision: 3 }, signal),
  ).rejects.toThrow("profile or time disagrees");
  expect(cold.head().revision).toBe(3);
});

it("checks access inside the publication barrier and leaves no stranded one-shot delivery", async () => {
  let allowed = true,
    revoke = false;
  const live = await install({
    observe: (phase) => {
      // Deterministically simulate a player stepping into the gate after async
      // profile resolution and preparation but before its effect is applied.
      if (revoke && phase === "world.command.commit") allowed = false;
    },
  });
  const access = new WorldAccess(live, unsupported, {
    installed: capabilities(),
    tick: () => 47,
    authorize: () => allowed,
  });
  revoke = true;
  await expect(access.handle(wire(), signal)).rejects.toMatchObject({ code: "Unauthorized" });
  expect(live.head().revision).toBe(1);
  expect(live.read().mechanism(wire().address)).toBeUndefined();
  const saved = live.captureRootCheckpoint();
  expect(saved.receipts.at(-1)?.kind).toBe("Cancelled");
  allowed = true;
  revoke = false;
  await expect(access.handle(wire(), signal)).resolves.toMatchObject({ kind: "Cancelled" });
  await expect(
    access.handle({ ...wire(), commandId: id("afterRevocation") }, signal),
  ).resolves.toMatchObject({ kind: "Committed" });
});

it("settles only the interrupted interaction after admission, so a checkpoint can still close", async () => {
  const controller = new AbortController();
  let interrupt = false;
  const live = await install({
    observe: (phase) => {
      if (interrupt && phase === "world.command.commit") controller.abort();
    },
  });
  const access = new WorldAccess(live, unsupported, {
    installed: capabilities(),
    tick: () => 21,
    authorize: () => true,
  });
  interrupt = true;
  await expect(access.handle(wire(), controller.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  const checkpoint = live.captureRootCheckpoint();
  expect(checkpoint.head.revision).toBe(1);
  expect(checkpoint.receipts.at(-1)?.kind).toBe("Cancelled");
  expect(
    WorldJournal.recover(genesis, checkpoint).read().mechanism(wire().address),
  ).toBeUndefined();
});

it("requires exact named stops, writer and lineage through the final cold hash", async () => {
  const journal = await install({ namedStops: true });
  const access = new WorldAccess(journal, unsupported, {
    installed: capabilities(),
    authorize: () => true,
    tick: () => 19,
  });
  await expect(access.handle(wire(), signal)).resolves.toMatchObject({ kind: "Committed" });
  const child = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()))
    .fork(id("reader"))
    .fork(id("grandchild"));
  const asset = child.read().asset(owner);
  if (!asset || !("mechanisms" in asset.recipe)) throw Error("Missing retained door");
  const manifest = asset.recipe.mechanisms as MechanismManifest;
  const verify = (candidate: MechanismManifest, current = signal) =>
    verifyMechanismContinuation(child, child.head(), asset, candidate, current);
  expect(await verify(manifest)).toBe(true);
  const changed = manifest.controls.map((control) => ({
    ...control,
    stops: stops.map((stop, i) => (i === 1 ? { ...stop, value: 0.7 } : stop)),
  }));
  expect(await verify({ ...manifest, controls: changed })).toBe(false);
  expect(
    await verify({ ...manifest, controls: [...manifest.controls, ...manifest.controls] }),
  ).toBe(false);
  expect(
    await verifyMechanismContinuation(
      child,
      child.head(),
      structuredClone(asset),
      manifest,
      signal,
    ),
  ).toBe(false);

  // Preserve the same semantic revision: only the reader's authority changes.
  const obsolete = verify(manifest);
  child.acquireWriter();
  expect(await obsolete).toBe(false);
  const controller = new AbortController();
  const cancelled = verify(manifest, controller.signal);
  controller.abort();
  await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
  expect(await verify(manifest)).toBe(true);
});
