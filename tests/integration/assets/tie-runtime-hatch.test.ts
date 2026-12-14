import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import { tieBomberGallery } from "@scenurgy/star-wars-pack/spacecraft/tie-bomber";
import { tieFighterGallery } from "@scenurgy/star-wars-pack/spacecraft/tie-fighter";
import { tieInterceptorGallery } from "@scenurgy/star-wars-pack/spacecraft/tie-interceptor";
import {
  buildTiePod,
  mountTieHatch,
  tieHatchControlId,
} from "@scenurgy/star-wars-pack/spacecraft/tie-pod";
import { expect, it } from "vitest";

const address = { id: tieHatchControlId };
const controls = (model: GalleryModel) => {
  if (!model.mechanisms) throw new Error("Expected visible hatch controls");
  return model.mechanisms;
};

function geometry(model: GalleryModel, part: string): Vec3[] {
  const points: Vec3[] = [];
  for (const mesh of model.meshes) {
    const ranges = mesh.surfaces ?? [
      { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
    ];
    for (const range of ranges) {
      if (range.part !== part) continue;
      const end = range.firstIndex + range.indexCount;
      for (let i = range.firstIndex; i < end; i++) {
        const index = mesh.indices[i];
        if (index === undefined) throw new Error("Fixture range exceeds the index buffer");
        const vertex = 3 * index;
        const [x, y, z] = mesh.positions.subarray(vertex, vertex + 3);
        if (x === undefined || y === undefined || z === undefined)
          throw new Error("Fixture index exceeds the vertex buffer");
        points.push([x, y, z]);
      }
    }
  }
  return points;
}

function centroid(points: Vec3[]): Vec3 {
  return [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
    points.reduce((sum, point) => sum + point[2], 0) / points.length,
  ];
}

/** Independent X-only quaternion projection on actual emitted fixture vertices. */
function rotateHatch([x, y, z]: Vec3, pose: MechanismPose): Vec3 {
  const angle = 2 * Math.atan2(pose.rotation[0], pose.rotation[3]);
  const [dx, dy, dz] = pose.translation;
  return [
    x + dx,
    y * Math.cos(angle) - z * Math.sin(angle) + dy,
    y * Math.sin(angle) + z * Math.cos(angle) + dz,
  ];
}

for (const card of [tieFighterGallery, tieInterceptorGallery, tieBomberGallery]) {
  it(`${card.name} moves only the authored near hatch surfaces from a nonzero generation pose`, async () => {
    const input = { lod: "near", view: "hull", opening: 35, hatch: 0.98, hatchGrille: true };
    const initial = await card.build(input);
    const opened = await card.build({ ...input, opening: 110 });
    const manifest = controls(initial);
    const state = createMechanismState(manifest);
    expect(state.read(address, 0).current).toBe(35 / 110);
    for (const pose of state.poses(0)) {
      expect(pose.translation).toEqual([0, 0, 0]);
      expect(pose.rotation).toEqual([0, 0, 0, 1]);
    }
    state.setTarget(address, 1, 12);
    expect(state.read(address, 36).moving).toBe(true);
    expect(state.read(address, 150)).toEqual({ current: 1, target: 1, moving: false });
    const poses = state.poses(150);
    expect(new Set(poses.map((pose) => pose.part))).toEqual(
      new Set([
        "lid",
        "lid.seal",
        "lid.plate",
        "lid.latch",
        ...Array.from({ length: 5 }, (_, i) => `lid.vent${String(i)}`),
      ]),
    );
    for (const pose of poses) {
      const rest = geometry(initial, pose.part);
      const target = geometry(opened, pose.part);
      expect(rest.length).toBeGreaterThan(0);
      expect(rest.length).toBe(target.length);
      const got = centroid(rest.map((point) => rotateHatch(point, pose)));
      const want = centroid(target);
      for (const axis of [0, 1, 2] as const) expect(got[axis]).toBeCloseTo(want[axis], 4);
    }
    for (const stationary of ["pod", "throat", "hinge", "window"]) {
      const fixed = geometry(initial, stationary);
      expect(fixed.length).toBeGreaterThan(0);
      expect(fixed).toEqual(geometry(opened, stationary));
    }
  });

  it(`${card.name} advertises only actual surviving hatch owners in reduced detail`, async () => {
    for (const [lod, names] of [
      ["mid", ["lid", "lid.plate", "lid.seal", "lid.latch"]],
      ["far", ["lid"]],
    ] as const) {
      const model = await card.build({ lod, interior: false, hatchGrille: false, opening: 0 });
      const manifest = controls(model);
      const parts = manifest.controls.flatMap((entry) =>
        entry.outputs.map((output) => output.part),
      );
      expect(new Set(parts)).toEqual(new Set(names));
      expect(parts.every((part) => geometry(model, part).length > 0)).toBe(true);
    }
  });
}

it("mounts two real cockpit children with independent addresses and transformed pivots", async () => {
  const child = await buildTiePod(1, { opening: 17 });
  const [control] = controls(child).controls;
  if (!control) throw new Error("Missing standalone mount control");
  const occurrences = ["port", "starboard"].map((name, i) =>
    mountTieHatch(control, {
      path: [name],
      part: (part) => `${name}:${part}`,
      point: ([x, y, z]) => [14 * i + z, y, -x],
      direction: ([x, y, z]) => [z, y, -x],
    }),
  );
  const manifest = { schemaVersion: 1, controls: occurrences } as const;
  const owners = new Set(
    ["port", "starboard"].flatMap((name) =>
      control.outputs
        .filter(({ part }) => geometry(child, part).length > 0)
        .map(({ part }) => `${name}:${part}`),
    ),
  );
  validateMechanismManifest(manifest, owners);
  const state = createMechanismState(manifest);
  const a = { ...address, path: ["port"] };
  const b = { ...address, path: ["starboard"] };
  state.setTarget(a, 1, 2);
  expect(state.read(b, 100).current).toBe(17 / 110);
  expect(state.read(a, 100).current).toBe(1);
  const poses = new Map(state.poses(100).map((pose) => [pose.part, pose]));
  expect(poses.get("port:lid")?.rotation[2]).toBeGreaterThan(0);
  expect(poses.get("starboard:lid")?.rotation).toEqual([0, 0, 0, 1]);
});
