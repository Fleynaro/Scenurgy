import type { LocalPose } from "@scenurgy/asset-sdk";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import { MECHANISM_TICKS_PER_SECOND } from "@scenurgy/asset-sdk/mechanisms";
import { rotateVector } from "@scenurgy/asset-sdk";

/** Identical rail datum for the baked initial pose and the live full stroke.
 * The trailing half travels half as far to stack behind the leading half. */
export const fullLeafTravel = (radius: number, outer: boolean) =>
  (radius + 0.008) * (outer ? 0.5 : 1);

interface HatchMount {
  readonly path: readonly string[];
  readonly owner: (local: string) => string;
  readonly rotation: LocalPose["rotation"];
}

/** Four independent rigid leaves, driven by one actuator on this hatch.
 * Each leaf's actual attached seam follows its semantic ancestry. Neither the
 * ring nor the pocket is a moving part even when it shares a material draw. */
export function escapePodJoint(
  diameter: number,
  initial: number,
  mount?: HatchMount,
): GalleryJoint {
  const motions: GalleryJoint["motions"][number][] = [];
  for (const side of [-1, 1])
    for (const outer of [false, true]) {
      const local =
        "escape-pod-hatch." + (side < 0 ? "left." : "right.") + (outer ? "trailing" : "leading");
      const delta = [side * fullLeafTravel(diameter / 2, outer), 0, 0] as const;
      motions.push({
        root: mount ? mount.owner(local) : local,
        kind: "translate",
        delta: mount ? rotateVector(delta, mount.rotation) : delta,
      });
    }
  return {
    id: "hatch",
    ...(mount && { path: mount.path }),
    label: "Escape hatch",
    initial,
    durationTicks: MECHANISM_TICKS_PER_SECOND * 2,
    motions,
  };
}
