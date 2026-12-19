import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryModel } from "./gallery";

/** One preview-only viewpoint in this built instance's right-handed metre frame.
 * Entirely independent of build recipes, general Views and gameplay spawn markers. */
export interface GalleryCameraLocation {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly eye: Vec3;
  readonly target: Vec3;
  /** Vertical field of view, in radians. */
  readonly fov: number;
  /** Exact emitted semantic part owners. All must have real triangles. */
  readonly owners: readonly string[];
}
const validId = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/u;
const vec = (value: unknown): value is Vec3 =>
  Array.isArray(value) &&
  value.length === 3 &&
  Array.from(value).every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e9);
const label = (value: unknown, length: number) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= length;

/** Intersect bounded data-only declarations with actual current mesh stock.
 * Invalid or omitted locations are unavailable, never navigation promises.
 * The view consumer can do this once after each admitted model replacement. */
export function availableCameraLocations(
  model: Pick<GalleryModel, "cameraLocations" | "meshes"> | undefined,
): readonly GalleryCameraLocation[] {
  const values = model?.cameraLocations;
  if (!model || !Array.isArray(values) || !values.length || values.length > 64) return [];
  const built = new Set<string>();
  for (const mesh of model.meshes) {
    if (mesh.background || mesh.indices.length < 3) continue;
    if (mesh.surfaces?.length) {
      for (const part of mesh.surfaces) if (part.indexCount >= 3) built.add(part.part);
    } else built.add(mesh.part);
  }
  const seen = new Set<string>();
  return values.filter((camera: GalleryCameraLocation) => {
    if (
      !camera ||
      typeof camera !== "object" ||
      typeof camera.id !== "string" ||
      !validId.test(camera.id) ||
      seen.has(camera.id) ||
      !label(camera.label, 96) ||
      !label(camera.description, 240) ||
      !vec(camera.eye) ||
      !vec(camera.target) ||
      Math.hypot(...camera.eye.map((n, i) => n - Number(camera.target[i]))) < 0.0001 ||
      !Number.isFinite(camera.fov) ||
      camera.fov < 0.1 ||
      camera.fov > 2.5 ||
      !Array.isArray(camera.owners) ||
      !camera.owners.length ||
      camera.owners.length > 32 ||
      !Array.from(camera.owners).every((part) => typeof part === "string" && built.has(part))
    )
      return false;
    seen.add(camera.id);
    return true;
  });
}
