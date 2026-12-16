import type { GalleryMesh } from "@scenurgy/asset-sdk";
type Style = Pick<
  GalleryMesh,
  | "color"
  | "material"
  | "metallic"
  | "roughness"
  | "weathering"
  | "weatheringScale"
  | "stock"
  | "emission"
  | "opacity"
  | "clearFinish"
>;
export type Params = { hull: number; accent: number; wear: number; power: number; length: number };
export const standard: Params = {
  hull: 0xc2c2b4,
  accent: 0x945640,
  wear: 0.37,
  power: 0.73,
  length: 300,
};
/** Material assignment never uses an authored albedo, normal map, UV or baked lighting.
 * Small warm variation is assigned per welded plate, not per triangle or camera. */
export function palette(p: Params) {
  function coat(
    id: string,
    rgb: number,
    m: number,
    r: number,
    stock?: GalleryMesh["stock"],
    emission?: number,
  ): Style {
    return {
      material: "ef76." + id,
      color: [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255],
      metallic: m,
      roughness: r,
      ...(stock ? { stock, weathering: p.wear, weatheringScale: 28 } : {}),
      ...(emission ? { emission } : {}),
    };
  }
  return {
    shell: coat("body", p.hull, 0.26, 0.59, "enamel"),
    plate: coat("plate", 0xa4a59d, 0.33, 0.62, "enamel"),
    trim: coat("sand", 0xb9ad99, 0.33, 0.56, "enamel"),
    accent: coat("ochre", p.accent, 0.21, 0.59, "enamel"),
    conduit: coat("conduit", 0x777974, 0.57, 0.61, "metal"),
    collar: coat("collar", 0x54565a, 0.52, 0.53, "metal"),
    cavity: coat("recess", 0x182127, 0.13, 0.7, "metal"),
    glass: coat("illumination", 0x83ceea, 0.15, 0.26, undefined, 1.1),
    shield: {
      ...coat("membrane", 0x699acb, 0.1, 0.29, undefined, 0.6),
      opacity: 0.43,
      clearFinish: 0.56,
    },
    light: coat("engine", p.power > 0 ? 0x6ec8ff : 0x28303a, 0.19, 0.29, undefined, p.power * 4),
  };
}
export type Tone = keyof ReturnType<typeof palette>;
