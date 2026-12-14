import { vehicleFinishes } from "../fabrication/finishes";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { key, type MotorcycleParameters } from "./parameters";

// A blue rim and blue tank do not share a slot. Finishes and semantic
// substances are also independent: the same red can coat polymer and alloy.
export const substance = {
  body: "Metal",
  panel: "Polymer",
  accent: "Metal",
  frame: "Metal",
  rim: "Metal",
  coil: "Metal",
  caliper: "Metal",
  trim: "Metal",
  fork: "Metal",
  alloy: "Metal",
  hub: "Metal",
  rotor: "Metal",
  black: "Polymer",
  rubber: "Rubber",
  tyre: "Rubber",
  ivory: "Rubber",
  saddle: "Leather",
  stitch: "Textile",
  glass: "Polycarbonate",
  mirror: "Glass",
  lamp: "Lens",
  red: "Lens",
  amber: "Lens",
  display: "Glass",
  plate: "Metal",
} as const;
/** A finite stock vocabulary, even when every paint colour is edited. */
export type Paint = keyof typeof substance;
/** @param role - Swatch local name. @returns Appearance address sealed by the package. */
export const finishID = (role: Paint) => key("finish-" + role);
/** @param p - Checked settings. @returns Transmitted intensity fraction, not a visibility assertion. */
export const transmission = (p: MotorcycleParameters) => 1 - p.tint / 100;
/** @param p - Checked finishes. @returns Independent inspection swatches.
 * Artistic coefficients roughly separate bare machined metal, coated
 * surfaces, soft compounds and lenses. No texture file, logo or HDR map. */
export function palette(p: MotorcycleParameters): Record<string, GalleryFinish> {
  const [roughness, metallic, clearFinish] = (
    {
      gloss: [0.21, 0.12, 1],
      metallic: [0.25, 0.42, 0.77],
      satin: [0.43, 0.19, 0.3],
      matte: [0.71, 0.08, 0.02],
    } as const
  )[p.finish];
  const coat = (rgb: number) => ({
    rgb,
    roughness,
    metallic,
    clearFinish,
    weathering: p.patina / 100,
    // Preserve the original metre-scale patina separately from paint grain.
    weatheringScale: 1,
  });
  const metal = (rgb: number, roughness = 0.26) => ({
    rgb,
    metallic: 0.68,
    roughness,
    clearFinish: 0.55,
  });
  const lamp = (rgb: number, multiplier: number) => ({
    rgb,
    emission: p.powered ? (p.glow * multiplier) / 100 : 0,
    roughness: 0.18,
  });
  const samples: Record<Paint, GalleryFinish> = {
    body: coat(p.paint),
    panel: { ...coat(p.paint), metallic: metallic / 2 },
    accent: coat(p.accent),
    frame: coat(p.framePaint),
    rim: metal(p.rimPaint, 0.33),
    coil: coat(p.coilPaint),
    caliper: coat(p.brakePaint),
    trim: metal(p.trimPaint, 0.17),
    fork: metal(p.forkPaint),
    alloy: metal(p.enginePaint, 0.41),
    hub: metal(0x383b41, 0.46),
    rotor: metal(0xbac0c6, 0.36),
    black: { rgb: 0x191d23, roughness: 0.42 },
    rubber: { rgb: 0x151618, roughness: 0.87 },
    tyre: { rgb: 0x292b30, roughness: 0.82 },
    ivory: { rgb: 0xf1e8d3, roughness: 0.73 },
    saddle: { rgb: p.seatPaint, roughness: 0.68 },
    stitch: { rgb: 0xa29b88, roughness: 0.87 },
    glass: { rgb: p.glassPaint, roughness: 0.16, opacity: 1 - transmission(p), clearFinish: 0.93 },
    mirror: metal(0xbddae3, 0.13),
    lamp: lamp(p.lightColour, 1),
    red: lamp(0xec1626, 0.7),
    amber: lamp(0xff8c1b, 0.4),
    display: lamp(0x68cbd4, 0.38),
    plate: { rgb: 0xede9d9, roughness: 0.54 },
  };
  return vehicleFinishes<Paint>(finishID, samples, (role) => substance[role], {
    body: "enamel",
    panel: "enamel",
    accent: "enamel",
    frame: "enamel",
    coil: "enamel",
    caliper: "enamel",
    plate: "enamel",
    mirror: "smooth",
  });
}
