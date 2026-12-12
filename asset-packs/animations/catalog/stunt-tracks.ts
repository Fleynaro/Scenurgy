import type { MotionPath, MotionTrack, MotionValue, MotionWindow } from "@scenurgy/asset-sdk";
import { fit, fractions, reach, world } from "./authoring";

/** Anatomical left is +X. The sign mirrors lateral offsets and roll. */
export const sides = [
  ["left", 1],
  ["right", -1],
] as const;

/** @param move - Pelvic displacement in reference metres.
 * @param turn - XYZ radians about the pelvis. A turn can cross a full revolution.
 * @returns A deliberately driven trajectory. During a transfer the projected
 * centre of mass can leave the feet before the wrists carry the load. */
export function body(move: MotionPath, turn?: MotionPath): MotionTrack {
  return {
    id: "path",
    kind: "root",
    hard: true,
    move: fractions(move),
    relative: true,
    ...(turn ? { turn } : {}),
  };
}

/** @param rotations - Local joint rotations in radians, on the whole score clock.
 * @returns A free pose layer. Spatial constraints can take over any limb. */
export function pose(rotations: Readonly<Record<string, MotionPath>>): MotionTrack {
  return { kind: "pose", id: "form", rotations };
}

/** @param label - Unique prefix for this pair of world contacts.
 * @param window - Support interval in seconds, including any release blend.
 * @param x - Centre of the stance in reference metres.
 * @param y - Height of the supporting surface.
 * @param z - Stance depth.
 * @param halfWidth - Lateral distance per ankle.
 * @returns Independent pins at the reference ankle height. Change the
 * support interval independently of free hip, knee or ankle choreography. */
export function plants(
  label: string,
  window: Partial<MotionWindow>,
  x = 0,
  y = 0,
  z = 0,
  halfWidth = 0.105,
): MotionTrack[] {
  return sides.map(([side, sign]) =>
    reach(label + side, side + "Foot", fit(world(x + sign * halfWidth, y + 0.0755, z - 0.006)), {
      hard: true,
      contact: true,
      ...window,
    }),
  );
}

/** @param seconds - Elapsed seconds between takeoff and touchdown.
 * @param outbound - Normalized start phase of the free flight.
 * @param inbound - Normalized end phase of the free flight.
 * @param start - Starting reference displacement in metres.
 * @param end - Landing displacement in metres.
 * @returns A linear SDK curve through a constant-gravity arc between two
 * heights. In normalized time u, subtracting the secant from a parabola
 * leaves g T² u (1-u) / 2. Sixteen spans keep the chord error below 3 mm
 * even for a 750 ms flight. Outside flight the SDK holds the nearest knot. */
export function flight(
  seconds: number,
  outbound: number,
  inbound: number,
  start: number,
  end: number,
): MotionValue {
  return {
    ease: "linear",
    keys: Array.from({ length: 17 }, (_, i) => {
      const u = i / 16;
      return [
        outbound + (inbound - outbound) * u,
        start + (end - start) * u + 4.905 * seconds ** 2 * u * (1 - u),
      ];
    }),
  };
}
