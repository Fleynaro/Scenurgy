import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { expect, it } from "vitest";
import { activateSolidBody } from "../../../apps/client/physics/primitive-physics";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import type { SolidRayDomain } from "../../../apps/client/physics/physical-ray";
import { parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { LocalPose } from "@scenurgy/asset-sdk";
import type {
  PhysicalConstruction,
  SolidBodyLease,
} from "../../../apps/client/physics/primitive-physics";
import { furnitureFixture } from "../assets/furniture-fixture";

/**
 * Babylon uses a headless renderer here, but the shape creation, compound indexing,
 * raycasts, native contact structures and disposal use the actual pinned Havok WASM.
 * No render triangles or Babylon picking calls can make a failed ray test pass.
 */
it("activates the authentic chair as one translated compound, preserves knee clearance and retires it", async () => {
  const { input, prepare } = await furnitureFixture();
  const { construction } = await prepare({
    ...input,
    params: { height: 1, seat: 0.48, thickness: 0.04 },
  });
  const bytes = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const havok = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  let lease: SolidBodyLease | undefined;
  try {
    scene.useRightHandedSystem = true;
    expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, havok))).toBe(true);
    const physics = scene.getPhysicsEngine();
    if (!physics) throw Error("Expected real Physics V2 engine");
    const node = new TransformNode("physical-chair", scene);
    node.position.set(3, 1, 2);
    const down = () => physics.raycast(new Vector3(3, 3, 2), new Vector3(3, 0, 2));
    // The limit is checked prior to any allocation. A blocked activation must
    // not leave a ghost body, even if an early component would have fit.
    expect(() => activateSolidBody(node, construction, 1)).toThrow(/limit/);
    expect(node.physicsBody).toBeFalsy();
    expect(down().hasHit).toBe(false);
    lease = activateSolidBody(node, construction, 128);
    expect(lease.primitives).toBe(
      construction.colliders.filter((c) => c.response === "solid").length,
    );
    // The assigned 0.5 m seat height and the +1 m instance translation, not
    // the collider descriptors themselves, define the oracle in world metres.
    const seat = down();
    expect(seat.hasHit).toBe(true);
    expect(seat.hitPointWorld.y).toBeCloseTo(1.5, 3);
    expect(seat.hitNormalWorld.y).toBeCloseTo(1, 3);
    const physicalBody = node.physicsBody;
    if (!physicalBody) throw Error("Expected installed chair");
    const frame = parseDurableId("fixture:room", ""),
      owner = parseDurableId("fixture:chair", "");
    const stamp = { frame, epoch: 2, tick: 4 };
    const bounds = { min: [2, 0, 1], max: [4, 3, 3] } as const;
    const owners = new Map([[physicalBody, owner]]);
    let domain: SolidRayDomain = { ...stamp, covered: bounds, owners };
    const ray = createSolidRayQuery(scene, () => domain, 4, 1e-5);
    const towardSeat = { ...stamp, from: [3, 3, 2], to: [3, 0, 2] } as const;
    const contact = ray(towardSeat);
    expect(contact).toMatchObject({ kind: "Hit", granularity: "body", owner, stamp });
    if (contact.kind !== "Hit") throw Error("Expected physical seat");
    expect(contact.distance).toBeCloseTo(1.5, 3);
    expect(contact.position[1]).toBeCloseTo(1.5, 3);
    expect(contact.normal[1]).toBeCloseTo(1, 3);
    // The identical empty ray only establishes a miss in a completely covered
    // segment. The caller may NOT reinterpret a stale or stripped result as empty.
    const empty = { ...stamp, from: [2, 2, 1], to: [2, 0, 1] } as const;
    expect(ray(empty)).toEqual({ kind: "Miss", stamp });
    expect(ray({ ...empty, to: [2, -0.1, 1] })).toEqual({ kind: "Incomplete", reason: "coverage" });
    domain = { ...domain, epoch: 3 };
    expect(ray(empty)).toEqual({ kind: "Incomplete", reason: "stale" });
    domain = { ...domain, ...stamp, covered: undefined };
    expect(ray(empty)).toEqual({ kind: "Incomplete", reason: "coverage" });
    domain = { ...domain, covered: bounds, owners: new Map() };
    expect(ray(towardSeat)).toEqual({ kind: "Incomplete", reason: "attribution" });
    expect(() => ray({ ...empty, to: [2, -4, 1] })).toThrow(/limit/);
    expect(() => ray({ ...empty, to: empty.from })).toThrow(/Empty/);
    // Around 2 metres, two distinct decimal endpoints can collapse onto the
    // same binary32 number. A degenerate backend call would be a false miss.
    expect(ray({ ...empty, to: [2 + 1e-12, 2, 1] })).toEqual({
      kind: "Incomplete",
      reason: "precision",
    });
    const throughKnees = physics.raycast(new Vector3(3, 1.15, 1), new Vector3(3, 1.15, 3));
    expect(throughKnees.hasHit).toBe(false);
    // A short nonzero ray at a large origin may shift sideways by a metre
    // when converted to native floats. Do not claim an exact hit or miss.
    domain = { ...domain, covered: { min: [0, 0, 0], max: [1e9, 4, 4] } };
    expect(ray({ ...empty, from: [1e8 + 1, 2, 1], to: [1e8 + 1, 1, 1] })).toEqual({
      kind: "Incomplete",
      reason: "precision",
    });
    // A second lease may not displace the first owner's native shape. After
    // release, the same ray sees empty space and an install may be retried.
    expect(() => activateSolidBody(node, construction, 128)).toThrow(/unowned/);
    lease.dispose();
    lease.dispose();
    expect(down().hasHit).toBe(false);
    expect(node.physicsBody).toBeFalsy();
    const solid = construction.colliders.find((c) => c.response === "solid");
    if (!solid || solid.response !== "solid") throw Error("Expected chair solid");
    expect(() =>
      activateSolidBody(
        node,
        { ...construction, colliders: [solid, { ...solid, response: "trigger" }] },
        128,
      ),
    ).toThrow(/solid primitives/);
    expect(down().hasHit).toBe(false);
    lease = activateSolidBody(node, construction, 128);
    expect(down().hasHit).toBe(true);
  } finally {
    lease?.dispose();
    scene.dispose();
    engine.dispose();
  }
});

it("composes a capsule's parent and instance poses without using render geometry", async () => {
  const bytes = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const havok = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  let lease: SolidBodyLease | undefined;
  try {
    scene.useRightHandedSystem = true;
    scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, havok));
    const physics = scene.getPhysicsEngine();
    if (!physics) throw Error("Expected active Havok");
    const node = new TransformNode("empty-root", scene);
    node.position.x = 5;
    // Yaw rotates asset +X to world -Z. The part's own quarter turn
    // around Z puts its capsule along the asset X axis, not world Y.
    node.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), Math.PI / 2);
    const root = parseLocalId("root", ""),
      slot = parseLocalId("slot", "");
    const type = parseSymbol("fixture:stock", "");
    const centre: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
    const projection: PhysicalConstruction = {
      parts: [
        {
          id: slot,
          type,
          parent: root,
          pose: { position: [1, 0, 0], rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2] },
        },
        { id: root, type, pose: { ...centre, position: [2, 0, 0] } },
      ],
      body: { kind: "static" },
      colliders: [
        {
          id: slot,
          part: slot,
          response: "solid",
          pose: centre,
          shape: { kind: "capsule", radius: 0.25, segmentLength: 2 },
        },
      ],
    };
    lease = activateSolidBody(node, projection, 3);
    // The capsule runs from z=-4 to z=-2 between hemisphere centres.
    // Its rounded positive tip lies 1.75 m along a ray starting at z=0.
    const alongAxis = physics.raycast(new Vector3(5, 0, 0), new Vector3(5, 0, -6));
    expect(alongAxis.hasHit).toBe(true);
    expect(alongAxis.hitPointWorld.z).toBeCloseTo(-1.75, 3);
    // Shifting the same ray by 26 cm, just outside the 25 cm radius,
    // must miss. This catches accidental diameter/radius conversions.
    expect(physics.raycast(new Vector3(5, 0.26, 0), new Vector3(5, 0.26, -6)).hasHit).toBe(false);
  } finally {
    lease?.dispose();
    scene.dispose();
    engine.dispose();
  }
});
