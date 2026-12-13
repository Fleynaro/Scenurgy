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
  | "brass"
  | "slate"
  | "visor"
  | "amber"
  | "reed"
  | "beacon"
  | "roof";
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
      const panelKey = sample(1729, bay >> 1, level >> 1);
      const paint = sample(1354, bay, level);
      const opening =
        glass &&
        Math.abs(a - 0.5) < c.windowWidth * (reed ? 0.003 : 0.005) &&
        Math.abs(b - 0.5) < c.windowHeight * (reed ? 0.006 : 0.005) &&
        (reed || level % 8 !== 0) &&
        bay % 8 !== 7;
      const splice = a < 0.0625 || b < 0.0625;
      const rib = (a < 0.18 && bay % 4 === 0) || (b < 0.25 && level % 8 === 0);
      const service = panelKey < 0.11 && Math.floor(b * 11) % 2 === 0 && !glass;
      const metal =
        (splice ? 0.74 : rib ? 0.84 : service ? 0.74 : 1) *
        (194 + 25 * panelKey + 18 * paint + 8 * sample(751, x, y));
      const dye = opening ? 24 + 59 * paint : metal;
      rgba[i] = Math.min(255, dye);
      rgba[i + 1] = Math.min(255, dye + (opening ? 11 : 0));
      rgba[i + 2] = Math.min(255, dye + (opening ? 20 : 0));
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
 * @returns At most three shared texture buffers and eleven rigid opaque draws.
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
    armour: paint("anodised", [0.69, 0.666, 0.62], 0.49, 0.46, plate),
    pale: paint("porcelain", [0.898, 0.872, 0.819], 0.29, 0.44, plate),
    roof: paint("titanium", [0.725, 0.75, 0.78], 0.62, 0.51, plate),
    steel: paint("steel", [0.51, 0.53, 0.535], 0.59, 0.43, plate),
    strut: paint("trim", [0.787, 0.761, 0.689], 0.63, 0.54 - 0.28 * gloss, plate),
    brass: paint("bronze", [0.74, 0.55, 0.32], 0.67, 0.57 - 0.23 * gloss, plate),
    slate: paint("thermal", [0.225, 0.241, 0.263], 0.36, 0.51, plate),
    visor: paint("office.cold", [0.623, 0.706, 0.795], 0.42, 0.369, windows, power * 4.7),
    amber: paint("office.warm", [0.827, 0.738, 0.627], 0.38, 0.378, windows, power * 4.8),
    reed: paint("office.sash", [0.719, 0.758, 0.797], 0.41, 0.37, flutes, power * 3.8),
    beacon: paint("clearance", [0.96, 0.19, 0.081], 0.08, 0.27, undefined, power * 4.7),
  };
}
