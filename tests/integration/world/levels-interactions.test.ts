import { expect, it } from "vitest";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { freezeData, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { prepareMechanismOptics } from "../../../apps/client/perception/mechanism-rays";
import type { OpticalStamp } from "../../../apps/client/perception/static-rays";
import type { Vec3 } from "@scenurgy/contracts";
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
  restoreLevelsOpticalMembers,
} from "@scenurgy/levels-pack/world";
import type { LevelIntent, LevelsWorldEdition } from "@scenurgy/levels-pack/world";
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

async function publish(kind: LevelsWorldEdition, alternate?: LevelIntent) {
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
  const draft = levelsDraft(journal.head(), alternate ?? decodeLevel(preset.values.layout));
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
    () => Promise.reject(Error("No generation on Continue")),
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
  const access = new WorldAccess(journal, () => Promise.reject(Error("Wrong dispatch")), {
    installed: new InstalledWorldMechanisms([await levelsMechanismCapability()]),
    tick: () => 0,
    authorize: () => true,
  });
  await expect(access.handle(delivery(journal), signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  expect(journal.head().revision).toBe(1);
});

it("refuses forged historical child paths, profiles or delivery identities before projection", async () => {
  const { genesis, journal } = await publish("interactive");
  const installed = new InstalledWorldMechanisms([await levelsMechanismCapability()]);
  const access = new WorldAccess(journal, () => Promise.reject(Error("Wrong dispatch")), {
    installed,
    tick: () => 20,
    authorize: () => true,
  });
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

it("projects the exact pinned Levels faces: opening a rotated World gate changes only that aperture", async () => {
  const { journal } = await publish("interactive");
  const system = await restoreLevels(journal, signal);
  const { alpha: alphaLink, beta: betaLink } = Object.fromEntries(
    system?.plan.links.map((link) => [link.id, link] as const) ?? [],
  );
  if (!system || !alphaLink || !betaLink || !system.model.mechanisms)
    throw Error("Missing independently verified bulkheads");
  const measures = system.measurements.map(({ id }) => id);
  const verified = await restoreLevelsOpticalMembers(journal, measures, signal);
  if (!verified) throw Error("Missing exact optical snapshot for real World");
  expect(verified).toMatchObject({ witness: system.witness, recipeDigest: system.recipeDigest });
  const optics = prepareMechanismOptics(verified.instances);
  let current: OpticalStamp = {
    world: verified.world,
    timeline: verified.timeline,
    frame: verified.frame,
    worldRevision: journal.head().revision,
    tick: 20,
    snapshotEpoch: 1,
  };
  const capture = () => {
    const read = journal.read();
    const changes =
      system.model.mechanisms?.controls.flatMap((control) => {
        const track = read.mechanism({
          owner: system.owner,
          occurrencePath: control.path ?? [],
          controlId: control.id,
        });
        return track
          ? [
              {
                id: control.id,
                path: control.path ?? [],
                from: track.from,
                target: track.to,
                tick: track.startTick,
              },
            ]
          : [];
      }) ?? [];
    if (!system.model.mechanisms) throw Error("Missing motion manifest");
    const poses = createMechanismState(system.model.mechanisms, {
      schemaVersion: 1,
      tick: current.tick,
      changes,
    }).poses(current.tick);
    const instances = verified.instances.flatMap((instance) => {
      const owned = new Set(
        instance.mechanisms?.controls.flatMap((c) => c.outputs.map(({ part }) => part)),
      );
      return owned.size
        ? [{ id: instance.id, poses: poses.filter(({ part }) => owned.has(part)) }]
        : [];
    });
    // This test includes every real construction source, but only grants
    // coverage to a bounded cell around these short probes.
    const covered = [{ min: [-2, -1, -2], max: [8, 4, 8] }] as const;
    return optics.capture({ stamp: current, instances }, covered, () => current);
  };
  const ray = (link: typeof alphaLink, side = 0.35) => {
    const { yaw, at, width } = link.a;
    const p = (along: number): Vec3 => [
      at[0] + Math.cos(yaw) * along - Math.sin(yaw) * side * width,
      at[1] + 0.85,
      at[2] + Math.sin(yaw) * along + Math.cos(yaw) * side * width,
    ];
    return { expected: current, from: p(-0.17), to: p(0.18) };
  };
  const before = capture();
  const jamb = before(ray(alphaLink, 0.52));
  expect(jamb).toMatchObject({ kind: "Blocked" });
  if (jamb.kind === "Blocked") expect(jamb.surface.part).not.toContain(".door.");
  for (const link of [alphaLink, betaLink]) {
    const result = before(ray(link));
    expect(result).toMatchObject({
      kind: "Blocked",
      surface: { instance: parseDurableId(`levels:assembly:link.${link.id}`, "") },
    });
    if (result.kind === "Blocked")
      expect(result.surface.part).toContain(`link.${link.id}.door.split.leaf.`);
  }
  const assets = new InstalledWorldMechanisms([await levelsMechanismCapability()]);
  const world = new WorldAccess(journal, () => Promise.reject(Error("not a generate request")), {
    installed: assets,
    tick: () => current.tick,
    authorize: () => true,
  });
  await expect(
    world.handle({ ...delivery(journal, "openRotated"), address: beta }, signal),
  ).resolves.toMatchObject({
    kind: "Committed",
  });
  current = { ...current, worldRevision: journal.head().revision, tick: 110, snapshotEpoch: 2 };
  const after = capture();
  expect(after(ray(betaLink))).toMatchObject({ kind: "Clear", transmission: 1 });
  expect(after(ray(alphaLink))).toMatchObject({ kind: "Blocked" });
  expect(after(ray(alphaLink, 0.52))).toEqual(jamb);
  expect(before(ray(betaLink))).toMatchObject({ kind: "Unknown", reason: "StaleSnapshot" });
  expect(
    await restoreLevelsOpticalMembers(journal, [parseLocalId("link.missing", "")], signal),
  ).toBeUndefined();
});

// A digest authenticates bytes, not whether the original room graph owns
// those travel vectors. Simulate a detached, well-formed but inconsistent
// recipe after cold loading, before the first public command is resolved.
it("rechecks retained gate profiles against their authored aperture before granting a host command", async () => {
  const { journal } = await publish("interactive");
  const binding = journal.read().asset(levelsIds.owner);
  const manifest = (await restoreLevels(journal, signal))?.model.mechanisms;
  const first = manifest?.controls[0],
    second = manifest?.controls[1];
  if (!binding || !manifest || !first || !second) throw Error("Two gates required");
  const installed = new InstalledWorldMechanisms([await levelsMechanismCapability()]);
  const { digest, ...body } = binding.recipe;
  expect(await hashAssetRecipe(body)).toBe(digest);
  await expect(installed.resolve(binding, alpha)).resolves.toMatchObject({ durationTicks: 90 });
  for (const wrong of [
    { ...first, durationTicks: 180 },
    { ...first, initial: 1 - first.initial },
    { ...first, outputs: second.outputs },
    {
      ...first,
      outputs: first.outputs.map((output) =>
        output.kind === "translate" ? { ...output, delta: [0, 0, 0.02] } : output,
      ),
    },
  ]) {
    const data = { ...body, mechanisms: { ...manifest, controls: [wrong, second] } };
    const recipe = freezeData({ ...data, digest: await hashAssetRecipe(data) });
    await expect(installed.resolve({ ...binding, recipe }, alpha)).rejects.toMatchObject({
      code: "InvalidAsset",
    });
  }
  await expect(installed.resolve(binding, beta)).resolves.toMatchObject({ durationTicks: 90 });
  expect(journal.head().revision).toBe(1);
});

it("recovers a mixed run of doors when only the World specifies the seed", async () => {
  const links = (["swing", "shutter", "iris"] as const).map((door, i) => ({
    id: door,
    door,
    from: "room" + String(i),
    to: "room" + String(i + 1),
    open: i % 2 === 0,
    bearing: 0,
    run: 8,
    width: 3.1,
  }));
  const { journal } = await publish("interactive", {
    rooms: Array.from({ length: 4 }, (_, i) => ({ id: "room" + String(i) })),
    links,
  });
  const binding = journal.read().asset(levelsIds.owner);
  if (!binding) throw Error("No admitted mixed layout");
  const installed = new InstalledWorldMechanisms([await levelsMechanismCapability()]);
  // Simultaneous requests must share one cold recipe and independent addresses.
  await Promise.all(
    links.map(async (link) => {
      const profile = await installed.resolve(binding, {
        ...alpha,
        occurrencePath: ["link", link.id, "gate"],
      });
      expect(profile).toEqual({ durationTicks: 90, initial: link.open ? 1 : 0 });
    }),
  );
  await expect(installed.resolve(binding, alpha)).resolves.toBeUndefined();
}, 10000);
