import type { AssetConstruction } from "@scenurgy/asset-sdk";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { V } from "./fixture";

/** @param stock - Same-job checked utility assembly.
 * @returns Lookup by authored semantic ID, not a material guess or guessed origin.
 * The survey retains the axis even when the display has culled its hinge pins. */
export function pivots(stock: AssetConstruction) {
  const points = new Map<string, V>(stock.parts.map((part) => [part.id, part.pose.position]));
  return (id: string) => {
    const p = points.get(id);
    if (!p) throw Error("Missing utility datum: " + id);
    return p;
  };
}

/** @param roots - Explicit subassemblies carried together.
 * @param rise - Height above all rim fittings in metres.
 * @param run - Lateral distance to the inspection position.
 * @param label - Human label for the removable hardware.
 * @param bed - Clearance formerly supplied by a support, now removed.
 * @returns Three strictly ordered translations. Never slide through a raised rim
 * or leave a cover hanging indefinitely at the end of an inspection stroke. */
export function unseat(
  roots: readonly string[],
  rise: number,
  run: number,
  label: string,
  bed = 0,
): GalleryJoint {
  return {
    id: "access",
    label,
    initial: 0,
    durationTicks: 138,
    stops: [
      { id: "seated", label: "Seated", value: 0 },
      { id: "aside", label: "Set aside", value: 1 },
    ],
    motions: roots.flatMap((root): GalleryJoint["motions"] => [
      { root, kind: "translate", phase: [0, 0.25], delta: [0, rise, 0] },
      { root, kind: "translate", phase: [0.25, 0.75], delta: [run, 0, 0] },
      { root, kind: "translate", phase: [0.75, 1], delta: [0, -rise - bed, 0] },
    ]),
  };
}
