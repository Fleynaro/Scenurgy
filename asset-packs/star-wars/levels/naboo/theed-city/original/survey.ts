import { Jig } from "../kit";

/** Reference frame and measurements only; the builders never access a
 * glTF asset. Authoring scale is an explicit assumption. At 40u per metre,
 * a 104u by 196u two-column window is 2.6m by 4.9m. +Y remains vertical.
 * The map extends from near X −788 to 9,600; Z −4,904 to +2,080. */
export const datum = { x: 4406, y: 0, z: -1412, units: 40 };
/** Recentring is one translation and a uniform scale with no mirroring.
 * All plan layers and camera waypoints share this same operation. */
export function survey(x: number, y: number, z: number, yaw = 0, scale = 1) {
  const s = scale / datum.units;
  return new Jig([(x - datum.x) * s, (y - datum.y) * s, (z - datum.z) * s], yaw);
}

/** A count, a pivot and a clearance are enough to build an installation:
 * no rig vertices, lightmaps, animated matrices or source model needed.
 * In angled openings the diagonal box width includes the skin thickness.
 * For a 68 by 68 diagonal register this leaves ~80u of clear passage. */
export interface Threshold {
  readonly name: string;
  readonly center: readonly [number, number, number];
  readonly bearing: number;
  readonly clear: number;
  readonly tall: number;
  readonly thickness: number;
  readonly count: 1 | 2;
}
function door(
  name: string,
  x: number,
  y: number,
  z: number,
  bearing: number,
  clear: number,
  tall: number,
  thickness = 16,
  count: 1 | 2 = 1,
): Threshold {
  return { name, center: [x, y, z], bearing, clear, tall, thickness, count };
}
/** 17 door leaves, mounted in 15 openings. The eighteenth object labelled
 * "door" is a horizontal lift table at an entirely different datum. */
export const thresholds: readonly Threshold[] = [
  door("d004", 6484, 288, -2254, -45, 80, 144),
  door("d005", 6064, 288, -1834, -45, 80, 144),
  door("d006", 5972, 352, -1136, 0, 80, 156),
  door("d007", 5972, 352, -728, 0, 80, 156),
  door("d008", 5960, 352, 224, 0, 80, 156),
  door("d009", 5960, 352, 620, 0, 80, 156),
  door("d029", 7452, 68, -808, 90, 136, 204),
  door("d099", 2612, 288, 1528, 90, 80, 156),
  door("d134-135", 2496, 288, -1254, 90, 324, 232, 16, 2),
  door("d136-137", 6726, 12, -878, 90, 196, 300, 28, 2),
  door("d148", 2792, 288, -1714, 90, 188, 232),
  door("d149", 7130, 244, -1884, 0, 196, 256, 40),
  door("d225", 1548, 220, 1028, 0, 80, 156),
  door("d285", 2776, 156, 88, 0, 80, 156),
  door("d286", 2516, 220, -296, 90, 80, 156),
];
export const liftTable = {
  center: [5004, 288, -2218] as const,
  width: 140,
  depth: 132,
  thickness: 6,
};

/** Twelve identical openings account for 72 panes. They are expressed as
 * three rows of four, not 72 hand-placed cubes. Measured jamb spacing is
 * 208, 252 and 208, not four equal pitches. */
export const glazedRows = [
  { name: "west", x: 494, y: 528, start: 40, face: 90 },
  { name: "east-a", x: 5802, y: 424, start: 76, face: -90 },
  { name: "east-b", x: 6130, y: 424, start: 76, face: 90 },
] as const;
export const glazingPitch = [0, 208, 460, 668];
export const smallerLights = [
  { name: "g025", x: 6380.5, y: -104, z: -1000, w: 21, h: 64, face: 0 },
  { name: "g122", x: 5624, y: -104, z: -930.5, w: 21, h: 64, face: 90 },
  { name: "g124", x: 6052.5, y: -104, z: -600, w: 21, h: 64, face: 0 },
  { name: "g146", x: 8094, y: 100, z: -1328, w: 156, h: 36, face: -67.38 },
  { name: "g147", x: 8094, y: 100, z: -1528, w: 156, h: 36, face: 67.38 },
] as const;
