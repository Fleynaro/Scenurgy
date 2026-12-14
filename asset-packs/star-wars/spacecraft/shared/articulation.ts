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

/** One normalized position for a linked set of physical leaves. The owner
 * IDs come from construction, not from material names. Each reflected side
 * retains its own axis and handedness, even if all leaves share a control.
 * Converting the initial angle twice would move a half-open preset on load. */
export function linkedLeaves(
  id: string,
  label: string,
  initial: number,
  degrees: number,
  bearings: readonly {
    readonly root: string;
    readonly pivot: Vec3;
    readonly direction: number;
    readonly axis?: Vec3;
  }[],
): GalleryJoint {
  return {
    id,
    label,
    initial,
    durationTicks: 75,
    endpointLabels: ["Folded", "Deployed"],
    motions: bearings.map(({ root, pivot, direction, axis }) => ({
      root,
      kind: "hinge",
      pivot,
      axis: axis ?? [0, 0, 1],
      radians: radians(direction * degrees),
    })),
  };
}
