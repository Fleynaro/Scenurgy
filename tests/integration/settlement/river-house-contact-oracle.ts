import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeMesh } from "@babylonjs/core/Physics/v2/physicsShape";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { expect } from "vitest";
import { createUprightSweep } from "../../../apps/client/physics/capsule-sweep";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import type { SolidRayDomain } from "../../../apps/client/physics/physical-ray";

/** Crown and finished floor are in the same metre frame as emitted vertices. */
export interface DoorProbe {
  /** Surface frame of the actual road, floor and aperture. */ readonly frame: DurableId;
  /** House ID directly bound by the public command receipt. */ readonly owner: DurableId;
  /** World-space X of the west wall face, in metres. */ readonly westM: number;
  /** World-space Y of the finished floor, in metres. */ readonly floorM: number;
  /** World-space Z of the accepted route centre, in metres. */ readonly centreZM: number;
}
type MeshData = Pick<GeometryBatch, "positions" | "indices">;
type Axis = 0 | 1 | 2;

/** @param vertices - Current polygon cut from an indexed triangle.
 * @param axis - Normal of this axis-aligned clipping plane. @param at - Plane offset in metres.
 * @param lower - Keep the half-space above the plane when true, below otherwise.
 * @returns The closed intersection, retaining faces whose vertices all started outside the probe. */
function halfspace(vertices: readonly Vec3[], axis: Axis, at: number, lower: boolean): Vec3[] {
  const polygon: Vec3[] = [];
  let a = vertices.at(-1);
  if (!a) return polygon;
  const inside = (p: Vec3) => (lower ? p[axis] >= at : p[axis] <= at);
  for (const b of vertices) {
    if (inside(a) !== inside(b)) {
      const t = (at - a[axis]) / (b[axis] - a[axis]);
      polygon.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
    if (inside(b)) polygon.push(b);
    a = b;
  }
  return polygon;
}

/** @param mesh - Final indexed geometry or independent collision triangles, never cached bounds.
 * @param min - Closed lower XYZ corner in metres. @param max - Closed upper corner.
 * @returns How many individual triangles actually touch the box, even if only their interiors cut it.
 * This six-plane test does not invoke any building, placement, or port-validation code. */
export function touchedTriangles(mesh: MeshData, min: Vec3, max: Vec3): number {
  let count = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    let poly: Vec3[] = [];
    for (let j = i; j < i + 3; j++) {
      const k = mesh.indices[j];
      if (k === undefined) throw Error("Incomplete emitted triangle");
      const x = mesh.positions[3 * k],
        y = mesh.positions[3 * k + 1],
        z = mesh.positions[3 * k + 2];
      if (
        x === undefined ||
        y === undefined ||
        z === undefined ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(z)
      )
        throw Error("Invalid emitted float3");
      poly.push([x, y, z]);
    }
    for (const axis of [0, 1, 2] as const) {
      poly = halfspace(poly, axis, min[axis], true);
      poly = halfspace(poly, axis, max[axis], false);
    }
    if (poly.length) count++;
  }
  return count;
}

/** @param geometry - The exact visible OR collision mesh of a cold shell.
 * @param at - External west wall and floor datum of the granted placement. Verifies the whole 3D
 * clear prism, not point samples. Adjacent jambs and lintel must physically bound the measured 1.50
 * by 2.25 m opening; the absence of a wall altogether must not look like a successful aperture. */
export function checkIndexedDoor(geometry: MeshData, at: DoorProbe): void {
  const { westM: x, floorM: y, centreZM: z } = at;
  const hits = (lowY: number, highY: number, lowZ: number, highZ: number) =>
    touchedTriangles(geometry, [x - 0.25, y + lowY, z + lowZ], [x + 0.45, y + highY, z + highZ]);
  // One-millimetre interior margin excludes exact floor, jamb and lintel contact from obstruction.
  expect(hits(0.001, 2.249, -0.749, 0.749)).toBe(0);
  expect(hits(0.9, 1.0, -0.752, -0.751)).toBeGreaterThan(0);
  expect(hits(0.9, 1.0, 0.751, 0.752)).toBeGreaterThan(0);
  expect(hits(2.251, 2.252, -0.1, 0.1)).toBeGreaterThan(0);
}

/** @param collision - Unmodified independent collision triangles from the cold projection.
 * @param at - Actual road-to-house datum and bound house ID. Installs no hand-built proxy boxes.
 * A NullEngine stands in for graphics only: the sweep and ray query use the repository's pinned,
 * real Havok WASM. Body coverage and owner attribution are limited to this frozen test chamber;
 * passing the oracle does not make the live game scene ready for play. */
export async function checkNativeDoor(collision: MeshData, at: DoorProbe): Promise<void> {
  const binary = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const havok = await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  let shape: PhysicsShapeMesh | undefined,
    body: PhysicsBody | undefined,
    sweep: ReturnType<typeof createUprightSweep> | undefined;
  try {
    scene.useRightHandedSystem = true;
    expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, havok))).toBe(true);
    const mesh = new Mesh("cold-cottage-contact", scene);
    mesh.setVerticesData(VertexBuffer.PositionKind, collision.positions, false, 3);
    mesh.setIndices(collision.indices);
    // Coordinates already include the independently elected lot, in the same world frame as the
    // road. A translation applied a second time would miss both offset-control hits below.
    mesh.computeWorldMatrix(true);
    shape = new PhysicsShapeMesh(mesh, scene);
    body = new PhysicsBody(mesh, PhysicsMotionType.STATIC, false, scene);
    body.shape = shape;
    const stamp = { frame: at.frame, epoch: 1, tick: 1 };
    const { westM: x, floorM: y, centreZM: z } = at;
    const domain: SolidRayDomain = {
      ...stamp,
      covered: { min: [x - 3, y - 2, z - 3], max: [x + 3, y + 5, z + 3] },
      owners: new Map([[body, at.owner]]),
    };
    const ray = createSolidRayQuery(scene, () => domain, 6, 1e-5);
    sweep = createUprightSweep(scene, () => domain, {
      radius: 0.35,
      height: 1.8,
      maxDistance: 6,
      endpointError: 1e-5,
    });
    // The 10 mm sole clearance isolates obstruction from expected support contact; both approach
    // AND interior slab support are tested separately. The profile has 50 mm side clearance.
    const line = (offsetZ: number) => ({
      ...stamp,
      from: [x - 1, y + 0.91, z + offsetZ] as const,
      to: [x + 1, y + 0.91, z + offsetZ] as const,
    });
    expect(sweep.check(line(0))).toEqual({ kind: "Clear", stamp });
    for (const off of [-0.65, 0.65]) {
      expect(ray(line(off)).kind).toBe("Miss");
      expect(sweep.check(line(off))).toMatchObject({
        kind: "Blocked",
        initial: false,
        owner: at.owner,
      });
    }
    // Cast from *inside*, against the actual floor, without a terrain body that could mask an
    // omitted slab. Foot positions include each side of the walker inside the selected cottage.
    for (const off of [-0.34, 0, 0.34]) {
      const support = ray({
        ...stamp,
        from: [x + 0.8, y + 0.3, z + off],
        to: [x + 0.8, y - 0.3, z + off],
      });
      if (support.kind !== "Hit") throw Error("Cottage floor is missing from native collision");
      expect(support.owner).toBe(at.owner);
      expect(support.position[1]).toBeCloseTo(y, 4);
    }
  } finally {
    sweep?.dispose();
    body?.dispose();
    shape?.dispose();
    scene.dispose();
    engine.dispose();
  }
}
