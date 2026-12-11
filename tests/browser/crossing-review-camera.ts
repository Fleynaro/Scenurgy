import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";

/** Each view renders the entire, unchanged scene. In particular the two 1.55 m cameras see
 * whatever the installed bridge, road and banks actually occlude, not a diagnostic cutaway. */
export const crossingViews = ["Site", "WestJoin", "EastJoin", "Upstream"] as const;
export type CrossingView = (typeof crossingViews)[number];
export interface CrossingFrame {
  readonly westX: number;
  readonly eastX: number;
  readonly centerZ: number;
  readonly floor: number;
}

/** @param camera - The same native perspective camera for all four views.
 * @param frame - Actual two-bank placement, in right-handed frame metres, reconstructed from the journal.
 * @param view - Overview, one of two opposite player-height joins or the low upstream structure view.
 * @returns Actual eye height above the deck plane (not terrain or water). */
export function aimCrossingCamera(
  camera: TargetCamera,
  frame: CrossingFrame,
  view: CrossingView,
): number {
  const { westX, eastX, centerZ, floor } = frame;
  const midX = (westX + eastX) / 2;
  const at = (x: number, height: number, dz: number) =>
    new Vector3(x, floor + height, centerZ + dz);
  let eye: Vector3, target: Vector3;
  switch (view) {
    case "Site":
      eye = at(midX - 14.8, 15.4, -29.7);
      target = at(midX + 0.35, -0.9, 0.25);
      camera.fov = 0.71;
      break;
    case "WestJoin":
      // The western approach is only 1.5 m long. Keep the eye over its own stone surface;
      // a camera outside the tile would invent an arriving player's perspective.
      eye = at(westX - 1.42, 1.55, -0.56);
      target = at(westX + 2.8, -0.16, 0.15);
      camera.fov = 1.11;
      break;
    case "EastJoin":
      eye = at(eastX + 3.8, 1.55, 0.76);
      target = at(eastX - 2.25, -0.12, -0.18);
      camera.fov = 0.95;
      break;
    case "Upstream":
      // A low side view from over the water shows what is actually suspended. No hidden
      // terrain, transparent abutments or displaced water plane are needed to see the span.
      eye = at(midX - 4.8, -1.52, -15.7);
      target = at(midX + 0.4, -1.28, 0);
      camera.fov = 0.78;
      break;
  }
  camera.position.copyFrom(eye);
  camera.setTarget(target);
  return camera.position.y - floor;
}
