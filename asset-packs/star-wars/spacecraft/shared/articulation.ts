import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { radians } from "./sheet-metal";
export { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";

/** Share the same normalized initial/full-angle mapping as the geometry
 * writer while preserving its own handed axis, pivot and max travel. */
export function boardCanopy(
  root: string,
  label: string,
  pivot: Vec3,
  axis: Vec3,
  degrees: number,
  maximum: number,
  direction = 1,
  id = "canopy",
): GalleryJoint {
  return {
    id,
    label,
    initial: degrees / maximum,
    durationTicks: 52,
    motions: [{ root, kind: "hinge", pivot, axis, radians: radians(direction * maximum) }],
  };
}
