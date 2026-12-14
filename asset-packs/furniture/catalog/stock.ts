import { parseSymbol, parseLocalId, type Vec3 } from "@scenurgy/contracts";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Studio } from "./dials";

/** XYZ in a right-handed workshop. Metres, +Y up and +Z toward the user. */
export type V = Vec3;
/** Only these three profiles may be prepared or materialised. */
export type Lod = 0 | 1 | 2;
/** @param name - Unqualified pack vocabulary. @returns A checked pack symbol. */
export const key = (name: string) => parseSymbol("furniture:" + name, "/furniture");
/** @param id - Dotted role and occurrence. @returns A stable recipe-local address. */
export const local = (id: string) => parseLocalId(id, "/furniture/part");

// Keep the old builder import surface; browser forms can import only dials.
export { dial, count, tint, studio, hardware, turning, textile } from "./dials";
export type { Dials, Inputs, Studio } from "./dials";
/** An appearance changes independently of a physical substrate. */
export const substrates = {
  wood: "timber",
  inset: "timber",
  fabric: "textile",
  trim: "textile",
  metal: "metal",
  glass: "glass",
  mirror: "glass",
} as const;
/** Surface batches share this key, never part IDs. */
export type Stock = keyof typeof substrates;
/** @param p - Complete recipe. @param level - Existing textile simplification; stock pitch stays physically constant.
 * @returns Gallery microfacet swatches, indexed by the permanent appearance symbol.
 * Panel glass transmits, silver-backed mirrors are opaque. Mirrors use a static
 * studio highlight here; they do not allocate a planar reflection pass. */
export function palette(p: Studio, level: Lod): Record<string, GalleryFinish> {
  const weave = { kind: "weave", strength: level === 2 ? 0 : p.texture } as const;
  const coating = {
    roughness: 0.81 - 0.59 * p.polish,
    clearFinish: 0.55 * p.polish,
    // Contrast is an authored property of the veneer, not a second
    // resolution switch. The renderer filters grain by projected footprint.
    stockStrength: p.texture,
    weathering: p.wear,
  };
  return {
    // Prefer vertical fibres on the supporting frame and lengthwise
    // grain on inset boards. Horizontal tabletops keep the same XZ chart.
    [key("finish.wood")]: { ...coating, stock: "upright", rgb: p.wood },
    [key("finish.inset")]: { ...coating, stock: "timber", rgb: p.inset },
    [key("finish.fabric")]: {
      rgb: p.fabric ?? 0x38555d,
      roughness: 0.86,
      detail: weave,
      weathering: p.wear,
    },
    [key("finish.trim")]: {
      rgb: p.trim ?? 0xe8d4ae,
      roughness: 0.8,
      detail: weave,
      weathering: p.wear,
    },
    [key("finish.metal")]: {
      rgb: p.metal ?? 0xb48844,
      stock: "metal",
      metallic: 0.84,
      roughness: 0.22 + 0.39 * p.wear,
      weathering: p.wear,
    },
    [key("finish.glass")]: {
      stock: "glass",
      rgb: p.glass ?? 0xa2d8dd,
      roughness: 0.12,
      opacity: 0.22,
    },
    [key("finish.mirror")]: {
      rgb: p.glass ?? 0xaac4dc,
      roughness: 0.18,
      metallic: 0.68,
      clearFinish: 0.9,
    },
  };
}
/** Named stock samples: geometry still comes entirely from physical controls. */
export const walnut = { wood: 0x60342a, inset: 0x91503b, polish: 0.78, wear: 0.05 };
export const ash = { wood: 0xd1ac7c, inset: 0xf6deb3, polish: 0.18, wear: 0.04 };
export const ebony = { wood: 0x28262b, inset: 0x4f4241, polish: 0.64, wear: 0.07 };
export const oak = { wood: 0x976640, inset: 0xae804c, polish: 0.14, wear: 0.58 };
