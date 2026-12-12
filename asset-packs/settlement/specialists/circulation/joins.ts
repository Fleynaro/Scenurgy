import { verifyWalkJoint } from "@scenurgy/generation/routes/joint";
import { upperDeparture } from "./upper-walk";
import { remeasureRockWalk } from "./rock-walk";
import { verifyInteriorAscent } from "./storey-route";
import type { PartReadback, Port } from "./parts";

export const joinPorts = {
  "circulation:continues": ["departure", "arrival"],
  "circulation:ascentIn": ["mount", "well"],
  "circulation:restsOn": ["foundation", "plot"],
} as const satisfies Record<string, readonly [Port, Port]>;
export type Join = keyof typeof joinPorts;

/** The profile is a conservative walking envelope in mm. Clear geometry proves only geometric
 * passage. This module grants no navigation residency, runtime movement or structural strength. */
export const walker = Object.freeze({ width: 700, height: 1800, reach: 500 });

/** Check both visible and native surfaces on either side of the joint. A matching endpoint
 * plus a bounding box cannot prove an unobstructed aperture, nor can a whole route borrow
 * the floor of a different part. All face operations use exact 0.5 mm frame-local ticks.
 * @param from - Measured source run or upper outlet. @param to - Destination run or measured shelter opening.
 * @param signal - Cancellation between bounded face streams. */
function continues(from: PartReadback, to: PartReadback, signal: AbortSignal): boolean {
  const run = from.run;
  if (run?.cut || from.mesh?.frame !== from.frame || to.mesh?.frame !== to.frame) return false;
  // A blind excavation has an arrival only. A convincing open lip must
  // not hide a rock cap, missing floor or daylight farther into the strip.
  if (to.run?.cut && !remeasureRockWalk(to, signal)) return false;
  const inlet = to.run
    ? { x: to.run.start, z: to.run.z, width: to.run.width }
    : to.pose &&
        to.aperture &&
        to.aperture.height >= walker.height &&
        to.aperture.reach >= walker.reach
      ? { x: to.pose.westMm, z: to.pose.centerZmm, width: to.aperture.width }
      : undefined;
  const upper = run ? undefined : upperDeparture(from, [], signal);
  const at = run ? ([run.end, from.floor, run.z] as const) : upper?.mouth.at;
  const width = run?.width ?? upper?.mouth.widthMm;
  if (!inlet || !at || width === undefined) return false;
  return (
    verifyWalkJoint(
      {
        ...from.mesh,
        frame: from.frame,
        axis: "x",
        direction: 1,
        at,
        widthMm: width,
      },
      {
        ...to.mesh,
        frame: to.frame,
        axis: "x",
        direction: -1,
        at: [inlet.x, to.floor, inlet.z],
        widthMm: inlet.width,
      },
      { widthMm: walker.width, heightMm: walker.height, reachMm: walker.reach },
      signal,
    ).kind === "Verified"
  );
}

/** @param kind - Independently requested directed relation.
 * @param from - Actual source. @param to - Actual destination. @param signal - Cancellation.
 * @returns True only for this ordered pair of measured components in one frame. */
export function measuredJoin(
  kind: Join,
  from: PartReadback,
  to: PartReadback,
  signal: AbortSignal,
): boolean {
  if (from.frame !== to.frame) return false;
  if (kind === "circulation:continues") return continues(from, to, signal);
  if (kind === "circulation:restsOn") {
    const lot = to.parcel,
      b = from.footprint;
    return (
      !!lot &&
      !!from.aperture &&
      from.bottom <= to.floor &&
      from.floor >= to.floor &&
      lot.footprint.minXmm <= b.minXmm &&
      b.maxXmm <= lot.footprint.maxXmm &&
      lot.footprint.minZmm <= b.minZmm &&
      b.maxZmm <= lot.footprint.maxZmm
    );
  }
  return (
    !!to.pose &&
    !!to.mesh &&
    !!from.mesh &&
    verifyInteriorAscent({ anchor: to.pose, shell: to.mesh, stair: from.mesh }, signal).kind ===
      "Verified"
  );
}
