import type { AtmosphereLease } from "./index";

/** React receives presentation controls only, never native lights or World handles. */
export type SkyControls = Pick<AtmosphereLease, "edit" | "reset" | "settings" | "level">;

/** Scope by owned camera lease, not document, scene label or currently visible route.
 * Typed-only dependencies keep the cold player shell free of Babylon. */
const controls = new WeakMap<object, SkyControls>();

/** @param view - Published flight capability of a live renderer.
 * @param sky - Its independent optical lease.
 * @returns Retirement hook for the same scene. */
export function publishSkyControls(view: object, sky: SkyControls): () => void {
  controls.set(view, sky);
  return () => {
    if (controls.get(view) === sky) controls.delete(view);
  };
}

/** @param view - Current flight capability, if the World exposes one.
 * @returns Optional control surface; indoor and legacy views need no placeholder. */
export function skyFor(view: object | undefined): SkyControls | undefined {
  return view && controls.get(view);
}
