import { expect, it } from "vitest";
import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { batch, fabricate, Pen, planTrain } from "@scenurgy/vehicles-pack/trains";
import type { Car } from "@scenurgy/vehicles-pack/trains";
import { local } from "@scenurgy/vehicles-pack/trains/track";

/** @param car - Body assembly from the public fabrication path.
 * @param level - Requested representation. @returns The actual indexed
 * wagon vertices grouped by stable semantic owner, in car axes. The lookup
 * deliberately uses slot ranges rather than testing authoring callbacks. */
function surfaces(car: Car, level: number) {
  const draws = new Pen(level).render([car]);
  if (!draws) throw Error("Unexpected budget rejection");
  const owners = new Map<string, string>();
  const visible = new Set<string>();
  for (const part of car.parts) {
    if (!part.id.startsWith("body.") || part.last < level) continue;
    visible.add(part.id);
    for (const finish of part.paints)
      owners.set(car.d.id + "." + part.id + "." + car.finish(finish), part.id);
  }
  const points = new Map<string, number[][]>();
  for (const draw of draws) {
    let offset = 0;
    for (const range of draw.surfaces) {
      if (range.firstIndex !== offset) throw Error("Gap in a material partition");
      offset += range.indexCount;
      if (!range.slot.startsWith(car.d.id + ".body.")) continue;
      const id = owners.get(range.slot);
      if (!id) throw Error("Unbound visible slot " + range.slot);
      const list = points.get(id) ?? [];
      for (let j = range.firstIndex; j < offset; j++) {
        const i = (draw.indices[j] ?? -1) * 3;
        const vertex = local(car.d, [
          draw.positions[i] ?? NaN,
          draw.positions[i + 1] ?? NaN,
          draw.positions[i + 2] ?? NaN,
        ]);
        if (!vertex.every(Number.isFinite)) throw Error("Non-finite vertex");
        list.push([...vertex]);
      }
      points.set(id, list);
    }
    expect(offset).toBe(draw.indices.length);
  }
  expect(new Set(points.keys())).toEqual(visible);
  return points;
}

/** @param input - One sparse train request.
 * @returns Its first physical car. Throw if an empty witness reaches a probe. */
function first(input: Parameters<typeof planTrain>[0]) {
  const [member] = planTrain(input);
  if (!member) throw Error("Missing member");
  const [body] = fabricate(member);
  if (!body) throw Error("Missing body");
  return body;
}

it("fits every freight body to its own deck on a curve and reduces all three representations", () => {
  const members = planTrain({
    alignment: "right",
    width: 2.3,
    height: 2.4,
    length: 10,
    carLength: 10,
    groups: [
      {
        cars: [
          { kind: "log", overrides: { logRows: 6, logCount: 8, logLoad: "pipes" } },
          { kind: "reefer", reverse: true, overrides: { vanDoorTravel: 100, reeferFans: 3 } },
          { kind: "container", overrides: { containerTiers: 2, containerBays: 3 } },
          { kind: "hopper", overrides: { hopperCovered: false, hopperGates: 5, binLoad: "sand" } },
          { kind: "boxcar", overrides: { vanCrates: 3, vanCladding: "wood" } },
          { kind: "autorack", overrides: { rackAutos: 2, rackSides: "open" } },
          { kind: "flatbed", overrides: { flatLoad: "centerbeam", flatBays: 2 } },
          { kind: "tank", reverse: true, overrides: { tankSection: "elliptical", tankHatches: 4 } },
          { kind: "gondola", overrides: { binLoad: "empty", width: 3.5, length: 30 } },
        ],
      },
    ],
  });
  for (const member of members) {
    const [car] = fabricate(member);
    if (!car) throw Error("Missing rigid body");
    expect(car.ports).toContainEqual(
      expect.objectContaining({ id: "body", role: "mount", at: [0, member.deck, 0] }),
    );
    const ids = new Set(car.parts.map((part) => part.id));
    expect(ids.size).toBe(car.parts.length);
    for (const part of car.parts) {
      const k = part.id.lastIndexOf(".");
      if (k >= 0 && !ids.has(part.id.slice(0, k))) throw Error("Orphan " + part.id);
    }
    let previous = Infinity;
    for (const level of [0, 1, 2]) {
      const points = surfaces(car, level);
      let corners = 0,
        min = Infinity,
        max = 0,
        width = 0,
        length = 0;
      for (const group of points.values())
        for (const [x = NaN, y = NaN, z = NaN] of group) {
          corners++;
          min = Math.min(min, y);
          max = Math.max(max, y);
          width = Math.max(width, 2 * Math.abs(x));
          length = Math.max(length, 2 * Math.abs(z));
        }
      expect(corners).toBeLessThan(previous);
      previous = corners;
      // Absolute points along the curve have already been quantised to
      // Float32. One tenth of a millimetre covers the round trip at 120 m.
      expect(min).toBeCloseTo(member.deck, 4);
      expect(max).toBeLessThanOrEqual(member.deck + 5.5001);
      expect(width).toBeCloseTo(member.width, 4);
      expect(length).toBeCloseTo(member.length, 4);
    }
  }
});

/** @param corners - Consecutive triangles in car axes.
 * @param y - Probe height. @param z - Offset along the car.
 * @returns Whether the parallel X ray intersects any surface. Three equal
 * edge signs put the target inside the YZ projection. Ignore triangles
 * parallel to the ray, whose projection area vanishes. */
function hit(corners: readonly number[][], y: number, z: number) {
  for (let i = 0; i < corners.length; i += 3) {
    const edge = (a: number, b: number) => {
      const u = corners[i + a],
        v = corners[i + b];
      return (
        ((u?.[1] ?? NaN) - y) * ((v?.[2] ?? NaN) - z) -
        ((u?.[2] ?? NaN) - z) * ((v?.[1] ?? NaN) - y)
      );
    };
    const a = edge(0, 1),
      b = edge(1, 2),
      c = edge(2, 0);
    if (Math.abs(a + b + c) > 1e-9 && (Math.min(a, b, c) >= 0 || Math.max(a, b, c) <= 0))
      return true;
  }
  return false;
}

it("opens a real van doorway at every LOD, preserving wall and moving leaf identities", () => {
  for (const travel of [0, 100]) {
    const car = first({ kind: "boxcar", length: 10, vanDoorWidth: 40, vanDoorTravel: travel });
    const y = car.d.deck + 1.117,
      z = 0.173;
    expect(car.ports.filter((p) => p.role === "entry")).toHaveLength(travel ? 2 : 0);
    for (const level of [0, 1, 2]) {
      const points = surfaces(car, level);
      const hits = Array.from(points)
        .filter(([, p]) => hit(p, y, z))
        .map(([k]) => k);
      // At this height the ray also crosses each door's third pressed rib.
      // Distant stock has no rib surfaces and cannot return their owners.
      const leaves = ["body.left.doorfront", "body.right.doorfront"];
      const expected = leaves.flatMap((leaf) => (level === 2 ? [leaf] : [leaf, leaf + ".rib2"]));
      expect(hits.sort()).toEqual(travel ? [] : expected);
      expect(hit(points.get("body.left.front") ?? [], y, 4.13)).toBe(true);
    }
  }
});

it("removes optional equipment without losing neighbouring obligations", () => {
  const disabled = first({ kind: "tank", tankCatwalk: false, tankHatches: 4, tankLadder: true });
  expect(disabled.parts.filter((p) => p.type === "Manhole")).toHaveLength(4);
  expect(disabled.parts.some((p) => p.type === "Ladder" || p.type === "Walkway")).toBe(false);
  const empty = first({ kind: "log", logBunks: 7, logLoad: "empty" });
  expect(empty.parts.filter((p) => p.type === "Stake")).toHaveLength(14);
  expect(empty.parts.some((p) => p.type === "Log" || p.type === "Strap")).toBe(false);
  const covered = first({ kind: "hopper", hopperCovered: true, binLoad: "coal", hopperHatches: 9 });
  expect(covered.parts.filter((p) => p.type === "Hatch")).toHaveLength(9);
  expect(covered.parts.some((p) => p.type === "Aggregate")).toBe(false);
  expect(() => planTrain({ kind: "container", containerTiers: 3 })).toThrow();
});

/** @param level - LOD and synthetic occurrence number. @param count - XYZ capacity.
 * @param clearFinish - PBR distinction even on identical paint keys.
 * @returns A small rigid gallery record. The extra unreferenced XYZ tuples
 * deliberately force the next mesh's first index across the 16-bit boundary. */
function sample(level: number, count: number, clearFinish = 0): GalleryModel {
  const part = "train.car" + String(level) + ".body.floor";
  return {
    meshes: [
      {
        part,
        material: "trains:finish-gear",
        color: [0.2, 0.3, 0.4],
        clearFinish,
        positions: new Float32Array(3 * count),
        normals: new Float32Array(3 * count),
        indices: new Uint16Array([0, 1, 2]),
        ...(level === 1
          ? {
              surfaces: [
                { slot: parseLocalId(part + ".gear", ""), part, firstIndex: 0, indexCount: 3 },
              ],
            }
          : {}),
      },
    ],
    facts: { LOD: level, Parts: 4, Attachments: 2, Supports: 1, Colliders: 3 },
  };
}
it("merges exact PBR only, rebases picked ranges, protects cached streams and checks bytes before allocation", () => {
  const near = sample(0, 65533),
    mid = sample(1, 3),
    far = sample(2, 3, 0.01);
  const { meshes, facts } = batch([near, mid, far]);
  expect(meshes).toHaveLength(2);
  expect(meshes[0]?.indices).toEqual(new Uint32Array([0, 1, 2, 65533, 65534, 65535]));
  expect(meshes[1]?.indices).toBeInstanceOf(Uint16Array);
  expect(meshes[1]?.positions.buffer).not.toBe(far.meshes[0]?.positions.buffer);
  expect(meshes[0]?.surfaces).toEqual(
    [0, 1].map((i) => ({
      part: "train.car" + String(i) + ".body.floor",
      slot: "train.car" + String(i) + ".body.floor.gear",
      firstIndex: 3 * i,
      indexCount: 3,
    })),
  );
  expect(facts).toMatchObject({
    Cars: 3,
    Draws: 2,
    Triangles: 3,
    Parts: 12,
    Attachments: 6,
    Supports: 3,
    Colliders: 9,
    Near: 1,
    Mid: 1,
    Far: 1,
  });
  expect(() => batch(Array.from({ length: 64 }, () => near))).toThrow(/64 MiB/u);
});

/** @param cloud - Measured XYZ tuples, in consecutive indexed triangle order.
 * @param axis - Shared longitudinal or transverse coordinate.
 * @returns Both support planes along this axis. */
function extent(cloud: readonly number[][], axis: number) {
  const samples = cloud.map((p) => p[axis] ?? NaN);
  return [Math.min(...samples), Math.max(...samples)] as const;
}

/** @param a - First set of extruded vertices. @param b - Second set.
 * @param axis - Their longitudinal axis, absent from the cross-section test.
 * @returns Whether the two extents overlap along that axis and at least one
 * shared section vertex survives the Float32 round trip. A mere overlap of
 * boxes would miss air gaps between inscribed circular approximations. */
function contact(a: readonly number[][], b: readonly number[][], axis: number) {
  const [lo, hi] = extent(a, axis),
    [low, high] = extent(b, axis);
  return (
    Math.min(high, hi) > Math.max(low, lo) &&
    a.some((p) =>
      b.some((q) => p.every((v, i) => i === axis || Math.abs(v - (q[i] ?? NaN)) < 1e-5)),
    )
  );
}

it("keeps diagonal log contacts, chock tangencies and container seats through tessellation changes", () => {
  const flat = first({ kind: "flatbed", flatLoad: "coils", flatBays: 3 });
  const logs = first({ kind: "log", logRows: 4, logCount: 5, logStagger: 100 });
  const containers = first({ kind: "container", containerTiers: 2, containerCastings: false });
  for (const level of [0, 1, 2]) {
    const coils = surfaces(flat, level),
      wood = surfaces(logs, level),
      boxes = surfaces(containers, level);
    for (const name of ["rear", "front"])
      expect(contact(coils.get("body.load0") ?? [], coils.get("body.load0." + name) ?? [], 0)).toBe(
        true,
      );
    const upper = wood.get("body.row1log0") ?? [];
    for (const n of [0, 1])
      expect(contact(upper, wood.get("body.row0log" + String(n)) ?? [], 2)).toBe(true);
    const bottom = extent(boxes.get("body.bay0tier0") ?? [], 1);
    const lock = extent(boxes.get("body.bay0tier1.left.rear.lock") ?? [], 1);
    const top = extent(boxes.get("body.bay0tier1") ?? [], 1);
    expect(lock[0]).toBeLessThanOrEqual(bottom[1]);
    expect(lock[1]).toBeGreaterThanOrEqual(top[0]);
  }
});
