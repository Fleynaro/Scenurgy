import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Circuit } from "./controls";

type Pixels = {
  width: number;
  height: number;
  rgba: Uint8Array;
  repeatV: true;
  emissionMask?: true;
  grain?: number;
};
export type Finish =
  | "armour"
  | "pale"
  | "steel"
  | "strut"
  | "lamp"
  | "brass"
  | "slate"
  | "visor"
  | "amber"
  | "reed"
  | "beacon"
  | "roof"
  | "seam";
export type Stock = Pick<
  GalleryMesh,
  "color" | "metallic" | "roughness" | "emission" | "material"
> & { tile?: Pixels };

/** @param seed - Network seed. @param u - Local horizontal cell.
 * @param v - Vertical cell. @returns Stable, order-independent office state. */
function sample(seed: number, u: number, v: number) {
  let s = Math.imul(u + seed, 0x9e3779b1) ^ Math.imul(v, 0x632be5ab);
  s = Math.imul(s ^ (s >>> 15), 0x21f0aaad);
  return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
}
/** @param c - Office width/height, occupancy and circuit seed. @param edge - POT texels.
 * @param glass - Include glazed bays in the stock. @param reed - Slender vertical fenestration.
 * @returns A repeating elevation. RGB encodes pigment and joins only; linear A8 records the
 * emitting openings. Neither pass includes incident lighting, gradients or fake shadows.
 * One texture serves the entire district and has no dependency on viewing direction, LOD
 * placement order or time. Bay identity is (tower, face, storey, bay), not a draw per pane. */
function panel(c: Circuit, edge: number, glass: boolean, reed = false): Pixels {
  const rgba = new Uint8Array(edge * edge * 4);
  const bays = reed ? 16 : 32,
    rows = reed ? 16 : 32;
  for (let y = 0; y < edge; y++)
    for (let x = 0; x < edge; x++) {
      const i = (y * edge + x) * 4;
      const u = ((x + 0.5) * bays) / edge,
        v = ((y + 0.5) * rows) / edge;
      const bay = Math.floor(u),
        level = Math.floor(v),
        a = u - bay,
        b = v - level;
      // Break the wall into short alternating office/structure bands. An
      // occupied group shares a circuit but not exactly the same brightness.

      const paint = sample(1354, bay, level);
      const opening =
        glass &&
        Math.abs(a - 0.5) < c.windowWidth * (reed ? 0.003 : 0.005) &&
        Math.abs(b - 0.5) < c.windowHeight * (reed ? 0.006 : 0.005) &&
        (reed || level % 8 !== 0) &&
        bay % 8 !== 7;
      // Cladding is laid in long warm mineral courses. Streaks are
      // variations in the stock, not vertical ambient occlusion: elongated
      // veins have no incident-light vector or dependence on the camera.
      const vein = sample(109, x >> 1, y >> 7) - 0.5;
      const tile = sample(223, bay, level >> 2) - 0.5;
      const joint = (a < 0.066 && bay % 2 === 0) || (b < 0.066 && level % 4 === 0);
      const moulding = glass && ((level % 6 === 0 && b < 0.18) || (bay % 16 === 7 && a < 0.15));
      const jointTone = moulding ? 0.52 : joint ? 0.838 : 1;
      const mineral =
        (224 + 8 * tile + 15 * vein + 6 * (paint - 0.5) + 7 * (sample(751, x, y) - 0.5)) *
        jointTone;
      // Narrow aluminium framing above and below the punched slot
      // breaks up long rows. Glass uses a very slightly cooler graphite pigment.
      const sill =
        glass &&
        Math.abs(b - 0.5) < c.windowHeight * 0.005 + 0.087 &&
        !opening &&
        (reed || level % 8 !== 0) &&
        bay % 8 !== 7;
      const dye = opening ? 39 + 68 * paint : mineral * (sill ? 0.78 : 1);
      rgba[i] = Math.min(255, dye);
      rgba[i + 1] = Math.min(255, dye + (opening ? 4 : -1));
      rgba[i + 2] = Math.min(255, dye + (opening ? 7 : -2));
      const live = sample(c.circuits, bay >> 1, level) < c.occupancy / 100;
      rgba[i + 3] = glass ? (opening && live ? Math.round(65 + 190 * paint ** 2) : 0) : 255;
    }
  return {
    width: edge,
    height: edge,
    rgba,
    repeatV: true,
    ...(glass ? { emissionMask: true as const } : { grain: 0.055 }),
  };
}

/** @param c - Shared factory stocks. @param power - Fraction of rated power.
 * @param edge - Independent material budget per level.
 * @returns At most three shared texture buffers and thirteen rigid opaque draws.
 * Pale cladding and steel are different intrinsic pigments; their finish is
 * unchanged on the night shift. Only the occupied panes and lamps emit. */
export function stock(c: Circuit, power: number, edge: number): Record<Finish, Stock> {
  const plate = panel(c, edge, false),
    windows = panel(c, edge, true),
    flutes = panel(c, edge, true, true);
  const gloss = c.trim / 100;
  const paint = (
    material: string,
    color: GalleryMesh["color"],
    metallic: number,
    roughness: number,
    tile?: Pixels,
    emission?: number,
  ): Stock => ({
    material: "city." + material,
    color,
    metallic,
    roughness,
    ...(tile && { tile }),
    ...(emission === undefined ? {} : { emission }),
  });
  return {
    armour: paint("anodised", [0.73, 0.72, 0.707], 0.26, 0.56, plate),
    pale: paint("porcelain", [0.85, 0.838, 0.816], 0.18, 0.55, plate),
    roof: paint("titanium", [0.81, 0.802, 0.796], 0.53, 0.365, plate),
    steel: paint("steel", [0.46, 0.454, 0.445], 0.52, 0.42, plate),
    strut: paint("trim", [0.84, 0.829, 0.809], 0.54, 0.54 - 0.28 * gloss, plate),
    brass: paint("bronze", [0.63, 0.58, 0.52], 0.67, 0.57 - 0.23 * gloss, plate),
    seam: paint("gasket", [0.12, 0.127, 0.131], 0.52, 0.52, plate),
    slate: paint("thermal", [0.227, 0.237, 0.252], 0.36, 0.51, plate),
    visor: paint("office.cold", [0.69, 0.693, 0.706], 0.31, 0.41, windows, power * 4.7),
    amber: paint("office.warm", [0.795, 0.766, 0.726], 0.28, 0.44, windows, power * 4.8),
    reed: paint("office.sash", [0.703, 0.697, 0.679], 0.33, 0.392, flutes, power * 3.8),
    lamp: paint("aisle", [0.92, 0.847, 0.731], 0.09, 0.34, undefined, power * 2.8),
    beacon: paint("clearance", [0.96, 0.19, 0.081], 0.08, 0.27, undefined, power * 4.7),
  };
}
