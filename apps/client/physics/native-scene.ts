import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";

/** Time out the optional backend, without letting a late module mutate a retired scene.
 * @param scene - Caller-owned Babylon scene. @param current - Whether this scene may still acquire resources.
 * @returns Whether the scene owns a live V2 physics plugin. */
export async function enableNativePhysics(scene: Scene, current: () => boolean): Promise<boolean> {
  let timer: number | undefined;
  try {
    const loading = Promise.all([
      import("@babylonjs/havok"),
      import("@babylonjs/core/Physics/v2/Plugins/havokPlugin"),
    ]).then(async ([h, p]) => new p.HavokPlugin(true, await h.default()));
    const result = await Promise.race([
      loading,
      new Promise<undefined>((resolve) => {
        timer = window.setTimeout(() => {
          resolve(undefined);
        }, 8000);
      }),
    ]);
    if (!result) {
      // Module initialization may finish after the deadline. Its native world
      // must then be released, never attached to a later generation.
      void loading.then(
        (late) => {
          late.dispose();
        },
        () => undefined,
      );
      return false;
    }
    if (!current()) {
      result.dispose();
      return false;
    }
    if (!scene.enablePhysics(new Vector3(0, -9.81, 0), result)) {
      result.dispose();
      return false;
    }
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
