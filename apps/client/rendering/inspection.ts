import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "@scenurgy/contracts";

/** Read-only description of a displayed surface. The point and any displayed placement use
 * metres in the same render frame as the camera. Fields come from that projection's bindings. */
export interface PlayerInspection {
  readonly title: string;
  readonly fields: readonly { readonly label: string; readonly value: string }[];
  readonly point: Vec3;
}

/** @param hit - Actual mesh intersection in the viewport's frame. @param title - Selected feature.
 * @param fields - Bounded attributes from the displayed owner, part and material, when available.
 * @returns Detached data which the inspector can retain without holding Babylon resources. */
export function inspectSurface(
  hit: Vector3,
  title: string,
  fields: PlayerInspection["fields"],
): PlayerInspection {
  return { title, fields, point: [hit.x, hit.y, hit.z] };
}

/** @param position - Frame-local XYZ in metres. @returns Readable metric placement for the panel. */
export function metricPosition(position: Vec3): string {
  return position.map((n) => Number(n.toFixed(2))).join(", ") + " m";
}
