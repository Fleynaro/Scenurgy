import { bay } from "./loft";

const mid = (bay.fore + bay.aft) / 2;
const step = (bay.fore - bay.aft) / 10;
const tracks = 5;
/** Shared centreline for both the door carriage and its ceiling rail. */
export const shutterTrackRadius = (i: number) => 98.08 + i * 0.94;

/** Clear projected radius of both ten-leaf portals in authored hull coordinates. */
export function shutterClearHalf(percentage: number) {
  return Math.max(0, Math.min(100, percentage)) * 0.75;
}

/** Five fixed-width leaves on independent parallel tracks telescope behind each
 * jamb. Interleaved laps close the projected seam without intersecting steel;
 * at full travel one metre of stagger per track still exposes the nested edges.
 * Port/starboard and forward/aft are independent mirrors of the same stock. */
export function shutters(percentage: number) {
  const opening = shutterClearHalf(percentage);
  const t = opening / 75;
  return ([-1, 1] as const).flatMap((side) =>
    ([-1, 1] as const).flatMap((end) =>
      Array.from({ length: tracks }, (_, i) => {
        const near = opening + i * (step * (1 - t) + 0.92 * t);
        const far = near + step + 0.36;
        const x = side * shutterTrackRadius(i);
        return {
          side,
          end,
          i,
          x,
          thickness: 0.64,
          a: mid + (end === 1 ? near : -far),
          b: mid + (end === 1 ? far : -near),
        };
      }),
    ),
  );
}
export type HandShutter = ReturnType<typeof shutters>[number];
