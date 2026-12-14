import { expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import { buildTrain } from "../../../asset-packs/vehicles/trains/showroom";
import { fabricate, planTrain, type Member } from "@scenurgy/vehicles-pack/trains";
import { layout as coachLayout } from "../../../asset-packs/vehicles/trains/passenger/layout";
import { local } from "../../../asset-packs/vehicles/trains/track";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { GalleryModel, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

function points(meshes: readonly GalleryMesh[], owners: ReadonlySet<string>): Map<string, Vec3[]> {
  const found = new Map<string, Vec3[]>();
  for (const m of meshes)
    for (const { part, firstIndex, indexCount } of m.surfaces ?? [
      { part: m.part, firstIndex: 0, indexCount: m.indices.length },
    ]) {
      if (!owners.has(part)) continue;
      const list = found.get(part) ?? [];
      for (const i of m.indices.subarray(firstIndex, firstIndex + indexCount))
        list.push([
          m.positions[3 * i] ?? NaN,
          m.positions[3 * i + 1] ?? NaN,
          m.positions[3 * i + 2] ?? NaN,
        ]);
      found.set(part, list);
    }
  return found;
}

it.each([0, 1, 2])(
  "operates distinct freight entrances in a repeated train, LOD %d",
  async (lod) => {
    const cars = [{ kind: "boxcar" }, { kind: "reefer", reverse: true }] as const;
    const groups = [{ cars, repeat: 3 }];
    const common = { groups, numbering: false, vanDoorWidth: 34, vanCrates: 2 } as const;
    const start = await buildTrain({ ...common, vanDoorTravel: 23 }, lod, 42);
    const end = await buildTrain({ ...common, vanDoorTravel: 79 }, lod, 42);
    expect(Number(start.facts?.Reused)).toBeGreaterThan(0);
    const manifest = start.mechanisms;
    validateMechanismManifest(manifest);
    expect(manifest.controls.filter((c) => c.id === "cargo-doors")).toHaveLength(12);
    expect(new Set(manifest.controls.map(({ path }) => path?.join("/"))).size).toBe(18);
    // A reused model and reversed wagon must resolve distinct paths and bounds.
    for (const path of [
      ["train.car4", "left"],
      ["train.car1", "right"],
    ] as const) {
      const door = manifest.controls.find((c) => c.path?.join("/") === path.join("/"));
      if (!door) throw Error("Missing mounted cargo entrances");
      const state = createMechanismState(manifest);
      state.setTarget(door, 0.79, 0);
      const owners = new Set(door.outputs.map(({ part }) => part));
      for (const owner of owners)
        expect(owner.startsWith(path[0] + ".body." + path[1] + ".door")).toBe(true);
      const zero = points(start.meshes, owners),
        posed = points(end.meshes, owners);
      const poses = state.poses(100);
      expect(zero.size).toBeGreaterThanOrEqual(2);
      let distance = 0,
        error = 0;
      for (const owner of owners) {
        const a = zero.get(owner),
          b = posed.get(owner),
          pose = poses.find((q) => q.part === owner);
        if (!a || !b || !pose) throw Error("Missing stock");
        expect(a.length).toBe(b.length);
        for (const [i, v] of a.entries()) {
          const q = b[i];
          if (!q) throw Error("Mismatched stock");
          const t = applyPose(v, { position: pose.translation, rotation: pose.rotation });
          error = Math.max(error, Math.hypot(t[0] - q[0], t[1] - q[1], t[2] - q[2]));
          distance = Math.max(distance, Math.hypot(t[0] - v[0], t[1] - v[1], t[2] - v[2]));
        }
      }
      expect(distance).toBeGreaterThan(0.35);
      expect(error).toBeLessThan(0.00003);
      expect(
        poses
          .filter(({ part }) => !owners.has(part))
          .every(({ translation }) => translation.every((v) => v === 0)),
      ).toBe(true);
    }
  },
  20000,
);

/** Traverse actual skirt, glazing, leaf and moving seal triangles along the
 * car-local X axis. Ignore the opposite wall and seat furniture; hits at
 * the opening now mean blocked access, not just a semantic child match. */
function doorway(
  model: GalleryModel,
  frame: Member,
  signedX: number,
  y: number,
  z: number,
  poses: readonly MechanismPose[],
) {
  const byPart = new Map(poses.map((pose) => [pose.part, pose]));
  const owners = new Set<string>();
  for (const m of model.meshes)
    for (const { part, firstIndex, indexCount } of m.surfaces ?? []) {
      if (!part.startsWith(frame.id + ".coach.")) continue;
      const pose = byPart.get(part);
      const at = (i: number) => {
        const k = 3 * (m.indices[i] ?? NaN);
        const p: Vec3 = [
          m.positions[k] ?? NaN,
          m.positions[k + 1] ?? NaN,
          m.positions[k + 2] ?? NaN,
        ];
        return local(
          frame,
          pose ? applyPose(p, { position: pose.translation, rotation: pose.rotation }) : p,
        );
      };
      for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
        const a = at(i),
          b = at(i + 1),
          c = at(i + 2);
        const det = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]);
        if (Math.abs(det) < 1e-10) continue;
        const u = ((y - a[1]) * (c[2] - a[2]) - (z - a[2]) * (c[1] - a[1])) / det;
        const v = ((b[1] - a[1]) * (z - a[2]) - (b[2] - a[2]) * (y - a[1])) / det;
        const x = a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]);
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001 && signedX * x > Math.abs(signedX) - 0.02)
          owners.add(part);
      }
    }
  return [...owners];
}

it.each([
  [0, "double"],
  [1, "single"],
  [2, "double"],
] as const)(
  "clears the actual passenger aperture on the curved reversed coach at LOD %d (%s)",
  async (lod, doorLeaves) => {
    const groups = [{ cars: [{ kind: "coach", reverse: true }, { kind: "baggage" }] }] as const;
    const request = {
      groups,
      doorLeaves,
      doorGlazing: "full",
      coachDoors: 2,
      coachDoorWidth: 1.7,
      alignment: "left",
      curveRadius: 155,
    } as const;
    const [car] = planTrain(request);
    if (!car) throw Error("Missing coach");
    const [archived] = fabricate(car);
    if (!archived) throw Error("Missing stock");
    const stock = coachLayout(archived);
    expect(archived.parts.some(({ id }) => id.endsWith(".leaf0.seal"))).toBe(false);
    const model = await buildTrain(request, lod, 19);
    const manifest = model.mechanisms;
    validateMechanismManifest(manifest);
    expect(manifest.controls.filter((c) => c.id === "passenger-doors")).toHaveLength(4);
    const live = createMechanismState(manifest);
    const control = manifest.controls.find((c) => c.path?.join("/") === car.id + "/right/door0");
    const bay = stock.doors[0];
    if (!control || !bay) throw Error("Missing live doorway");
    const z = (bay.a + bay.b) / 2,
      y = stock.base + 0.88;
    const root = car.id + ".coach.right.door0";
    const before = doorway(model, car, stock.half, y, z, live.poses(0));
    expect(before).toContain(root + (doorLeaves === "double" ? ".leaf0.seal" : ".leaf0.pane"));
    live.setTarget(control, 1, 0);
    // Probe a full 0.40 m strip, not just one cuboid coordinate.
    for (const delta of [-0.2, 0, 0.2])
      expect(doorway(model, car, stock.half, y, z + delta, live.poses(64))).toEqual([]);
    expect(doorway(model, car, -stock.half, y, z, live.poses(64)).length).toBeGreaterThan(0);
    live.setTarget(control, 0, 65);
    expect(doorway(model, car, stock.half, y, z, live.poses(128))).toEqual(before);
  },
  22000,
);
