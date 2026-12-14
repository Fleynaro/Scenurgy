import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect } from "vitest";
import {
  districtSitePack,
  installSiteProviders,
  reachSitePack,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { promenadeSitePack, type CourseReader } from "@scenurgy/settlement-pack/specialists/course";
import { Telemetry } from "@scenurgy/telemetry";
import { courseReader } from "../../../apps/client/rendering/site/course";
import { transport } from "../assets/site-transport";
export function bodies(scene: Scene) {
  const physics = scene.getPhysicsEngine();
  if (!(physics instanceof PhysicsEngine)) throw Error("Lost V2 engine");
  return physics.getBodies();
}
export const packs = [promenadeSitePack, districtSitePack, reachSitePack];

/** A real fresh controller, empty right-handed frame and separately linked
 * worker, discarded after each challenge including rejected proposals.
 * @param run - Consumer of this isolated frame and its worker telemetry.
 * @param providers - Optional exact edition. Worker registration is reversed
 * so that a passing test cannot rely on the caller's insertion order. */
export async function session(
  run: (
    reader: CourseReader,
    worker: ReturnType<typeof transport>,
    log: Telemetry,
    scene: Scene,
  ) => Promise<void>,
  providers: readonly SiteProviderPack[] = packs,
) {
  const bytes = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const native = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native));
  const log = new Telemetry("test.prom", false);
  const span = log.start("test.prom.scene");
  const worker = transport(log, await installSiteProviders([...providers].reverse()));
  let ok = false;
  try {
    await run(courseReader(scene, worker.pool, log, log.inject(span)), worker, log, scene);
    expect(bodies(scene)).toHaveLength(0);
    expect(worker.detached()).toBe(true);
    ok = true;
  } finally {
    worker.pool.dispose();
    log.finish(span, ok ? "ok" : "error");
    scene.dispose();
    engine.dispose();
  }
}
