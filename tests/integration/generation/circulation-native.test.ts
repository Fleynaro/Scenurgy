import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { DurableId, GenerationDraft, Vec3 } from "@scenurgy/contracts";
import {
  circulationDraft,
  installedCirculation,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { traverseNativeHall } from "../hall/hall-native-route";
import { nativeHallWalker } from "../hall/hall-native-world";
import { withNativeContacts } from "../physics/native-contact-chamber";
import type { ChamberBody } from "../physics/native-contact-chamber";

const signal = new AbortController().signal;
const ground = parseDurableId("probe:ground", "");

/**
 * The request deliberately contains neither a stair nor a door position. The
 * gateway chooses the enclosure, derives compatible occupants, and commits the
 * physical assembly. In the two-command variant the enclosure already exists
 * in a newly opened journal, under a different name. Its original pose and
 * recipe are immutable even when the new connection would be easier elsewhere.
 */
async function recover(seed: number, retained: boolean) {
  const root = {
    world: parseDurableId("probe:survey", ""),
    timeline: parseDurableId("probe:first", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(seed),
    catalog: (await installedCirculation()).metadata.lock,
  };
  const registry = await installedWorldGeneration(),
    base = circulationDraft(root);
  let writer = new WorldJournal(root);
  let firstOwner: DurableId | undefined;
  if (retained) {
    const first = await registry.handle(
      writer,
      {
        ...base,
        scope: { ...base.scope, min: [36, -8, 0] },
        entities: [{ id: "stock", type: "circulation:Loft", reuse: "new" }],
      },
      signal,
    );
    if (first.kind !== "Committed" || !first.outcome.bindings.stock)
      throw Error("No owned foundation");
    firstOwner = first.outcome.bindings.stock;
    writer = WorldJournal.recover(root, structuredClone(writer.captureRootCheckpoint()));
  }
  const old = firstOwner && writer.read().asset(firstOwner);
  const role = retained ? "refuge" : "mill";
  const constraints = [
    author.require("arrival", "circulation:approachable", author.ref(role)),
    author.require("rise", "circulation:upperAccess", author.ref(role)),
  ];
  const request: GenerationDraft = {
    ...base,
    expectedRevision: writer.head().revision,
    commandId: "probe:access",
    entities: [
      {
        id: role,
        type: "circulation:Shelter",
        ...(firstOwner
          ? { reuse: "existing-only" as const, worldRef: firstOwner }
          : { reuse: "new" as const }),
      },
    ],
    constraints: retained ? constraints.reverse() : constraints,
  };
  const written = await registry.handle(writer, canonicalJson(request), signal);
  if (written.kind !== "Committed") throw Error("No completed route: " + JSON.stringify(written));
  const shell = written.outcome.bindings[role];
  if (!shell) throw Error("No enclosure");
  const prefix = structuredClone(writer.captureRootCheckpoint());
  const cold = WorldJournal.recover(root, prefix);
  if (firstOwner) {
    expect(shell).toBe(firstOwner);
    expect(cold.read().asset(shell)).toEqual(old);
  }
  const built = await restoreCirculation(cold, signal);
  if (!built) throw Error("No recovered assembly");
  expect((await registry.handle(cold, request, signal)).kind).toBe("GenerationFinalized");
  expect(cold.captureRootCheckpoint()).toEqual(prefix);
  const incident = (relation: string) => {
    const incoming = cold.read().relations(shell, relation, "in", undefined, 4);
    expect(incoming).toHaveLength(1);
    const edge = incoming[0];
    if (!edge) throw Error("Missing support");
    return edge.from;
  };
  return {
    built,
    ids: {
      hall: shell,
      apron: incident("circulation:continues"),
      stair: incident("circulation:ascentIn"),
    },
  };
}
type Assembly = Awaited<ReturnType<typeof recover>>;

/** Only the test points move into frame metres; the actual independently stored
 * vertices are never transformed to hide an incorrectly placed floor or stair.
 * All recovered parts AND the underlying terrain participate simultaneously.
 * Testing both streams in separate chambers catches an invisible plug as well
 * as a convincing picture masking a hole in the contact surface. */
async function traverse({ built, ids }: Assembly, stream: "geometry" | "collision") {
  const bodies: ChamberBody[] = [{ owner: ground, contact: built.terrain.geometry }];
  const frame = built.terrain.frame;
  expect(built.terrain.cell).toMatchObject({ x: 0, z: 0 });
  for (const { physical, offer } of built.parts) {
    if (!offer.owner || !physical.mesh || physical.mesh.frame !== frame)
      throw Error("Lost a physical participant");
    bodies.push({ owner: offer.owner, contact: physical.mesh[stream] });
  }
  const pose = built.parts.find((p) => p.offer.owner === ids.hall)?.physical.pose;
  const run = built.parts.find((p) => p.offer.owner === ids.apron)?.physical.run;
  if (!pose || !run) throw Error("Missing approach or threshold");
  const floorM = pose.floorMm / 1000;
  const place = ([x, y, z]: Vec3): Vec3 => [
    pose.westMm / 1000 + x,
    floorM + y,
    pose.centerZmm / 1000 + z,
  ];
  const { radiusM: radius, heightM: height } = nativeHallWalker;
  return withNativeContacts(
    {
      frame,
      bodies,
      covered: { min: [0, -8, 0], max: [64, 32, 64] },
      profile: { radius, height, maxDistance: 64, endpointError: 1e-5 },
    },
    (q) => {
      // Exercise the whole approach before entering the common stair oracle.
      // A recognised join proves only the last 500 mm on each side of the door.
      const start = (run.start - pose.westMm) / 1000 + radius;
      expect(start).toBeLessThan(-1);
      const from = place([start, height / 2 + 0.01, 0]),
        to = place([-1, height / 2 + 0.01, 0]);
      expect(q.sweep(from, to)).toMatchObject({ kind: "Clear" });
      for (let x = start; x < -1; x += 0.125)
        for (const dz of [-radius, 0, radius]) {
          const support = q.ray(place([x, 0.05, dz]), place([x, -0.05, dz]));
          if (
            support.kind !== "Hit" ||
            support.owner !== ids.apron ||
            Math.abs(support.position[1] - floorM) > 1e-4
          )
            throw Error("Approach gap " + JSON.stringify({ stream, x, dz, support }));
        }
      const journey = traverseNativeHall(
        {
          floorM,
          ray: (a, b) => q.ray(place(a), place(b)),
          sweep: (a, b) => q.sweep(place(a), place(b)),
        },
        ids,
      );
      expect(q.sweep(to, from)).toMatchObject({ kind: "Clear" });
      return journey;
    },
  );
}

it.each([
  { seed: 73, retained: false },
  { seed: 8101, retained: true },
  { seed: 96523, retained: true },
])(
  "walks every committed support of an installed approach and level change, seed $seed, retained=$retained",
  async ({ seed, retained }) => {
    const restored = await recover(seed, retained);
    const contact = await traverse(restored, "collision");
    const visible = await traverse(restored, "geometry");
    expect(visible).toEqual(contact);
    expect(contact.rises).toHaveLength(16);
    expect(contact.rises.reduce((n, r) => n + r, 0)).toBeCloseTo(3, 4);
    expect(contact.ascentCasts).toBeGreaterThan(32);
    expect(contact.returnCasts).toBe(contact.ascentCasts);
    expect(contact.supportRays).toBeGreaterThan(150);
  },
  15000,
);

it("does not borrow support from the terrain or picture after losing a committed approach surface", async () => {
  const { built, ids } = await recover(127, true);
  // Keep vertical and bottom triangles. The bearing ground still exists, just 125 mm
  // too low, so accepting any downward hit (or the render buffer) would be unsound.
  const parts = built.parts.map((p) => {
    if (p.offer.owner !== ids.apron) return p;
    const mesh = p.physical.mesh;
    if (!mesh) throw Error("No approach mesh");
    const { positions, indices } = mesh.collision;
    const remaining: number[] = [];
    for (let i = 0; i < indices.length; i += 3) {
      const face = indices.subarray(i, i + 3);
      if (!face.every((k) => positions[k * 3 + 1] === p.physical.floor / 1000))
        remaining.push(...face);
    }
    expect(remaining.length).toBeGreaterThan(0);
    expect(remaining.length).toBeLessThan(indices.length);
    const collision = {
      ...mesh.collision,
      indices:
        indices instanceof Uint16Array ? Uint16Array.from(remaining) : Uint32Array.from(remaining),
    };
    return { ...p, physical: { ...p.physical, mesh: { ...mesh, collision } } };
  });
  const damaged = { built: { ...built, parts }, ids };
  expect((await traverse(damaged, "geometry")).rises).toHaveLength(16);
  await expect(traverse(damaged, "collision")).rejects.toThrow("Approach gap");
}, 15000);
