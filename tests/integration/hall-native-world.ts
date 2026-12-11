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
import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { createUprightSweep } from "../../apps/client/capsule-sweep";
import type { CapsuleSweepResult } from "../../apps/client/capsule-sweep";
import { createSolidRayQuery } from "../../apps/client/physical-ray";
import type { SolidRayDomain, SolidRayResult } from "../../apps/client/physical-ray";

/** Only indexed, consumed contact geometry is admissible; a bounds or semantic route is not contact. */
type IndexedContact = Pick<GeometryBatch, "positions" | "indices">;
export interface NativeHallScene {
  /** Origin of the west door's finished threshold in its measured frame, millimetres. */
  readonly anchor: {
    readonly frame: DurableId;
    readonly westMm: number;
    readonly floorMm: number;
    readonly centerZmm: number;
  };
  /** Independently bound body owners, taken from the committed generation receipt. */
  readonly ids: { readonly hall: DurableId; readonly stair: DurableId; readonly apron: DurableId };
  /** The three actual independently rebuilt contact layers from the cold journal. */
  readonly shell: IndexedContact;
  readonly stair: IndexedContact;
  readonly apron: IndexedContact;
}

/** Query coordinates are in metres relative to the hall anchor, but calls measure in actual world space. */
export interface HallQueries {
  readonly sweep: (from: Vec3, to: Vec3) => CapsuleSweepResult;
  readonly ray: (from: Vec3, to: Vec3) => SolidRayResult;
  /** Inverse of the fixture placement for comparing the reported world-space support. */
  readonly floorM: number;
}

/** Actor collision envelope including clearance margin; never imported from the production route
 * solver. A separate regression can now change an allowed step without resizing the body shape. */
export const nativeHallWalker = { radiusM: 0.35, heightM: 1.8, maxStepM: 0.2 } as const;

export const capOwner = parseDurableId("review:injected-stairwell-cap", "");

/** Construct an intentionally illegal thin solid that seals the entire stairwell at the upper slab.
 * @param anchor - Actual cold placement. No angle, centreline or ramp from the route verifier is used.
 * @returns Closed indexed box in frame metres. This mesh is used ONLY by the negative control;
 * the positive oracle never substitutes hand-authored boxes for production contact. */
function obstructedOpening(anchor: NativeHallScene["anchor"]): IndexedContact {
  const x = anchor.westMm / 1000,
    y = anchor.floorMm / 1000,
    z = anchor.centerZmm / 1000;
  const vertices = [
    [2.5, 2.875, -4.375],
    [9.125, 2.875, -4.375],
    [9.125, 2.875, -2.625],
    [2.5, 2.875, -2.625],
    [2.5, 3, -4.375],
    [9.125, 3, -4.375],
    [9.125, 3, -2.625],
    [2.5, 3, -2.625],
  ] as const;
  return {
    positions: Float32Array.from(vertices.flatMap(([dx, dy, dz]) => [x + dx, y + dy, z + dz])),
    indices: Uint16Array.from([
      0, 1, 2, 0, 2, 3, 4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3,
      7, 4, 3, 4, 0,
    ]),
  };
}

/** Exercise the repository's pinned Havok WASM as a separate oracle. NullEngine removes only the
 * graphics dependency. PhysicsShapeMesh is essential here: using a convex hull across the shell
 * or a sloped proxy for the steps would answer a different question.
 * @param input - Accepted and restored indexed meshes, pose and receipt owners.
 * @param capped - Add the known independent obstruction only for a deliberate negative control.
 * @param check - Synchronous visitor while the native world and all its bodies remain alive.
 * @returns The visitor's result; native bodies/shapes and scene are always released after it. */
export async function inNativeHall<T>(
  input: NativeHallScene,
  capped: boolean,
  check: (q: HallQueries) => T,
): Promise<T> {
  const wasm = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const native = await HavokPhysics({ wasmBinary: new Uint8Array(wasm).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  const bodies: PhysicsBody[] = [],
    shapes: PhysicsShapeMesh[] = [];
  let profile: ReturnType<typeof createUprightSweep> | undefined;
  try {
    scene.useRightHandedSystem = true;
    if (!scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native)))
      throw Error("Havok failed to initialize");
    const owners = new Map<PhysicsBody, DurableId>();
    const install = (owner: DurableId, geometry: IndexedContact) => {
      const mesh = new Mesh(owner, scene);
      mesh.setVerticesData(VertexBuffer.PositionKind, geometry.positions, false, 3);
      mesh.setIndices(geometry.indices);
      mesh.computeWorldMatrix(true);
      const shape = new PhysicsShapeMesh(mesh, scene);
      shapes.push(shape);
      const body = new PhysicsBody(mesh, PhysicsMotionType.STATIC, false, scene);
      bodies.push(body);
      body.shape = shape;
      owners.set(body, owner);
    };
    install(input.ids.apron, input.apron);
    install(input.ids.hall, input.shell);
    install(input.ids.stair, input.stair);
    if (capped) install(capOwner, obstructedOpening(input.anchor));
    const { westMm, floorMm, centerZmm, frame } = input.anchor;
    const place = ([x, y, z]: Vec3): Vec3 => [
      westMm / 1000 + x,
      floorMm / 1000 + y,
      centerZmm / 1000 + z,
    ];
    const stamp = { epoch: 1, tick: 1, frame };
    const domain: SolidRayDomain = {
      ...stamp,
      covered: { min: place([-4, -2, -9]), max: place([18, 12, 9]) },
      owners,
    };
    const ray = createSolidRayQuery(scene, () => domain, 9, 1e-5);
    const sweep = createUprightSweep(scene, () => domain, {
      radius: nativeHallWalker.radiusM,
      height: nativeHallWalker.heightM,
      maxDistance: 9,
      endpointError: 1e-5,
    });
    profile = sweep;
    return check({
      floorM: floorMm / 1000,
      ray: (a, b) => ray({ ...stamp, from: place(a), to: place(b) }),
      sweep: (a, b) => sweep.check({ ...stamp, from: place(a), to: place(b) }),
    });
  } finally {
    profile?.dispose();
    for (const body of bodies) body.dispose();
    for (const shape of shapes) shape.dispose();
    scene.dispose();
    engine.dispose();
  }
}
