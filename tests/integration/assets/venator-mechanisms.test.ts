import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import { buildVenatorInspection } from "@scenurgy/star-wars-pack/levels/venator/installation";
import { blocked } from "./triangle-contact-fixture";

// A material batch is not an animation domain. In particular a steel plate
// of the stationary guide can share a draw with both moving seals.
const moving = new Set(
  ["port", "starboard"].flatMap((side) => ["Leaf", "Roll", "Ribs"].map((name) => side + name)),
);
const address = { id: "mainHangarDoors" };
const ranges = (m: GalleryMesh) =>
  m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }];

/** Hash the assembled stationary triangles, not merely their draw names.
 * Include the indices and exact owner ranges of moving faces as well:
 * opening a fully closed preset must not require a new edge or end cap. */
function fingerprint(meshes: readonly GalleryMesh[]) {
  const hash = createHash("sha256");
  for (const m of meshes) {
    const labels = ranges(m);
    hash.update(JSON.stringify([m.material, labels])).update(m.indices);
    if (!labels.some((r) => moving.has(r.part))) {
      hash.update(m.positions);
      if (m.normals) hash.update(m.normals);
      continue;
    }
    for (const r of labels) {
      if (moving.has(r.part)) continue;
      for (let k = r.firstIndex; k < r.firstIndex + r.indexCount; k++) {
        const sub = Number(m.indices[k]) * 3;
        hash.update(m.positions.subarray(sub, sub + 3));
        if (m.normals) hash.update(m.normals.subarray(sub, sub + 3));
      }
    }
  }
  return hash.digest("hex");
}

/** Compare every posed corner, including compressed rib tips, to an
 * independent build at the target setting. The comparison build is only a
 * test oracle; the live reducer receives no model or builder and samples
 * from the immutable original. Return just the moving triangles for rays. */
function project(
  source: readonly GalleryMesh[],
  target: readonly GalleryMesh[],
  poses: readonly MechanismPose[],
) {
  const byOwner = new Map(poses.map((p) => [p.part, p]));
  expect(new Set(byOwner.keys())).toEqual(moving);
  const out: number[] = [];
  const seen = new Set<string>();
  let largest = 0;
  for (const [i, m] of source.entries()) {
    const other = target[i];
    if (!other) throw Error("Missing expected draw");
    for (const r of ranges(m)) {
      const p = byOwner.get(r.part);
      if (!p) continue;
      seen.add(r.part);
      // Mirror the Cartesian transform in the runtime API. The shutter
      // has no rotation or shear, even when the parent beam is stretched.
      expect(p.rotation).toEqual([0, 0, 0, 1]);
      if (p.linear) {
        expect(p.linear[0]).toBeGreaterThan(0);
        expect(p.linear).toEqual([p.linear[0], 0, 0, 0, 1, 0, 0, 0, 1]);
      }
      const k = p.linear?.[0] ?? 1;
      for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j++) {
        const offset = Number(m.indices[j]) * 3;
        for (let a = 0; a < 3; a++) {
          const pos =
            Number(m.positions[offset + a]) * (a === 0 ? k : 1) + Number(p.translation[a]);
          out.push(pos);
          largest = Math.max(largest, Math.abs(pos - Number(other.positions[offset + a])));
          // Each face is parallel or perpendicular to X. A normal stretched
          // by inverse transpose therefore normalizes to its original value.
          largest = Math.max(
            largest,
            Math.abs(Number(m.normals?.[offset + a]) - Number(other.normals?.[offset + a])),
          );
        }
      }
    }
  }
  expect(seen).toEqual(moving);
  // Opening at 100% starts from the shortest positive span; reconstructing
  // the closed stop magnifies its Float32 quantization by about 15 times.
  expect(largest).toBeLessThan(0.00007);
  return [{ positions: new Float32Array(out) }];
}

it.each([
  { lod: "near", length: 850, beam: 90, doorRibs: 6, includeInteriors: false, initial: 0 },
  { lod: "mid", length: 1137, beam: 104, doorRibs: 24, includeInteriors: true, initial: 72 },
  { lod: "far", length: 1450, beam: 110, doorRibs: 48, includeInteriors: true, initial: 100 },
])(
  "runs both main shutters without disturbing the installed hull at $lod",
  async ({ initial, ...params }) => {
    const build = (bayOpening: number) => buildVenatorInspection({ ...params, bayOpening });
    const base = await build(initial);
    const owners = new Set(base.meshes.flatMap((m) => ranges(m).map((r) => r.part)));
    validateMechanismManifest(base.mechanisms, owners);
    expect(base.mechanisms.controls.map((c) => c.id)).toEqual([
      "mainHangarDoors",
      "starboardHangarDoors",
      "portHangarDoors",
    ]);
    expect(base.mechanisms.controls[0]).toMatchObject({ ...address, initial: initial / 100 });
    const drive = createMechanismState(base.mechanisms);
    const before = fingerprint(base.meshes);
    const sc = params.length / 1000,
      width = (sc * params.beam) / 100;
    let tick = 0;
    for (const target of [100, 37, 0]) {
      drive.setTarget(address, target / 100, tick);
      tick += 240;
      expect(drive.read(address, tick)).toMatchObject({ current: target / 100, moving: false });
      for (const id of ["portHangarDoors", "starboardHangarDoors"])
        expect(drive.read({ id }, tick)).toMatchObject({ current: 1, moving: false });
      const reference = target === initial ? base : await build(target);
      expect(fingerprint(reference.meshes)).toEqual(before);
      const doors = project(
        base.meshes,
        reference.meshes,
        drive.poses(tick).filter((pose) => moving.has(pose.part)),
      );
      // Just either side of the moving stop at four distinct loft slopes,
      // plus a witness on each side of the rigid-to-rolling seam.
      for (const z of [19.3, 188.2, 305.8, 417.7])
        for (const s of [-1, 1]) {
          const cut = target * 0.2;
          const touches = (x: number) =>
            blocked(doors, [s * x * width, 32 * sc, z * sc], [0, 1, 0], 18 * sc);
          if (target) expect(touches(cut - 0.1)).toBe(false);
          for (const x of [cut + 0.1, cut + 2.39, cut + 2.41, 23.78]) expect(touches(x)).toBe(true);
        }
    }
    expect(fingerprint(base.meshes)).toEqual(before);
  },
  30000,
);
