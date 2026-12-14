import { readFile } from "node:fs/promises";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeBox } from "@babylonjs/core/Physics/v2/physicsShape";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import type { LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { expect, it } from "vitest";
import { activateMechanismContacts } from "../../../apps/client/physics/mechanism-contacts";
import type { MechanismContactSource } from "../../../apps/client/physics/mechanism-contacts";

const id = (name: string) => parseLocalId(name, "");
const type = parseSymbol("fixture:DoorLeaf", "");
const position = (x = 0, y = 0, z = 0): LocalPose => ({
  position: [x, y, z],
  rotation: [0, 0, 0, 1],
});
const west = { id: "open", path: ["west"] } as const;
const east = { id: "open", path: ["east"] } as const;

function fixture(first: MechanismOutput = { kind: "translate", part: "left", delta: [2, 0, 0] }) {
  const mechanisms = {
    schemaVersion: 1,
    controls: [
      { ...west, label: "West", initial: 0, durationTicks: 60, outputs: [first] },
      {
        ...east,
        label: "East",
        initial: 0,
        durationTicks: 60,
        outputs: [
          {
            kind: "hinge",
            part: "right",
            pivot: [4.5, 1, 0],
            axis: [0, 1, 0],
            radians: Math.PI / 2,
          },
        ],
      },
    ],
  } as const;
  const state = createMechanismState(mechanisms);
  const source: MechanismContactSource = {
    construction: {
      parts: [
        { id: id("left"), type, pose: position(0, 1) },
        // Collider is deliberately on a child; swinging must include the child's rest transform.
        { id: id("right"), type, pose: position(4.5, 1) },
        { id: id("right.leaf"), type, parent: id("right"), pose: position(0.5) },
      ],
      colliders: [
        {
          id: id("left.box"),
          response: "solid",
          part: id("left"),
          pose: position(),
          shape: { kind: "box", size: [1, 1.8, 0.18] },
        },
        {
          id: id("right.box"),
          response: "solid",
          part: id("right.leaf"),
          pose: position(),
          shape: { kind: "box", size: [1, 1.8, 0.18] },
        },
      ],
    },
    mechanisms,
    initialPoses: state.poses(0),
    placement: position(),
    bounds: { min: [-3, -3, -4], max: [12, 5, 4] },
  };
  return { source, state };
}

async function chamber(run: (scene: Scene, physics: HavokPlugin, foreign: PhysicsBody) => void) {
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const physics = new HavokPlugin(
    false,
    await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer }),
  );
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    if (!scene.enablePhysics(Vector3.Zero(), physics)) throw Error("Native physics unavailable");
    const node = new TransformNode("foreign.static", scene);
    node.position.set(9, 1, 0);
    const shape = new PhysicsShapeBox(
      Vector3.Zero(),
      Quaternion.Identity(),
      new Vector3(1, 2, 0.2),
      scene,
    );
    const foreign = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
    foreign.shape = shape;
    try {
      run(scene, physics, foreign);
    } finally {
      foreign.dispose();
      shape.dispose();
      node.dispose();
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
}

it("moves separate sliding and hinged door contacts natively, releases only owned bodies", async () => {
  await chamber((scene, havok, foreign) => {
    const { source, state } = fixture();
    const scenePhysics = scene.getPhysicsEngine();
    if (!(scenePhysics instanceof PhysicsEngine)) throw Error("Expected V2 physics");
    const step = () => {
      havok.executeStep(1 / 60, scenePhysics.getBodies());
    };
    const ray = (x: number) => scenePhysics.raycast(new Vector3(x, 1, -2), new Vector3(x, 1, 2));
    const lease = activateMechanismContacts(scene, source);
    try {
      const owner = (x: number) => {
        const hit = ray(x);
        return hit.hasHit && hit.body ? lease.colliderOf(hit.body) : undefined;
      };
      step();
      expect(lease.colliderIds).toEqual(["left.box", "right.box"]);
      const actor = [0.35, 0.9, 0.35] as const;
      // The open plate path (not merely its current pose) occupies x=1.
      expect(lease.clearForActor(["left"], [1, 1, 0], actor)).toBe(false);
      expect(lease.clearForActor(["right"], [1, 1, 0], actor)).toBe(true);
      const incomplete = new Array<number>(3) as unknown as typeof actor;
      expect(lease.clearForActor(["right"], incomplete, actor)).toBe(false);
      expect(lease.clearForActor(["right"], [1, 1, 0], incomplete)).toBe(false);
      // Swept hinge reaches past endpoint rectangles and is conservative.
      expect(lease.clearForActor(["right"], [4.9, 1, -0.4], actor)).toBe(false);
      expect(lease.clearForActor(["unknown"], [10, 1, 0], actor)).toBe(false);
      expect(owner(0)).toBe("left.box");
      expect(owner(5)).toBe("right.box");
      expect(ray(9).body).toBe(foreign);
      expect(lease.colliderOf(foreign)).toBeUndefined();

      state.setTarget(west, 1, 0);
      for (let tick = 1; tick <= 60; tick++) {
        expect(lease.update(state.poses(tick))).toBe(1);
        step();
        lease.finishStep();
      }
      expect(ray(0).hasHit).toBe(false);
      expect(owner(2)).toBe("left.box");
      expect(owner(5)).toBe("right.box");
      expect(lease.update(state.poses(60))).toBe(0);

      state.setTarget(east, 1, 60);
      for (let tick = 61; tick <= 120; tick++) {
        expect(lease.update(state.poses(tick))).toBe(1);
        step();
        lease.finishStep();
      }
      expect(ray(5).hasHit).toBe(false);
      expect(owner(4.5)).toBe("right.box");
      expect(owner(2)).toBe("left.box");
      for (let i = 0; i < 10; i++) step();
      expect(owner(4.5)).toBe("right.box");
      expect(owner(2)).toBe("left.box");
    } finally {
      lease.dispose();
    }
    lease.dispose();
    step();
    expect(ray(4.5).hasHit).toBe(false);
    expect(ray(2).hasHit).toBe(false);
    expect(ray(9).body).toBe(foreign);
    expect(scenePhysics.getBodies()).toEqual([foreign]);
  });
});

it("starts at the exact cold-sampled pose and rejects a mixed invalid batch before any native changes", async () => {
  await chamber((scene, havok) => {
    const { source, state } = fixture();
    const scenePhysics = scene.getPhysicsEngine();
    if (!(scenePhysics instanceof PhysicsEngine)) throw Error("Expected V2 physics");
    const step = () => {
      havok.executeStep(1 / 60, scenePhysics.getBodies());
    };
    const hit = (x: number) =>
      scenePhysics.raycast(new Vector3(x, 1, -2), new Vector3(x, 1, 2)).hasHit;
    state.setTarget(west, 1, 0);
    const lease = activateMechanismContacts(scene, { ...source, initialPoses: state.poses(30) });
    try {
      step();
      expect(hit(1)).toBe(true);
      expect(hit(0)).toBe(false);
      expect(hit(5)).toBe(true);
      state.setTarget(east, 1, 30);
      const right = state.poses(90).find((pose) => pose.part === "right");
      if (!right) throw Error("Expected right gate pose");
      expect(() =>
        lease.update([right, { part: "left", translation: [500, 0, 0], rotation: [0, 0, 0, 1] }]),
      ).toThrow("exceeds the local lease bounds");
      step();
      expect(hit(1)).toBe(true);
      expect(hit(5)).toBe(true);
    } finally {
      lease.dispose();
    }
  });
});

it("refuses unsupported axial scaling and non-box moving solids without acquiring any extra bodies", async () => {
  await chamber((scene, _, foreign) => {
    const scaled = fixture({
      kind: "axialScale",
      part: "left",
      axis: [0, 1, 0],
      anchor: [0, 0, 0],
      initialScale: 1,
      finalScale: 2,
    });
    expect(() => activateMechanismContacts(scene, scaled.source)).toThrow("Axial scale");
    const { source } = fixture();
    const sphere: MechanismContactSource = {
      ...source,
      construction: {
        parts: source.construction.parts,
        colliders: [
          {
            id: id("sphere"),
            part: id("left"),
            response: "solid",
            pose: position(),
            shape: { kind: "sphere", radius: 1 },
          },
        ],
      },
    };
    expect(() => activateMechanismContacts(scene, sphere)).toThrow("authored solid boxes");
    const physics = scene.getPhysicsEngine();
    expect(physics instanceof PhysicsEngine ? physics.getBodies() : []).toEqual([foreign]);
  });
});

it("retires an unconfirmed native target without removing foreign static inventory", async () => {
  await chamber((scene, _, foreign) => {
    const { source, state } = fixture();
    const lease = activateMechanismContacts(scene, source);
    try {
      state.setTarget(west, 1, 0);
      expect(lease.update(state.poses(30))).toBe(1);
      // A caller that omitted the native step cannot announce the planned pose as contact.
      expect(() => {
        lease.finishStep();
      }).toThrow("Native contact did not reach");
      expect(() => lease.update([])).toThrow("lease retired");
      const physics = scene.getPhysicsEngine();
      expect(physics instanceof PhysicsEngine ? physics.getBodies() : []).toEqual([foreign]);
    } finally {
      lease.dispose();
    }
  });
});

it("uses each slide's phased rest pose when guarding the full swept volume", async () => {
  await chamber((scene) => {
    const actor = [0.35, 0.9, 0.35] as const;
    // At a half-open control the late leaf has not begun; the early one
    // has finished. Both authored boxes start at x=0, not at mid-travel.
    for (const [phase, occupiedX] of [
      [[0.5, 1], 2],
      [[0, 0.5], -2],
    ] as const) {
      const { source } = fixture({ kind: "translate", part: "left", delta: [2, 0, 0], phase });
      const mechanisms = {
        ...source.mechanisms,
        controls: source.mechanisms.controls.map((c) => ({ ...c, initial: 0.5 })),
      };
      const state = createMechanismState(mechanisms);
      const lease = activateMechanismContacts(scene, {
        ...source,
        mechanisms,
        initialPoses: state.poses(0),
      });
      try {
        expect(lease.clearForActor(["left"], [occupiedX, 1, 0], actor)).toBe(false);
        expect(lease.clearForActor(["left"], [-occupiedX, 1, 0], actor)).toBe(true);
      } finally {
        lease.dispose();
      }
    }
  });
});
