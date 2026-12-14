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
import { sampleWorldMechanism, WorldJournal } from "@scenurgy/world";
import type { WorldGenesis } from "@scenurgy/world";
import { InstalledWorldMechanisms, WorldAccess } from "../../../apps/world-host/world-access";
import type { WorldInteractionDraft } from "../../../apps/world-host/world-access";
import { gate } from "../../../asset-packs/levels/shell/opening";
import { Skin } from "../../../asset-packs/levels/shell/surface";
import { baseFinish } from "../../../asset-packs/levels/plan/spec";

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

async function install(options: { static?: boolean; badPart?: boolean } = {}) {
  const journal = new WorldJournal(genesis);
  const parts = new Set<string>();
  // Exercise the real Levels gate geometry twice, but under a new TEST
  // provider pin. This never changes the signed, static Levels World edition.
  const controls: MechanismManifest["controls"] = ["west", "east"].map((side, i) => {
    const skin = new Skin(side, baseFinish, 0, 42);
    gate(
      skin,
      { width: 1.8, height: 2.5, profile: "chamfer", yaw: 0, at: [i * 8, 0, 0], via: side },
      "swing",
      false,
    );
    for (const draw of skin.meshes())
      for (const surface of draw.surfaces ?? []) parts.add(surface.part);
    const leaf = `${side}.door.swing.0`;
    expect(parts.has(leaf)).toBe(true);
    return {
      id: "open",
      path: [side],
      label: "Open",
      initial: 0,
      durationTicks: 60,
      outputs: [
        {
          kind: "hinge",
          axis: [0, 1, 0],
          pivot: [i * 8, 0, 0.9],
          radians: Math.PI / 2,
          part: options.badPart ? "missing.part" : leaf,
        },
      ],
    };
  });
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

const unsupported = async () => {
  throw Error("Mistakenly dispatched to generation");
};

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
  const access = new WorldAccess(live, async (source) => source, authenticated);
  const ordinary = '{"op":"World.Generate","selector":123.00000000000000001}';
  await expect(access.handle(ordinary, signal)).resolves.toBe(ordinary);
  for (const injected of [{ acceptedTick: 11 }, { profile: { durationTicks: 1, initial: 1 } }]) {
    await expect(access.handle({ ...wire(), ...injected }, signal)).rejects.toMatchObject({
      code: "InvalidProposal",
    });
  }
  expect(live.head().revision).toBe(1);
});
