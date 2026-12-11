import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { LocalPose } from "@scenurgy/asset-sdk";
import { expect, it } from "vitest";
import { createUprightSweep } from "../../../apps/client/physics/capsule-sweep";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import type { SolidRayDomain } from "../../../apps/client/physics/physical-ray";
import { activateSolidBody } from "../../../apps/client/physics/primitive-physics";
import type { SolidBodyLease } from "../../../apps/client/physics/primitive-physics";

it("distinguishes a clear doorway, an offset shoulder and an initially occupied closed panel", async () => {
  // A headless renderer is sufficient: every query and every body lives in the actual WASM world.
  const wasm = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const module = await HavokPhysics({ wasmBinary: new Uint8Array(wasm).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  const leases: SolidBodyLease[] = [];
  let sweep: ReturnType<typeof createUprightSweep> | undefined;
  try {
    scene.useRightHandedSystem = true;
    expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, module))).toBe(true);
    const stamp = { frame: parseDurableId("fixture:doorway", ""), epoch: 1, tick: 5 };
    const owners = new Map<PhysicsBody, DurableId>();
    const bounds = { min: [-5, -1, -5], max: [5, 4, 5] } as const;
    let domain: SolidRayDomain = { ...stamp, covered: bounds, owners };
    // The independently specified metre fixture leaves exactly one metre of clear width.
    const addBox = (name: string, centre: Vec3, size: Vec3): void => {
      const root = new TransformNode(name, scene);
      root.position.set(...centre);
      const id = parseLocalId("part", ""),
        type = parseSymbol("fixture:panel", "");
      const pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
      leases.push(
        activateSolidBody(
          root,
          {
            parts: [{ id, type, pose }],
            body: { kind: "static" },
            colliders: [
              {
                id: parseLocalId("volume", ""),
                part: id,
                response: "solid",
                pose,
                shape: { kind: "box", size },
              },
            ],
          },
          2,
        ),
      );
      if (!root.physicsBody) throw Error("Expected installed static solid");
      owners.set(root.physicsBody, parseDurableId(name, ""));
    };
    addBox("fixture:left", [-1, 1.2, 0], [1, 2.4, 0.2]);
    addBox("fixture:right", [1, 1.2, 0], [1, 2.4, 0.2]);
    const line = { ...stamp, from: [0, 1, -2], to: [0, 1, 2] } as const;
    sweep = createUprightSweep(scene, () => domain, {
      radius: 0.3,
      height: 1.8,
      maxDistance: 6,
      endpointError: 1e-5,
    });
    const outcomes: string[] = [];
    expect(
      sweep.check(line, {
        finish: (outcome, reason) => {
          outcomes.push(outcome + ":" + (reason ?? "unspecified"));
        },
      }),
    ).toEqual({ kind: "Clear", stamp });
    expect(outcomes).toEqual(["ok:Clear"]);
    // The exporter is not a trusted participant in deciding whether a passage is clear.
    expect(
      sweep.check(line, {
        finish: () => {
          throw Error("export unavailable");
        },
      }),
    ).toEqual({ kind: "Clear", stamp });
    const offset = { ...line, from: [0.28, 1, -2], to: [0.28, 1, 2] } as const;
    // A ray fits through the same gap. The capsule's right flank does not.
    expect(createSolidRayQuery(scene, () => domain, 6, 1e-5)(offset).kind).toBe("Miss");
    expect(sweep.check(offset)).toMatchObject({
      kind: "Blocked",
      owner: "fixture:right",
      initial: false,
    });
    // Closing the doorway adds an actual independent body; contact should occur 1.6 m into 4 m of travel.
    addBox("fixture:panel", [0, 1.1, 0], [1, 2.2, 0.2]);
    domain = { ...domain, epoch: 2 };
    const closed = { ...line, epoch: 2 };
    expect(sweep.check(line)).toEqual({ kind: "Incomplete", reason: "stale" });
    const obstruction = sweep.check(closed);
    expect(obstruction).toMatchObject({
      kind: "Blocked",
      owner: "fixture:panel",
      granularity: "body",
      initial: false,
    });
    if (obstruction.kind !== "Blocked") throw Error("Expected closed-door obstruction");
    expect(obstruction.fraction).toBeCloseTo(0.4, 2);
    expect(obstruction.position[2]).toBeCloseTo(-0.1, 2);
    expect(obstruction.normal[2]).toBeCloseTo(-1, 2);
    // A moving cast alone may ignore an already intersecting start, particularly on its way out.
    expect(sweep.check({ ...closed, from: [0, 1, 0] })).toMatchObject({
      kind: "Blocked",
      owner: "fixture:panel",
      initial: true,
      fraction: 0,
    });
    domain = { ...domain, owners: new Map() };
    expect(sweep.check(closed)).toEqual({ kind: "Incomplete", reason: "attribution" });
    // Covering just the centreline is insufficient: with either flank unresident a miss is meaningless.
    domain = { ...domain, owners, covered: { min: [-0.1, -1, -5], max: [5, 4, 5] } };
    expect(sweep.check(closed)).toEqual({ kind: "Incomplete", reason: "coverage" });
    sweep.dispose();
    sweep.dispose();
    expect(() => sweep?.check(closed)).toThrow(/Released/);
  } finally {
    sweep?.dispose();
    for (const body of leases) body.dispose();
    scene.dispose();
    engine.dispose();
  }
});
