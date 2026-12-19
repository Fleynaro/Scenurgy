import type { Finish } from "../identity";
/** The address is a workbook section, not a claim about closed-room
 * topology. A single continuous span may cross a section boundary. */
export const districts = [
  "outerCourt",
  "westGallery",
  "centralCourt",
  "northWalk",
  "southWalk",
  "basins",
  "eastGallery",
  "eastCourt",
  "highHall",
] as const;
export type District = (typeof districts)[number];
export type Install<T> = Partial<Record<District, Partial<Record<Finish, readonly T[]>>>>;
/** Strap at x, y, z, width; signed travel (negative = soffit);
 * optional offsets of the opposite corners along local X. */
export type Repeat = readonly [count: number, dx: number, dy: number, dz: number];
export type Plate = readonly [
  x: number,
  y: number,
  z: number,
  width: number,
  travel: number,
  left?: number,
  right?: number,
  repeat?: Repeat,
];
/** Survey bearing in degrees clockwise from +Z. Width along the
 * façade, height along +Y, two optional horizontal cornice shifts. */
export type Wall = readonly [
  x: number,
  y: number,
  z: number,
  bearing: number,
  width: number,
  height: number,
  left?: number,
  right?: number,
  repeat?: Repeat,
];
export type Plates = Install<Plate>;
export type Walls = Install<Wall>;

export type Pitch = readonly [
  x: number,
  y: number,
  z: number,
  width: number,
  run: number,
  climbX: number,
  climbZ: number,
  repeat?: Repeat,
];
export type Pitches = Install<Pitch>;
export type Landmark = readonly [
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
];
export type Feature =
  | "drum"
  | "roof"
  | "column"
  | "sconce"
  | "obelisk"
  | "tree"
  | "hedge"
  | "shutter"
  | "weir";
export type Landmarks = Partial<Record<District, Partial<Record<Feature, readonly Landmark[]>>>>;
