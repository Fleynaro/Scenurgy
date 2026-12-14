import { vehicleFinishes } from "../fabrication/finishes";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { BusParameters } from "./parameters";
import { key } from "./parameters";

/** Paint roles are swappable while substance identities remain fixed.
 * A mirror reflects the stage, it is not a transmissive passenger window. */
export const substance = {
  body: "Metal",
  accent: "Metal",
  stripe: "Vinyl",
  roof: "Metal",
  chrome: "Metal",
  black: "Polymer",
  rubber: "Rubber",
  tyre: "Rubber",
  rim: "Metal",
  steel: "Metal",
  disc: "Metal",
  gunmetal: "Metal",
  frame: "Metal",
  glass: "Glass",
  mirror: "Glass",
  head: "Lens",
  red: "Lens",
  amber: "Lens",
  display: "Polymer",
  ink: "Lens",
  seat: "Fabric",
  fabric: "Fabric",
  trim: "Polymer",
  rail: "Metal",
  floor: "Vinyl",
  ceiling: "Polymer",
  dash: "Polymer",
  curtain: "Fabric",
  timber: "Wood",
} as const;
export type Paint = keyof typeof substance;
/** @param role - Stable swatch key. @returns Pinned catalog value. */
export const finishID = (role: Paint) => key("finish-" + role);
/** @param p - Admitted tint expressed in percent. @returns Visible fraction. */
export const transmission = (p: BusParameters) => 1 - p.tint / 100;

/** @param p - Canonical paint, light and weathering controls.
 * @returns Independent PBR coefficients by role. Dust is a dry umber veil
 * blended channel by channel in packed showroom sRGB. It breaks up specular
 * reflections on low hardware first. Panel wear is a separate metre-scale
 * projection evaluated by the workbench shader, independent of triangle IDs. */
export function palette(p: BusParameters): Record<string, GalleryFinish> {
  const dirt = p.dirt / 100,
    wear = p.wear / 100;
  const [roughness, metallic, clearFinish] = (
    {
      gloss: [0.23, 0.13, 0.96],
      metallic: [0.26, 0.47, 0.84],
      satin: [0.47, 0.23, 0.24],
      matte: [0.78, 0.04, 0],
    } as const
  )[p.finish];
  /** @param rgb - Base colour. @param amount - Dust coverage from zero to one.
   * @returns One rounded, bounded integer per channel. */
  function dusty(rgb: number, amount: number) {
    let result = 0;
    for (const shift of [0, 8, 16])
      result |=
        Math.round(
          ((rgb >>> shift) & 255) * (1 - amount) + ((0x896d54 >>> shift) & 255) * amount,
        ) << shift;
    return result;
  }
  /** @param rgb - Paint. @param low - Underbody hardware sees more spray.
   * @returns A progressively dulled coating. */
  const coat = (rgb: number, low = false) => ({
    rgb: dusty(rgb, dirt * (low ? 0.65 : 0.33)),
    roughness: Math.min(1, roughness + wear * 0.18 + dirt * 0.12),
    metallic,
    clearFinish: clearFinish * (1 - dirt * 0.8),
    weathering: wear,
    weatheringScale: 3 / p.scale,
  });
  /** @param rgb - Uncoated metal. @param polish - Microfacet roughness.
   * @returns A conductive hardware finish. */
  const metal = (rgb: number, polish = 0.32) => ({
    rgb: dusty(rgb, dirt * 0.32),
    roughness: polish + dirt * 0.22,
    metallic: 0.71,
    clearFinish: 0.65,
  });
  /** @param rgb - Non-conductive material. @param rough - Matte by default.
   * @returns A dielectric without clear coat. */
  const matte = (rgb: number, rough = 0.82) => ({ rgb, roughness: rough });
  const bulb = { warm: 0xffd294, ice: 0xa6e2ff, neutral: 0xfaffff }[p.lightTemperature];
  /** @param on - Lit diffuser. @param off - Unlit lens. @returns A coloured lens with optional emission. */
  const lamp = (on: number, off: number) => ({
    ...matte(p.powered ? on : off, 0.2),
    emission: p.powered ? 0.86 : 0,
  });
  const roles: Record<Paint, GalleryFinish> = {
    body: coat(p.bodyPaint),
    accent: coat(p.accentPaint),
    stripe: coat(p.stripePaint),
    roof: coat(p.roofPaint),
    chrome: metal(0xe4e8ec, 0.16),
    steel: metal(0x9ea6aa),
    disc: metal(0x737881, 0.41),
    gunmetal: metal(0x343a40, 0.46),
    frame: coat(0x343843, true),
    rubber: matte(dusty(0x13161b, dirt * 0.5)),
    tyre: matte(dusty(0x26292b, dirt * 0.6)),
    black: matte(0x14191d, 0.34),
    rim: metal(p.rimPaint, 0.31),
    glass: {
      rgb: p.glassPaint,
      roughness: 0.12,
      metallic: 0.12,
      opacity: 1 - transmission(p),
      clearFinish: 0.86,
    },
    mirror: metal(0xb5c7d8, 0.14),
    head: lamp(bulb, 0x9fafbb),
    red: lamp(0xff2820, 0x9d0916),
    amber: lamp(0xff8e14, 0xc56014),
    display: matte(0x0a1115, 0.36),
    ink: lamp(0xffad29, 0x844312),
    seat: matte(p.seatPaint),
    fabric: matte(p.fabricPaint),
    rail: coat(p.railPaint),
    trim: matte(p.trimPaint, 0.55),
    ceiling: matte(p.ceilingPaint),
    dash: matte(0x282d33, 0.61),
    curtain: matte(p.curtainPaint),
    floor: matte(p.floorPaint, 0.63),
    timber: matte(0xb58352, 0.52),
  };
  return vehicleFinishes<Paint>(finishID, roles, (role) => substance[role], {
    body: "enamel",
    accent: "enamel",
    roof: "enamel",
    rail: "enamel",
    frame: "enamel",
    mirror: "smooth",
    display: "smooth",
  });
}
