import { expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { buildTrain } from "../../../asset-packs/vehicles/trains/showroom";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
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
    expect(manifest.controls).toHaveLength(12);
    expect(new Set(manifest.controls.map(({ path }) => path?.join("/"))).size).toBe(12);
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
