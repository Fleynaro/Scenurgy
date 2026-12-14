import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Material } from "@babylonjs/core/Materials/material";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { DriveGround } from "./contact";
import type { DriveDamageHit } from "./physics-damage";
import type { Scraps } from "./damage-scuffs";

export interface Section {
  source: GalleryMesh;
  mesh: Mesh;
  firstIndex: number;
  indexCount: number;
  brittle: boolean;
  skirt?: boolean;
}

/** @param data - A sparse strip or assembly, never the entire car.
 * @param parent - Support node, including a moving closure.
 * @param finish - Non-emitting stock. @param name - Diagnostic label.
 * @param current - Reuse one draw as the remaining surface buckles.
 * @returns A retained close-up mesh; no per-frame skinning. */
export function drawScraps(
  data: Scraps,
  parent: TransformNode,
  finish: PBRMaterial,
  name: string,
  current?: Mesh,
) {
  const mesh = current ?? new Mesh(name, parent.getScene());
  mesh.parent = parent;
  mesh.renderingGroupId = 1;
  mesh.isPickable = false;
  mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
  mesh.material = finish;
  const v = new VertexData();
  v.positions = Float32Array.from(data.positions);
  v.normals = new Float32Array(v.positions.length);
  v.indices = Uint32Array.from(data.indices);
  VertexData.ComputeNormals(v.positions, v.indices, v.normals, { useRightHandedSystem: true });
  v.colors = Float32Array.from(data.colors);
  v.applyToMesh(mesh);
  return mesh;
}

/** @param sections - Published owner ranges, never guessed by mesh labels.
 * @param lamp - Replace broken lenses with an unlit bed of inset facets;
 * retain gasket and mount. Bumper trim, by contrast, leaves with the valance.
 * @param liner - Expose the solid, darker backing on the shell cut.
 * @returns A single draw for a release or broken cluster, using the indexed
 * surface *after* crumpling. The original packed draw remains immutable. */
export function extract(sections: readonly Section[], lamp: boolean, liner = false) {
  const data: Scraps = { positions: [], indices: [], colors: [] };
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    centre = new Vector3();
  for (const { source, mesh, firstIndex, indexCount, brittle, skirt } of sections) {
    if (liner && !skirt) continue;
    const p = mesh.getVerticesData("position") ?? source.positions;
    const color = Color3.FromArray(source.color).toLinearSpace();
    for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
      const start = data.positions.length / 3;
      Vector3.FromArrayToRef(p, Number(source.indices[i]) * 3, a);
      Vector3.FromArrayToRef(p, Number(source.indices[i + 1]) * 3, b);
      Vector3.FromArrayToRef(p, Number(source.indices[i + 2]) * 3, c);
      // The housing never inherits the old emissive material. Leave
      // dark fracture seams and alternating slivers inside the broken optic.
      const fracture = lamp && brittle;
      const chip = ((Math.imul(i + 1, 2654435761) >>> 16) % 101) / 100;
      if (fracture)
        centre
          .copyFrom(a)
          .addInPlace(b)
          .addInPlace(c)
          .scaleInPlace(1 / 3);
      const inset = fracture ? 0.045 + 0.19 * chip : 0;
      const tint = 0.018 + 0.075 * chip;
      for (const v of [a, b, c]) {
        if (fracture) Vector3.LerpToRef(v, centre, inset, v);
        if (mesh.rotationQuaternion) v.rotateByQuaternionToRef(mesh.rotationQuaternion, v);
        v.addInPlace(mesh.position);
        data.positions.push(v.x, v.y, v.z);
        if (liner) data.colors.push(0.046, 0.051, 0.059, 1);
        else if (fracture) data.colors.push(0.78 * tint, 0.93 * tint, tint, 1);
        else data.colors.push(color.r, color.g, color.b, 1);
      }
      if (fracture && chip > 0.28) {
        // One narrow freshly broken edge, tessellated with the original
        // face. This is grey scattering stock, not a lit bulb or a halo.
        const u = chip > 0.78 ? 0.32 : 0.15;
        const j = data.positions.length / 3;
        for (const v of [a, b, Vector3.Lerp(b, c, 0.045), Vector3.Lerp(a, c, 0.047)]) {
          data.positions.push(v.x, v.y, v.z);
          data.colors.push(0.79 * u, 0.95 * u, u, 1);
        }
        // Split the original triangle instead of drawing overlapping
        // coplanar glass shards. No z-fighting when the camera moves.
        data.positions.copyWithin(3 * start, -3);
        data.positions.copyWithin(3 * (start + 1), -6, -3);
        data.indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
      }
      data.indices.push(start, start + 1, start + 2);
    }
  }
  return data;
}

/** @param data - Final bent geometry, still in chassis-local metres.
 * @param parent - Vehicle. @param finish - Non-emitting stock.
 * @param outward - Authored outward mount normal. @param hit - Trigger.
 * @returns One bounded visual rigid body. No new Havok actor or collider;
 * the first presented pose is latched after the session rebases the body. */
export function drop(
  data: Scraps,
  parent: TransformNode,
  finish: PBRMaterial,
  outward: Vector3,
  hit: DriveDamageHit,
) {
  const pivot = new Vector3();
  for (let i = 0; i < data.positions.length; i += 3)
    pivot.addInPlaceFromFloats(
      Number(data.positions[i]),
      Number(data.positions[i + 1]),
      Number(data.positions[i + 2]),
    );
  pivot.scaleInPlace(3 / data.positions.length);
  for (let i = 0; i < data.positions.length; i += 3) {
    data.positions[i] = Number(data.positions[i]) - pivot.x;
    data.positions[i + 1] = Number(data.positions[i + 1]) - pivot.y;
    data.positions[i + 2] = Number(data.positions[i + 2]) - pivot.z;
  }
  const mesh = drawScraps(data, parent, finish, "drive.detached-bumper");
  mesh.position.copyFrom(pivot);
  const spin = (mesh.rotationQuaternion = Quaternion.Identity());
  const world = new Vector3(),
    velocity = new Vector3(),
    tmp = new Vector3(),
    axis = new Vector3();
  const rotation = Quaternion.Identity();
  const side = Vector3.Cross(Vector3.Up(), outward).normalize();
  const lateral = Vector3.Dot(side, new Vector3(hit.x, hit.y, hit.z).subtract(pivot));
  const twist = Math.max(-1, Math.min(1, lateral));
  let elapsed = 0,
    start = 0,
    floor = 0,
    finished = false;
  let lastX = NaN,
    lastZ = NaN;
  const points = mesh.getVerticesData("position") ?? data.positions;
  return {
    mesh,
    frame(ox: number, oz: number, dt: number, ground?: Pick<DriveGround, "sample">) {
      if (finished && ox === lastX && oz === lastZ) return;
      lastX = ox;
      lastZ = oz;
      if (mesh.parent) {
        const matrix = parent.computeWorldMatrix(true);
        Vector3.TransformCoordinatesToRef(pivot, matrix, world);
        world.addInPlaceFromFloats(ox, 0, oz);
        start = world.y;
        floor = parent.position.y;
        matrix.decompose(undefined, rotation);
        outward.scaleToRef(0.82 + hit.severity * 1.25, velocity);
        side.scaleAndAddToRef(-twist * 1.6, velocity);
        velocity.rotateByQuaternionToRef(rotation, velocity);
        side.scaleToRef(-1, axis);
        axis.y = 0.42 * twist;
        axis.normalize();
        mesh.parent = null;
      }
      if (!finished) {
        elapsed += Math.max(0, dt);
        // Exponential drag keeps the loose piece close to the release.
        const previous = Math.max(0, elapsed - dt);
        const slide = (Math.exp(-2.6 * previous) - Math.exp(-2.6 * elapsed)) / 2.6;
        world.x += velocity.x * slide;
        world.z += velocity.z * slide;
        world.y = start + 0.48 * elapsed - 4.905 * elapsed * elapsed;
        Quaternion.RotationAxisToRef(axis, 1.34 * Math.min(1, elapsed / 0.39), spin);
        rotation.multiplyToRef(spin, spin);
        const support = ground?.sample(world.x, world.z, floor);
        if (support) floor = support.y;
        const nx = support ? support.nx / Math.max(0.2, support.ny) : 0;
        const nz = support ? support.nz / Math.max(0.2, support.ny) : 0;
        // Settle the lowest *rotated* point on the local support plane.
        // A pivot-height clamp would bury one side of a bent valance.
        let min = Infinity;
        for (let i = 0; i < points.length; i += 3) {
          Vector3.FromArrayToRef(points, i, tmp);
          tmp.rotateByQuaternionToRef(spin, tmp);
          min = Math.min(min, tmp.y + tmp.x * nx + tmp.z * nz);
        }
        const rest = floor - min + 0.003;
        if (world.y <= rest || elapsed >= 1.2) {
          world.y = rest;
          finished = elapsed >= 0.42;
        }
      }
      mesh.position.set(world.x - ox, world.y, world.z - oz);
    },
  };
}
