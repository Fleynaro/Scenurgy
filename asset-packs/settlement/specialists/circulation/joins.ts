import { covers } from "@scenurgy/generation/routes/coverage";
import { obstructs, readFaces } from "@scenurgy/generation/routes/mesh";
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
 * @param from - Measured source run. @param to - Destination run or measured shelter opening.
 * @param signal - Cancellation between bounded face streams. */
function continues(from: PartReadback, to: PartReadback, signal: AbortSignal): boolean {
  const run = from.run;
  if (!run || !from.mesh || !to.mesh) return false;
  const inlet = to.run
    ? { x: to.run.start, z: to.run.z, width: to.run.width }
    : to.pose &&
        to.aperture &&
        to.aperture.height >= walker.height &&
        to.aperture.reach >= walker.reach
      ? { x: to.pose.westMm, z: to.pose.centerZmm, width: to.aperture.width }
      : undefined;
  if (
    !inlet ||
    run.end !== inlet.x ||
    run.z !== inlet.z ||
    from.floor !== to.floor ||
    Math.min(run.width, inlet.width) < walker.width
  )
    return false;
  const origin = [2 * run.end, 2 * from.floor, 2 * run.z] as const;
  for (const stream of ["geometry", "collision"] as const) {
    signal.throwIfAborted();
    for (const [layer, start, end] of [
      [from.mesh, -2 * walker.reach, 0],
      [to.mesh, 0, 2 * walker.reach],
    ] as const) {
      const faces = readFaces(layer[stream], origin);
      if (
        typeof faces === "string" ||
        covers(faces, {
          normal: 1,
          sign: 1,
          plane: 0,
          u: 0,
          v: 2,
          u0: start,
          u1: end,
          v0: -walker.width,
          v1: walker.width,
        }) !== "Covered"
      )
        return false;
      // A protruding door, overhanging beam or post on either owner can obstruct the other
      // half of the transition. Include the common plane in the complete exclusion volume.
      if (
        faces.some((f) =>
          obstructs(f, {
            min: [-2 * walker.reach, 0, -walker.width],
            max: [2 * walker.reach, 2 * walker.height, walker.width],
            omitUpperX: false,
          }),
        )
      )
        return false;
    }
  }
  return true;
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
