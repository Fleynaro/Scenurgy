import { Camera } from "@babylonjs/core/Cameras/camera";
import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Plane } from "@babylonjs/core/Maths/math.plane";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";

/** The first two inspection layers are genuine inside-camera views. Only the last two explicitly
 * marked diagnostic views clip pixels in the shader; neither physics nor the CPU buffers change. */
export const hallReviewViews = [
  "Exterior",
  "West",
  "North",
  "East",
  "South",
  "Foot",
  "UpperLanding",
  "Section",
  "WellPlan",
] as const;
export type HallReviewView = (typeof hallReviewViews)[number];

/** Fixed exposures at the same scale make future review of changed geometry meaningful.
 * @param scene - Owned test venue; the shader clip plane is reset on every camera change.
 * @param camera - Native camera in the same right-handed frame as the hall.
 * @param origin - West doorway centre/finished floor in frame-local metres.
 * @param view - Named camera; Section and WellPlan are *not* ordinary player views.
 * @returns Whether a diagnostic cutting plane was installed for this specific capture. */
export function aimHallCamera(
  scene: Scene,
  camera: TargetCamera,
  origin: Vector3,
  view: HallReviewView,
): boolean {
  const at = (x: number, y: number, z: number) => origin.add(new Vector3(x, y, z));
  const section = view === "Section",
    plan = view === "WellPlan";
  // Babylon discards the positive half-space. Leave ALL staircase triangles in front of the
  // section plane; only the southern enclosing wall/deck are omitted for this labelled view.
  scene.clipPlane = section
    ? new Plane(0, 0, -1, origin.z - 4.375)
    : plan
      ? new Plane(0, 1, 0, -origin.y - 3.125)
      : null;
  scene.shadowsEnabled = !section && !plan;
  const ortho = ["West", "North", "East", "South", "Section", "WellPlan"].includes(view);
  camera.mode = ortho ? Camera.ORTHOGRAPHIC_CAMERA : Camera.PERSPECTIVE_CAMERA;
  camera.fov = view === "Foot" || view === "UpperLanding" ? 0.98 : 0.67;
  const halfHeight = plan ? 3.1 : section ? 7.2 : 6.6;
  const aspect = scene.getEngine().getRenderWidth() / scene.getEngine().getRenderHeight();
  camera.orthoTop = halfHeight;
  camera.orthoBottom = -halfHeight;
  camera.orthoLeft = -halfHeight * aspect;
  camera.orthoRight = halfHeight * aspect;
  let target = at(7.1, 4.0, 0),
    position: Vector3;
  switch (view) {
    case "Exterior":
      target = at(7.15, 3.75, 0);
      position = at(-13.9, 10.4, -18.8);
      break;
    case "West":
      position = target.add(new Vector3(-28, 0, 0));
      break;
    case "North":
      position = target.add(new Vector3(0, 0, 28));
      break;
    case "East":
      position = target.add(new Vector3(28, 0, 0));
      break;
    case "South":
      position = target.add(new Vector3(0, 0, -28));
      break;
    case "Foot":
      // A genuine interior camera looking uphill: no wall or upper slab is hidden.
      position = at(0.8, 1.52, -5.65);
      target = at(5.85, 1.42, -3.52);
      break;
    case "UpperLanding":
      // Look into the cut from the upper floor, rather than hiding the floor to fake a sightline.
      position = at(9.25, 4.83, -4.04);
      target = at(5.35, 1.65, -3.45);
      break;
    case "Section":
      target = at(7.1, 4.05, -1.0);
      position = target.add(new Vector3(-3.0, 2.7, -26));
      break;
    case "WellPlan":
      // A close, nearly architectural plan of the well, with just enough westward slant
      // to expose its riser faces. A distant roof-off image hides the actual stair in brown.
      target = at(5.6, 2.25, -3.5);
      position = target.add(new Vector3(-1.5, 11, -3.0));
      break;
  }
  camera.position.copyFrom(position);
  camera.setTarget(target);
  return section || plan;
}
