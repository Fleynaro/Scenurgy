import { bay } from "./loft";

export const shutterCount = 10;
const span = bay.fore - bay.aft;
const pitch = span / shutterCount;
const parkedPitch = 0.39;
const leafWidth = pitch + 0.82;
export const shutterThickness = 0.34;
export const shutterPocketAft = bay.aft - leafWidth - (shutterCount - 1) * parkedPitch;
export const shutterTrackRadius = (i: number) => 97.82 + i * 0.54;

/** Leading rim in hull drawing coordinates, moving from the bow jamb to the stern. */
export function shutterLeadingEdge(percentage: number) {
  return bay.fore - span * (Math.max(0, Math.min(100, percentage)) / 100);
}

/** One fore-to-aft stack per port. All rigid leaves move toward their common
 * stern cassette, not toward mirrored opposite ends. Transverse depth keeps
 * adjacent plates clear of each other and shingled laps seal the opening. */
export function shutters(percentage: number) {
  const edge = shutterLeadingEdge(percentage);
  const deployed = (edge - bay.aft) / span;
  const spacing = parkedPitch + (pitch - parkedPitch) * deployed;
  return ([-1, 1] as const).flatMap((side) =>
    Array.from({ length: shutterCount }, (_, i) => {
      const b = edge - (shutterCount - 1 - i) * spacing;
      return {
        id: "hangar." + (side < 0 ? "port" : "starboard") + ".leaf" + i,
        side,
        x: side * shutterTrackRadius(i),
        thickness: shutterThickness,
        a: b - leafWidth,
        b,
      };
    }),
  );
}
export type HandShutter = ReturnType<typeof shutters>[number];
