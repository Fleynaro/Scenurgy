import { expect, it } from "vitest";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  decodeLevel,
  levelsCapability,
  levelsDraft,
  levelsMechanismCapability,
  levelsScope,
  levelsWorld,
  restoreLevels,
} from "@scenurgy/levels-pack/world";
import gallery from "@scenurgy/levels-pack/gallery";
import { WorldJournal } from "@scenurgy/world";
import { InstalledWorldMechanisms, WorldAccess } from "@scenurgy/world-host/world-access";
import { createUprightSweep } from "../../../apps/client/physics/capsule-sweep";
import { activateStaticContacts } from "../../../apps/client/physics/static-contacts";
import {
  controlAddress,
  levelMotion,
  levelStaticPins,
  mountLevelMovers,
} from "../../../apps/client/player/capabilities/levels/runtime";
import { native } from "./static-contact-scene";

it("moves pinned Levels geometry and native gate together; sibling stays blocked through cold resume", async () => {
  const id = (name: string) => parseDurableId("test:" + name, "");
  const { catalog } = await levelsWorld("interactive");
  const genesis = {
    world: id("world"),
    timeline: id("root"),
    seed: parseWorldSeed(161),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const signal = new AbortController().signal;
  const preset = gallery
    .find((card) => card.id === "layout")
    ?.presets.find((p) => p.name === "Independent bulkheads");
  if (typeof preset?.values.layout !== "string") throw Error("Missing authored test geometry");
  const registry = new InstalledLayoutRegistry([await levelsCapability(undefined, "interactive")]);
  const generated = await registry.handle(
    journal,
    levelsDraft(journal.head(), decodeLevel(preset.values.layout)),
    signal,
  );
  expect(generated.kind).toBe("Committed");
  const system = await restoreLevels(journal, signal);
  if (!system?.model.mechanisms) throw Error("Unverified realized installation");
  const { owner, frame, witness, recipeDigest, plan, construction, staticContacts } = system;
  const manifest = system.model.mechanisms;
  const [first, second] = manifest.controls,
    [runA, runB] = plan.links;
  if (!first || !second || !runA || !runB) throw Error("Missing independent gates");
  const binding = journal.read().asset(owner);
  if (!binding) throw Error("Unbound interactive level");
  const motion = levelMotion(journal, owner, recipeDigest, witness, manifest);
  const access = new WorldAccess(journal, () => Promise.reject(Error("Wrong operation")), {
    installed: new InstalledWorldMechanisms([await levelsMechanismCapability()]),
    tick: motion.tick,
    authorize: (request) => request.address.owner === owner,
  });
  const { candidates, pins } = await levelStaticPins(owner, frame, staticContacts, construction);
  await expect(
    levelStaticPins(owner, frame, staticContacts.slice(1), construction),
  ).rejects.toThrow("membership");
  const impostor = staticContacts.map((m, i) =>
    i === 0 ? { ...m, triangles: m.triangles.map((v) => v + 1) } : m,
  );
  await expect(levelStaticPins(owner, frame, impostor, construction)).rejects.toThrow("triangles");
  const covered = { min: levelsScope.min, max: levelsScope.max };
  await native(async (scene) => {
    let movers: ReturnType<typeof mountLevelMovers> | undefined;
    let projected: readonly MechanismPose[] = [];
    const lease = await activateStaticContacts(
      scene,
      { frame, epoch: 1, tick: 0, covered, pins },
      candidates,
      () => ({ frame, epoch: 1, tick: motion.tick() }),
      {
        attach() {
          movers = mountLevelMovers(
            scene,
            owner,
            construction,
            manifest,
            binding.pose,
            covered,
            motion,
            (poses) => {
              projected = poses;
            },
          );
          return movers;
        },
      },
    );
    if (lease.kind !== "Activated" || !movers)
      throw Error("Missing verified composite native lease");
    const query = createUprightSweep(scene, lease.current, {
      radius: 0.34,
      height: 1.75,
      maxDistance: 4,
      endpointError: 1e-5,
    });
    function across(run: typeof runA) {
      if (!run) throw Error("Missing link");
      const stamp = lease.kind === "Activated" ? lease.current() : undefined;
      const centre = run.a.at,
        yaw = run.a.yaw;
      const at = (sign: number): Vec3 => [
        centre[0] + sign * Math.cos(yaw),
        centre[1] + 0.92,
        centre[2] + sign * Math.sin(yaw),
      ];
      if (!stamp) throw Error("Missing native stamp");
      return query.check({ ...stamp, from: at(-1), to: at(1) }).kind;
    }
    try {
      expect(across(runA)).toBe("Blocked");
      expect(across(runB)).toBe("Blocked");
      const initial = structuredClone(projected);
      const { world, timeline } = journal.head();
      expect(
        (
          await access.handle(
            {
              schemaVersion: 1,
              op: "World.Interact",
              world,
              timeline,
              catalog,
              commandId: id("opening"),
              expectedRevision: 1,
              address: controlAddress(owner, first),
              action: { kind: "target", target: 1 },
            },
            signal,
          )
        ).kind,
      ).toBe("Committed");
      for (let n = 0; n < 15; n++) movers.step();
      expect(motion.at(first).current).toBeGreaterThan(0);
      expect(motion.at(first).current).toBeLessThan(1);
      const saved = motion.snapshot();
      const parent = WorldJournal.recover(
        genesis,
        structuredClone(journal.captureRootCheckpoint()),
      );
      const cold = parent.fork(id("continued"));
      const coldMotion = levelMotion(cold, owner, recipeDigest, witness, manifest, saved);
      expect(coldMotion.tick()).toBe(saved.tick);
      expect(coldMotion.poses()).toEqual(projected);
      const forkAccess = new WorldAccess(cold, () => Promise.reject(Error("Wrong operation")), {
        installed: new InstalledWorldMechanisms([await levelsMechanismCapability()]),
        tick: coldMotion.tick,
        authorize: (request) => request.address.owner === owner,
      });
      expect(
        (
          await forkAccess.handle(
            {
              schemaVersion: 1,
              op: "World.Interact",
              world,
              timeline: cold.head().timeline,
              catalog,
              commandId: id("closing"),
              expectedRevision: 2,
              address: controlAddress(owner, first),
              action: { kind: "target", target: 0 },
            },
            signal,
          )
        ).kind,
      ).toBe("Committed");
      const tail = cold.captureForkCheckpoint();
      expect(tail.batches.map(({ revision }) => revision)).toEqual([3]);
      expect(tail.receipts.map(({ timeline }) => timeline)).toEqual([cold.head().timeline]);
      const replayed = WorldJournal.recoverFork(parent, tail);
      expect(replayed.read().mechanism(controlAddress(owner, first))?.to).toBe(0);
      for (let n = 0; n <= first.durationTicks; n += 2) movers.step();
      expect(across(runA)).toBe("Clear");
      expect(across(runB)).toBe("Blocked");
      expect(
        projected
          .filter((pose, i) => JSON.stringify(pose) !== JSON.stringify(initial[i]))
          .map((pose) => pose.part),
      ).toEqual(first.outputs.map((output) => output.part));
    } finally {
      query.dispose();
      lease.dispose();
    }
  });
});
