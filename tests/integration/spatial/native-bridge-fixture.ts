import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import type { NativeBridgeDemand } from "../../../apps/client/composition/transport/native-bridge-contract";

export const cases = [
  { seed: 55861, pitch: 4.5, rotate: false, size: 20, widthMm: 2000, height: 1.25, slabMm: 250 },
  { seed: 89343, pitch: 5.25, rotate: true, size: 19, widthMm: 2500, height: 1.5, slabMm: 375 },
] as const;
/** Survey controls are not limited to the two historical wire examples. */
export interface Profile {
  readonly seed: number;
  readonly pitch: number;
  readonly rotate: boolean;
  readonly size: number;
  readonly widthMm: number;
  readonly height: number;
  readonly slabMm: number;
}

export function wetBridgeSketch(profile: Profile, material: "wet" | "dry" = "wet") {
  const { pitch, rotate, size, widthMm, height, slabMm } = profile;
  const xy = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
  const samples: SiteSample[] = [];
  const row = rotate ? 6 : 7;
  for (let z = row - 1; z <= row + 1; z++)
    for (let x = 1; x <= 17; x++) {
      const at = xy(x, z);
      if ((x === 8 || x === 9) && material !== "dry") continue;
      samples.push({ at, layer: "height", value: 0.5 });
      samples.push({ at, layer: "clear", value: 1 });
    }
  if (material !== "dry")
    for (let z = 0; z < size; z++)
      for (const x of [8, 9]) samples.push({ at: xy(x, z), layer: "water", value: 1 });
  const site: SiteSketch = {
    size,
    cellSize: pitch,
    relief: height * 2,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.73, richness: 0.48, hue: 203 },
    samples,
    links: [],
    items: [],
    courses: [
      { id: "west", layer: "road", vertices: [xy(2, row), xy(5, row)] },
      { id: "east", layer: "road", vertices: [xy(12, row), xy(16, row)] },
    ],
  };
  const demand: NativeBridgeDemand = {
    stations: rotate ? [xy(12, row), xy(5, row)] : [xy(5, row), xy(12, row)],
    widthMm,
    headroomMm: 2750,
    gradePermille: 150,
    clearanceMm: 1000,
    bearingMm: 500,
    slabMm,
    piers: 0,
  };
  return { site, demand };
}
