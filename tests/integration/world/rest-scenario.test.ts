import { readFile } from "node:fs/promises";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { expect, it, vi } from "vitest";
import { JoineryChairProvider } from "@scenurgy/interior-pack";
import { canonicalHash } from "@scenurgy/contracts";
import { activateSolidBody } from "../../../apps/client/physics/primitive-physics";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { joinerySeatScenario as scenario } from "@scenurgy/interior-pack/chair-rest";
import { clearRestLanes, restMotionTicks, type RestRuntime } from "@scenurgy/generation/rest";
import { WorldJournal, type WorldGenesis } from "@scenurgy/world";
import {
  InstalledWorldMechanisms,
  openInstalledWorldAccess,
} from "@scenurgy/world-host/world-access";

const id = (name: string) => parseDurableId("occupancy:" + name, "");
const signal = new AbortController().signal;

async function fixture(style: "ladder" | "upholstered" = "upholstered") {
  const kit = await scenario.installation();
  const genesis: WorldGenesis = {
    world: id("world"),
    timeline: id("root"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(17),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  const demand = scenario.draft(genesis, { style, wood: "walnut" }, id("prepare"));
  const admitted = await new GenerationGateway(kit.metadata, scenario.authority(genesis)).admit(
    canonicalJson(demand),
  );
  if (admitted.kind !== "Admitted") throw Error("Missing admitted intent");
  expect(scenario.demand(admitted.ir)).toEqual({ style, wood: "walnut" });
  const birth = openInstalledWorldAccess(journal, [await scenario.capability()], undefined, {
    ...journal.snapshot(),
    hash: admitted.hash,
  });
  expect(await birth.handle(demand, signal)).toMatchObject({ kind: "Committed" });
  const restored = await scenario.restore(journal, signal);
  if (!restored) throw Error("No restored seat");
  return { genesis, journal, ...restored };
}

function client(journal: WorldJournal, runtime: RestRuntime, index = 0, authorize = () => true) {
  const actor = runtime.actors[index];
  if (!actor) throw Error("Missing actor");
  const rest = runtime.session(actor, authorize);
  let clock = 0;
  const access = openInstalledWorldAccess(journal, [], {
    installed: new InstalledWorldMechanisms([]),
    authorize: () => false,
    tick: () => clock,
    rest,
  });
  const request = (commandId: string, kind: "occupy" | "vacate" = "occupy") => {
    const head = journal.head();
    return {
      op: "World.Interact",
      schemaVersion: 1,
      world: head.world,
      timeline: head.timeline,
      catalog: head.catalog,
      expectedRevision: head.revision,
      commandId: id(commandId),
      address: runtime.port.address,
      action: { kind },
    };
  };
  return {
    actor,
    request,
    settle: (tick: number) => rest.settle(tick, signal),
    send: (command: unknown, tick: number) => {
      clock = tick;
      return access.handle(command, signal);
    },
  };
}

it.each(["ladder", "upholstered"] as const)(
  "retains the %s child, reserves before arrival, commits after contact, releases only after egress",
  async (style) => {
    const { genesis, journal, runtime } = await fixture(style);
    const owner = runtime.port.address.owner;
    const a = client(journal, runtime),
      b = client(journal, runtime, 1);
    const request = a.request("enter");
    const original = runtime.sample(0);
    expect(original.phase).toBe("vacant");
    expect(original.actors).toHaveLength(2);
    expect(await a.send(request, 12)).toMatchObject({ kind: "Committed" });
    expect(await a.send(request, 12)).toMatchObject({ kind: "Duplicate" });
    expect(runtime.sample(12).actors).toEqual(original.actors);
    expect(runtime.sample(12)).toMatchObject({
      phase: "approaching",
      actor: a.actor,
      endTick: 108,
    });
    expect(journal.read().relations(owner, "interior:isSeated", "in", undefined, 2)).toHaveLength(
      0,
    );
    await expect(b.send(b.request("second"), 13)).rejects.toMatchObject({
      code: "ReservationConflict",
    });
    await expect(a.settle(107)).rejects.toMatchObject({ code: "ReservationConflict" });
    await expect(b.settle(108)).rejects.toMatchObject({ code: "Unauthorized" });
    expect(runtime.sample(108).phase).toBe("approaching");
    const frames = Array.from(
      { length: restMotionTicks + 1 },
      (_, i) => runtime.sample(i + 12).actors,
    );
    for (const [i, frame] of frames.entries()) {
      const occupant = frame[0];
      if (!occupant) throw Error("Missing occupant");
      expect(frame[1]).toEqual(original.actors[1]);
      const hip = occupant.capsules.find((s) => s.id === "pelvis");
      if (!hip) throw Error("No measured pelvis contact");
      if (i < restMotionTicks)
        expect(hip.from[1] - hip.radius).toBeGreaterThan(runtime.port.placed.position[1]);
      else expect(hip.from[1] - hip.radius).toBeCloseTo(runtime.port.placed.position[1], 12);
      for (const part of occupant.capsules) {
        if (part.id.startsWith("thigh"))
          expect(Math.hypot(...part.to.map((x, j) => x - (part.from[j] ?? 0)))).toBeCloseTo(
            0.43,
            10,
          );
        if (part.id.startsWith("shin")) expect(part.from[1] - part.radius).toBeCloseTo(0, 10);
      }
    }
    const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
    const resumed = await scenario.restore(cold, signal);
    if (!resumed) throw Error("Cold seat missing");
    expect(resumed.runtime.sample(84).actors).toEqual(frames[72]);
    const first = client(cold, resumed.runtime),
      second = client(cold, resumed.runtime, 1);
    expect(await first.settle(108)).toMatchObject({ kind: "Committed" });
    expect(resumed.runtime.sample(110)).toMatchObject({ phase: "seated", actor: a.actor });
    expect(cold.read().relations(owner, "interior:isSeated", "in", undefined, 2)).toEqual([
      { from: a.actor, relation: "interior:isSeated", to: owner },
    ]);
    await expect(second.send(second.request("leaveOther", "vacate"), 111)).rejects.toMatchObject({
      code: "Unauthorized",
    });
    expect(await first.send(first.request("leave", "vacate"), 112)).toMatchObject({
      kind: "Committed",
    });
    expect(cold.read().relations(owner, "interior:isSeated", "in", undefined, 2)).toHaveLength(0);
    await expect(second.send(second.request("noCutting"), 204)).rejects.toMatchObject({
      code: "ReservationConflict",
    });
    const parent = WorldJournal.recover(genesis, structuredClone(cold.captureRootCheckpoint()));
    const branch = parent.fork(id("continued"));
    const last = await scenario.restore(branch, signal);
    if (!last) throw Error("Forked seat missing");
    expect(last.runtime.sample(145).actors).toEqual(frames[63]);
    expect(await client(branch, last.runtime).settle(208)).toMatchObject({ kind: "Committed" });
    expect(last.runtime.sample(210)).toMatchObject({ phase: "vacant", actors: original.actors });
    const next = client(branch, last.runtime, 1);
    expect(await next.send(next.request("take"), 220)).toMatchObject({ kind: "Committed" });
    const continued = WorldJournal.recoverFork(
      parent,
      structuredClone(branch.captureForkCheckpoint()),
    );
    expect((await scenario.restore(continued, signal))?.runtime.sample(221).actor).toEqual(
      second.actor,
    );
  },
);

it("rejects conflicting lanes, a blocked floor or low ceiling before allowing any claim", async () => {
  const f = await fixture();
  const [a, b] = f.runtime.actors;
  if (!a || !b) throw Error("No actor");
  const actors = [
    { id: a, waiting: [-0.65, 1.25] as const },
    { id: b, waiting: [0.65, 1.25] as const },
  ];
  expect(clearRestLanes(f.runtime.port, f, actors)).toBe(true);
  expect(
    clearRestLanes(f.runtime.port, f, [
      { id: a, waiting: [0.66, 1.27] },
      { id: b, waiting: [0.65, 1.25] },
    ]),
  ).toBe(false);
  expect(
    clearRestLanes(f.runtime.port, { ...f, floor: { ...f.floor, max: [2, 0.9] } }, actors),
  ).toBe(false);
  expect(
    clearRestLanes(f.runtime.port, { ...f, scope: { ...f.scope, max: [2, 1.5, 2] } }, actors),
  ).toBe(false);
});

it("does not admit client times, actors, completion actions, wrong generations or expired grants", async () => {
  const { journal, runtime } = await fixture();
  const good = client(journal, runtime);
  const bad = client(journal, runtime, 0, () => false);
  const head = journal.head(),
    base = good.request("enter");
  await expect(bad.send(base, 1)).rejects.toMatchObject({ code: "Unauthorized" });
  await expect(good.send({ ...base, expectedRevision: 0 }, 1)).rejects.toMatchObject({
    code: "StaleRevision",
  });
  await expect(
    good.send({ ...base, address: { ...base.address, occurrencePath: ["seat"] } }, 1),
  ).rejects.toMatchObject({ code: "Unauthorized" });
  for (const changed of [
    { actor: id("outside") },
    { tick: 42 },
    { action: { kind: "contact" } },
    { action: { kind: "occupy", actor: good.actor } },
  ]) {
    await expect(good.send({ ...base, ...changed }, 2)).rejects.toMatchObject({
      code: "InvalidProposal",
    });
  }
  expect(journal.head()).toBe(head);
  expect(() => runtime.session(id("outside"), () => true)).toThrow("No active");
  let reads = 0;
  const expiring = client(journal, runtime, 0, () => ++reads < 4);
  await expect(expiring.send(base, 3)).rejects.toMatchObject({ code: "Unauthorized" });
  expect(journal.head().revision).toBe(1);
  expect(runtime.sample(3).phase).toBe("vacant");
  expect(await good.send(good.request("retry"), 4)).toMatchObject({ kind: "Committed" });
});

it("does not strand the reserved actor when contact publication loses its grant", async () => {
  const { genesis, journal, runtime } = await fixture();
  const good = client(journal, runtime);
  expect(await good.send(good.request("enter"), 4)).toMatchObject({ kind: "Committed" });
  let checks = 0;
  const revoked = client(journal, runtime, 0, () => ++checks < 4);
  await expect(revoked.settle(100)).rejects.toMatchObject({ code: "Unauthorized" });
  expect(runtime.sample(100).phase).toBe("approaching");
  expect(journal.head().revision).toBe(2);
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const resumed = await scenario.restore(cold, signal);
  if (!resumed) throw Error("Failed to resume after revoked contact");
  expect(await client(cold, resumed.runtime).settle(101)).toMatchObject({ kind: "Committed" });
  expect((await scenario.restore(cold, signal))?.runtime.sample(101).phase).toBe("seated");
});

it("selects exactly one simultaneous claimant and never authorizes a stale session or another actor's receipt", async () => {
  const { journal, runtime } = await fixture();
  const stale = await scenario.restore(journal, signal);
  if (!stale) throw Error("Missing parallel view");
  const first = client(journal, runtime),
    second = client(journal, runtime, 1);
  const commands = [first.request("first"), second.request("second")] as const;
  const results = await Promise.allSettled([
    first.send(commands[0], 9),
    second.send(commands[1], 9),
  ]);
  expect(
    results.filter((r) => r.status === "fulfilled" && r.value.kind === "Committed"),
  ).toHaveLength(1);
  expect(journal.head().revision).toBe(2);
  const winner = runtime.sample(9).actor;
  const loser = winner === first.actor ? second : first;
  await expect(
    loser.send(winner === first.actor ? commands[0] : commands[1], 10),
  ).rejects.toMatchObject({ code: "CommandConflict" });
  expect(() => stale.runtime.sample(10)).toThrow("renewed evidence");
  expect((await scenario.restore(journal, signal))?.runtime.sample(10).actor).toBe(winner);
});

it("checks a complete lane against the actual deployed stock and a second misplaced body", async () => {
  const f = await fixture();
  const [a, b] = f.runtime.actors;
  if (!a || !b) throw Error("No occupants");
  const actors = [
    { id: a, waiting: [-0.65, 1.25] as const },
    { id: b, waiting: [0.65, 1.25] as const },
  ];
  const levels = structuredClone(f.levels);
  // Move only a distant visible rail into the middle of the approach. The
  // contact, the rest port and the original solid remain valid on their own.
  const rail = levels[1]?.geometry.find((batch) =>
    batch.surfaces.some((s) => s.slot === "frontApron.finish"),
  );
  if (!rail) throw Error("Missing rail");
  for (let i = 2; i < rail.positions.length; i += 3)
    rail.positions[i] = (rail.positions[i] ?? 0) + 0.66;
  expect(clearRestLanes(f.runtime.port, { ...f, levels }, actors)).toBe(false);
  const { construction } = f.prepared;
  const colliders = construction.colliders.map((c) =>
    c.part === "frontApron" && c.response === "solid"
      ? { ...c, pose: { ...c.pose, position: [0, 0, 0.66] as const } }
      : c,
  );
  expect(
    clearRestLanes(
      f.runtime.port,
      { ...f, prepared: { ...f.prepared, construction: { ...construction, colliders } } },
      actors,
    ),
  ).toBe(false);
});

it("requires an unchanged isolated scene on both live and cold readers", async () => {
  const { genesis, journal, runtime } = await fixture();
  const occupant = client(journal, runtime);
  await occupant.send(occupant.request("reserve"), 8);
  const { world, timeline, catalog, revision } = journal.head();
  const type = "interior:KinematicOccupant";
  const who = id("third");
  const transaction = journal.begin(
    {
      world,
      timeline,
      catalog,
      commandId: id("separateEdit"),
      hash: await canonicalHash("separateEdit"),
      expectedRevision: revision,
    },
    {
      world,
      timeline,
      continuity: world,
      roles: [],
      genesisTypes: [type],
      subjectGenesis: [],
      destroyIds: [],
    },
  );
  if (transaction.kind !== "Attempt") throw Error("Missing scene edit");
  journal.commit(
    await journal.prepare(
      transaction.attempt,
      { events: [{ kind: "Entity.Genesis", entity: { id: who, types: [type] } }], bindings: {} },
      (check) => check.after.entity(who)?.status === "live",
    ),
  );
  await expect(occupant.settle(104)).rejects.toMatchObject({ code: "StaleRevision" });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  expect(await scenario.restore(cold, signal)).toBeUndefined();
});

it.each(["ladder", "upholstered"] as const)(
  "confirms both hip contacts against native %s stock without rebuilding during movement",
  async (style) => {
    const f = await fixture(style);
    const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
    const havok = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer });
    const engine = new NullEngine(),
      scene = new Scene(engine);
    const builds = vi.spyOn(JoineryChairProvider.prototype, "build");
    try {
      scene.useRightHandedSystem = true;
      if (!scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, havok)))
        throw Error("Havok unavailable");
      const physics = scene.getPhysicsEngine();
      if (!physics) throw Error("No physics engine");
      const node = new TransformNode("retainedChair", scene);
      node.position.set(...f.binding.pose.position);
      const lease = activateSolidBody(node, f.prepared.construction, 128);
      try {
        const actor = client(f.journal, f.runtime);
        expect(await actor.send(actor.request("sit"), 5)).toMatchObject({ kind: "Committed" });
        const end = 5 + restMotionTicks;
        for (let tick = 5; tick < end; tick++) f.runtime.sample(tick);
        const hips = f.runtime.sample(end).actors[0]?.capsules.find((c) => c.id === "pelvis");
        if (!hips) throw Error("Missing hip");
        for (const [x, y, z] of [hips.from, hips.to]) {
          const hit = physics.raycast(new Vector3(x, y, z), new Vector3(x, 0, z));
          expect(hit.hasHit).toBe(true);
          expect(hit.hitPointWorld.y).toBeCloseTo(y - hips.radius, 4);
          expect(hit.hitNormalWorld.y).toBeCloseTo(1, 4);
        }
        expect(await actor.settle(end)).toMatchObject({ kind: "Committed" });
        expect(await actor.send(actor.request("rise", "vacate"), end + 2)).toMatchObject({
          kind: "Committed",
        });
        expect(await actor.settle(end + 2 + restMotionTicks)).toMatchObject({ kind: "Committed" });
        expect(builds).not.toHaveBeenCalled();
      } finally {
        lease.dispose();
      }
    } finally {
      builds.mockRestore();
      scene.dispose();
      engine.dispose();
    }
  },
);
