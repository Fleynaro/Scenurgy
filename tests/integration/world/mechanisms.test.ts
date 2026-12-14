import { expect, it } from "vitest";
import { canonicalHash, parseDurableId, parseSymbol, parseWorldSeed } from "@scenurgy/contracts";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { executeMechanismCommand, sampleWorldMechanism, WorldJournal } from "@scenurgy/world";
import type { AssetBinding, MechanismCommandAuthority, MechanismCommandRequest, MutationGrant, WorldGenesis } from "@scenurgy/world";

const id = (value: string) => parseDurableId(value, "");
const genesis: WorldGenesis = {
  world: id("interaction:world"), timeline: id("interaction:main"), seed: parseWorldSeed(41), catalog: "a".repeat(64),
  revision: 0, nextSequence: 1, writerEpoch: 1,
};
const owner = id("interaction:building");
const scope: MutationGrant = { world: genesis.world, timeline: genesis.timeline, continuity: genesis.world,
  genesisTypes: ["example:Hall"], subjectGenesis: [], destroyIds: [], roles: [] };
const address = (leaf: string) => ({ owner, occurrencePath: ["level.0", leaf], controlId: "open" });
const left = address("west");
const right = address("east");

async function setup() {
  const journal = new WorldJournal(genesis);
  const data = { provider: parseSymbol("example:hall", ""), catalog: genesis.catalog,
    packageDigest: "b".repeat(64), dependencyFingerprint: "c".repeat(64),
    recipeVersion: 2, construction: {} };
  const binding: AssetBinding = { schemaVersion: 1, owner, frame: genesis.world,
    pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] }, recipe: { ...data, digest: await hashAssetRecipe(data) } };
  const started = journal.begin({ world: genesis.world, timeline: genesis.timeline, catalog: genesis.catalog,
    commandId: id("interaction:install"), hash: await canonicalHash(binding), expectedRevision: 0 },
  { ...scope, assetBindings: [{ owner, frame: genesis.world, provider: data.provider, packageDigest: data.packageDigest }] });
  if (started.kind !== "Attempt") throw Error("Expected install");
  journal.commit(await journal.prepare(started.attempt, { events: [
    { kind: "Entity.Genesis", entity: { id: owner, types: ["example:Hall"] } },
    { kind: "Asset.Bind", binding },
  ], bindings: {} }, () => true));
  let tick = 0;
  const authority: MechanismCommandAuthority = {
    resolve: (asset, command) =>
      asset.recipe.digest === binding.recipe.digest && command.address.controlId === "open" &&
      command.address.occurrencePath[0] === "level.0" && command.address.occurrencePath.length === 2 &&
      ["east", "west"].includes(command.address.occurrencePath[1] ?? "") ? { initial: 0, durationTicks: 60 } : undefined,
    tick: () => tick,
  };
  const command = (suffix: string, expectedRevision: number, patch: Partial<MechanismCommandRequest> = {}): MechanismCommandRequest => ({
    schemaVersion: 1, world: genesis.world, timeline: genesis.timeline, catalog: genesis.catalog,
    commandId: id(`interaction:${suffix}`), expectedRevision, address: left, action: { kind: "target", target: 1 }, ...patch,
  });
  return { journal, authority, setTick: (next: number) => { tick = next; }, command };
}

function sample(journal: WorldJournal, where: typeof left, tick: number): number {
  const track = journal.read().mechanism(where);
  if (!track) throw Error("Missing mechanism track");
  return sampleWorldMechanism(track, tick);
}

it("reverses and stops without rewriting construction or crossing into a sibling, including cold save and replay mid-motion", async () => {
  const { journal, authority, setTick, command } = await setup();
  const initial = journal.read();
  const legacy = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  expect(legacy.read().mechanism(left)).toBeUndefined();
  const open = command("openWest", 1);
  expect((await executeMechanismCommand(journal, open, authority)).kind).toBe("Committed");
  expect(initial.mechanism(left)).toBeUndefined();
  setTick(15);
  await executeMechanismCommand(journal, command("openEast", 2, { address: right }), authority);
  setTick(30);
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  expect(sample(cold, left, 30)).toBe(0.5);
  expect(sample(cold, right, 30)).toBe(0.25);
  expect((await executeMechanismCommand(cold, open, authority)).kind).toBe("Duplicate");
  await executeMechanismCommand(cold, command("reverseWest", 3, { action: { kind: "target", target: 0 } }), authority);
  expect(sample(cold, left, 45)).toBe(0.25);
  expect(sample(cold, right, 45)).toBe(0.5);
  setTick(45);
  await executeMechanismCommand(cold, command("stopWest", 4, { action: { kind: "stop" } }), authority);
  const stopped = WorldJournal.recover(genesis, structuredClone(cold.captureRootCheckpoint()));
  expect(sample(stopped, left, 1060)).toBe(0.25);
  expect(sample(stopped, right, 1060)).toBe(1);
  expect(stopped.read().asset(owner)).toEqual(initial.asset(owner));
  expect(stopped.batches(undefined, 10).map(batch => batch.events.length)).toEqual([2, 1, 1, 1, 1]);
});

it("rejects stale, unregistered, mutated and time-travel commands with no publication", async () => {
  const { journal, authority, setTick, command } = await setup();
  await expect(executeMechanismCommand(journal, command("stale", 0), authority)).rejects.toMatchObject({ code: "StaleRevision" });
  await expect(executeMechanismCommand(journal, command("secret", 1, { address: address("private") }), authority)).rejects.toMatchObject({ code: "Unauthorized" });
  await expect(executeMechanismCommand(journal, { ...command("clock", 1), acceptedTick: 15 }, authority)).rejects.toMatchObject({ code: "InvalidProposal" });
  setTick(20);
  await executeMechanismCommand(journal, command("open", 1), authority);
  await expect(executeMechanismCommand(journal, command("open", 2), authority)).rejects.toMatchObject({ code: "CommandConflict" });
  setTick(19);
  await expect(executeMechanismCommand(journal, command("backdated", 2), authority)).rejects.toMatchObject({ code: "InvalidProposal" });
  expect(journal.head().revision).toBe(2);
  expect(journal.batches(undefined, 10)).toHaveLength(2);
  expect(sample(journal, left, 50)).toBe(0.5);
  // A deterministic refusal never reserves a claim which blocks every later save.
  expect(journal.captureRootCheckpoint().receipts).toHaveLength(2);
});

it("keeps tombstone history but never admits or projects interactions on a destroyed owner", async () => {
  const { journal, authority, command } = await setup();
  await executeMechanismCommand(journal, command("open", 1), authority);
  const live = journal.read();
  const destroy = journal.begin({ world: genesis.world, timeline: genesis.timeline, catalog: genesis.catalog,
    commandId: id("interaction:destroy"), hash: await canonicalHash("destroy"), expectedRevision: 2 },
  { ...scope, destroyIds: [owner] });
  if (destroy.kind !== "Attempt") throw Error("Expected destroy");
  journal.commit(await journal.prepare(destroy.attempt, {
    events: [{ kind: "Entity.Destroy", entity: owner }], bindings: {},
  }, () => true));
  expect(live.mechanism(left)).not.toBeUndefined();
  expect(journal.read().mechanism(left)).toBeUndefined();
  await expect(executeMechanismCommand(journal, command("dead", 3), authority)).rejects.toMatchObject({ code: "Unauthorized" });
});

it("does not let worker output spoof a host-granted mechanism target", async () => {
  const { journal, command } = await setup();
  const asset = journal.read().asset(owner);
  if (!asset) throw Error("Missing test binding");
  const { world, timeline, catalog, commandId, expectedRevision, action } = command("forged", 1);
  const write = { schemaVersion: 1, address: left, recipe: asset.recipe.digest,
    acceptedTick: 0, profile: { initial: 0, durationTicks: 60 }, action } as const;
  const admitted = journal.begin({ world, timeline, catalog, commandId, expectedRevision, hash: await canonicalHash(write) },
    { ...scope, mechanismWrite: write });
  if (admitted.kind !== "Attempt") throw Error("Expected mechanism attempt");
  await expect(journal.prepare(admitted.attempt, {
    events: [{ kind: "Mechanism.Command", mechanism: { ...write, action: { kind: "target", target: 0.75 } } }],
    bindings: {},
  }, () => true)).rejects.toMatchObject({ code: "Unauthorized" });
  expect(journal.read().mechanism(left)).toBeUndefined();
  expect(journal.head().revision).toBe(1);
});

it("does not recover a mechanism command redirected to a different pinned recipe", async () => {
  const { journal, authority, command } = await setup();
  await executeMechanismCommand(journal, command("open", 1), authority);
  const saved = journal.captureRootCheckpoint();
  const batches = saved.batches.map(batch => ({
    ...batch,
    events: batch.events.map(event => event.kind === "Mechanism.Command"
      ? { ...event, mechanism: { ...event.mechanism, recipe: "d".repeat(64) } }
      : event),
  }));
  expect(() => WorldJournal.recover(genesis, { ...saved, batches })).toThrow("exact live asset binding");
});
