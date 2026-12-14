import { expect, it } from "vitest";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { WorldJournal, sampleWorldMechanism } from "@scenurgy/world";
import type { WorldGenesis } from "@scenurgy/world";
import {
  decodeLevel,
  levelsCapability,
  levelsDraft,
  levelsIds,
  levelsMechanismCapability,
  levelsWorld,
  restoreLevels,
} from "@scenurgy/levels-pack/world";
import type { LevelsWorldEdition } from "@scenurgy/levels-pack/world";
import gallery from "@scenurgy/levels-pack/gallery";
import { InstalledWorldMechanisms, WorldAccess } from "@scenurgy/world-host/world-access";
import type { WorldInteractionDraft } from "@scenurgy/world-host/world-access";

const id = (key: string) => parseDurableId(`levels-test:${key}`, "");
const signal = new AbortController().signal;
const alpha = {
  owner: levelsIds.owner,
  occurrencePath: ["link", "alpha", "gate"],
  controlId: "open",
};
const beta = {
  owner: levelsIds.owner,
  occurrencePath: ["link", "beta", "gate"],
  controlId: "open",
};

async function publish(kind: LevelsWorldEdition) {
  const { catalog } = await levelsWorld(kind);
  const genesis: WorldGenesis = {
    world: id("world"),
    timeline: id("original"),
    seed: parseWorldSeed(37),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const builder = gallery.find(({ id }) => id === "layout");
  const preset = builder?.presets.find(({ name }) => name === "Independent bulkheads");
  if (!builder || typeof preset?.values.layout !== "string") throw new Error("Missing graph");
  const draft = levelsDraft(journal.head(), decodeLevel(preset.values.layout));
  const recipient = await levelsCapability(async (values) => {
    expect(values.gateMotion ?? false).toBe(kind === "interactive");
    return structuredClone(await builder.build(values));
  }, kind);
  const registry = new InstalledLayoutRegistry([recipient]);
  const result = await registry.handle(journal, draft, signal);
  expect(result).toMatchObject({ kind: "Committed" });
  return { journal, genesis, registry };
}

function delivery(journal: WorldJournal, key = "openAlpha"): WorldInteractionDraft {
  const { world, timeline, catalog, revision } = journal.head();
  return {
    op: "World.Interact",
    schemaVersion: 1,
    world,
    timeline,
    catalog,
    commandId: id(key),
    expectedRevision: revision,
    address: alpha,
    action: { kind: "target", target: 1 },
  };
}

it("opens one reusable child via the public World transport and cold-continues without a geometry write", async () => {
  const { genesis, journal, registry } = await publish("interactive");
  const birth = await restoreLevels(journal, signal);
  if (!birth) throw Error("Initial World evidence missing");
  const { construction, staticContacts } = birth;
  expect(birth.model.mechanisms?.controls.map((control) => control.path)).toEqual([
    alpha.occurrencePath,
    beta.occurrencePath,
  ]);
  expect(staticContacts).toHaveLength(5);
  expect(
    construction.colliders.filter((c) => c.response === "solid" && c.shape.kind === "box"),
  ).toHaveLength(4);
  for (const draw of birth.model.meshes)
    for (const range of draw.surfaces ?? [])
      if (range.part.includes(".door.split.leaf."))
        expect(range).not.toHaveProperty("contactOffset");

  let tick = 23;
  const session = {
    installed: new InstalledWorldMechanisms([await levelsMechanismCapability()]),
    tick: () => tick,
    authorize: ({ address }: WorldInteractionDraft) => address.owner === levelsIds.owner,
  };
  const access = new WorldAccess(journal, (raw, signal) => registry.handle(journal, raw, signal), {
    ...session,
    authorize: (command) => session.authorize({ ...command, op: "World.Interact" }),
  });
  const request = delivery(journal);
  await expect(access.handle(JSON.stringify(request), signal)).resolves.toMatchObject({
    kind: "Committed",
    outcome: { revision: 2 },
  });
  await expect(access.handle(request, signal)).resolves.toMatchObject({
    kind: "Duplicate",
    outcome: { revision: 2 },
  });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const continued = cold.fork(id("continued"));
  const before = continued.snapshot();
  const reopened = await restoreLevels(continued, signal);
  expect(reopened?.recipeDigest).toBe(birth.recipeDigest);
  expect(continued.snapshot()).toEqual(before);
  const track = continued.read().mechanism(alpha);
  if (!track) throw Error("Missing cold track");
  expect(sampleWorldMechanism(track, 68)).toBe(0.5);
  expect(continued.read().mechanism(beta)).toBeUndefined();
  tick = 68;
  const coldAccess = new WorldAccess(
    continued,
    async () => {
      throw Error("No generation on Continue");
    },
    {
      ...session,
      authorize: (command) => session.authorize({ ...command, op: "World.Interact" }),
    },
  );
  const stop = { ...delivery(continued, "stopAlpha"), action: { kind: "stop" } } as const;
  await expect(coldAccess.handle(stop, signal)).resolves.toMatchObject({
    kind: "Committed",
    outcome: { revision: 3 },
  });
  const stopped = continued.read().mechanism(alpha);
  if (!stopped) throw Error("Missing stopped track");
  expect(sampleWorldMechanism(stopped, 250)).toBe(0.5);
  expect(continued.read().mechanism(beta)).toBeUndefined();
  expect(continued.read().asset(levelsIds.owner)?.recipe.digest).toBe(birth.recipeDigest);
});

it("does not retrofit interactive capability or moving contacts into an existing static installation", async () => {
  const { genesis, journal } = await publish("static");
  expect(genesis.catalog).not.toBe((await levelsWorld("interactive")).catalog);
  expect((await restoreLevels(journal, signal))?.model.mechanisms).toBeUndefined();
  const access = new WorldAccess(
    journal,
    async () => {
      throw Error("Wrong dispatch");
    },
    {
      installed: new InstalledWorldMechanisms([await levelsMechanismCapability()]),
      tick: () => 0,
      authorize: () => true,
    },
  );
  await expect(access.handle(delivery(journal), signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  expect(journal.head().revision).toBe(1);
});

it("refuses forged historical child paths, profiles or delivery identities before projection", async () => {
  const { genesis, journal } = await publish("interactive");
  const installed = new InstalledWorldMechanisms([await levelsMechanismCapability()]);
  const access = new WorldAccess(
    journal,
    async () => {
      throw Error("Wrong dispatch");
    },
    {
      installed,
      tick: () => 20,
      authorize: () => true,
    },
  );
  await expect(access.handle(delivery(journal), signal)).resolves.toMatchObject({
    kind: "Committed",
  });
  const checkpoint = journal.captureRootCheckpoint();
  const batch = checkpoint.batches[1],
    event = batch?.events[0];
  if (!batch || event?.kind !== "Mechanism.Command") throw Error("Missing interaction receipt");

  for (const changed of [
    { address: { ...alpha, occurrencePath: ["link", "uninstalled", "gate"] } },
    { profile: { ...event.mechanism.profile, durationTicks: 90_000 } },
    // This destination and sibling exist. Still, neither was the admitted delivery.
    { address: beta },
    { action: { kind: "target", target: 0.7 } as const },
  ]) {
    const forged = WorldJournal.recover(genesis, {
      ...checkpoint,
      batches: checkpoint.batches.map((entry) =>
        entry === batch
          ? {
              ...entry,
              events: [
                { kind: "Mechanism.Command", mechanism: { ...event.mechanism, ...changed } },
              ],
            }
          : entry,
      ),
    });
    expect(forged.head().revision).toBe(2);
    expect(await restoreLevels(forged, signal)).toBeUndefined();
  }
});
