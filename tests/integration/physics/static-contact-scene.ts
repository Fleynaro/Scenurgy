import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { expect } from "vitest";

/** This visitor may await publication, hashing or cancellation. Keep the real WASM world alive
 * until it settles; a NullEngine replaces rendering only, never the contact backend. */
export async function native(test: (s: Scene, e: PhysicsEngine) => Promise<void>): Promise<void> {
  const bytes = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const module = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer }),
    engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, module))).toBe(true);
    const active = scene.getPhysicsEngine();
    if (!(active instanceof PhysicsEngine)) throw Error("Expected real Havok V2");
    await test(scene, active);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}
