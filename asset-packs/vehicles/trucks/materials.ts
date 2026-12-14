import { vehicleFinishes } from "../fabrication/finishes";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { TruckParameters } from "./parameters";
import { key } from "./parameters";

/** Substance identity outlives tinting, grime and user paint changes.
 * Opaque glass mirrors and transparent glazing deliberately differ in optics. */
export const substance = {
  cab: "Metal",
  body: "Metal",
  trailer: "Metal",
  second: "Metal",
  frame: "Metal",
  gear: "Metal",
  accent: "Metal",
  chrome: "Metal",
  black: "Polymer",
  gunmetal: "Metal",
  rubber: "Rubber",
  tyre: "Rubber",
  plastic: "Polymer",
  void: "Polymer",
  rim: "Metal",
  disc: "Metal",
  glass: "Glass",
  seat: "Fabric",
  dash: "Polymer",
  mirror: "Glass",
  white: "Metal",
  head: "Lens",
  red: "Lens",
  amber: "Lens",
  blue: "Lens",
  wood: "Wood",
  bark: "Wood",
  bulk: "Mineral",
  cargo: "Metal",
  canvas: "Fabric",
  mud: "Soil",
  steel: "Metal",
  rubble: "Mineral",
  kraft: "Paper",
  strap: "Fabric",
} as const;
export type Paint = keyof typeof substance;
/** @param role - Stable swatch key. @returns Pinned catalog value. */
export const finishID = (role: Paint) => key("finish-" + role);
/** @param p - Admitted tint expressed in percent. @returns Visible fraction. */
export const transmission = (p: TruckParameters) => 1 - p.tint / 100;

/** @param p - Canonical paint, light and weathering controls.
 * @returns Independent PBR coefficients by role. Dust is a dry umber veil
 * blended channel by channel in packed showroom sRGB. It breaks up specular
 * reflections on low hardware first. Panel wear is a separate metre-scale
 * projection evaluated by the workbench shader, independent of triangle IDs. */
export function palette(p: TruckParameters): Record<string, GalleryFinish> {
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
    cab: coat(p.cabPaint),
    body: coat(p.bodyPaint),
    trailer: coat(p.trailerPaint),
    second: coat(p.secondPaint),
    frame: coat(p.framePaint, true),
    gear: coat(p.gearPaint, true),
    accent: coat(p.accentPaint),
    chrome: metal(0xe4e8ec, 0.16),
    steel: metal(0x9ea6aa),
    gunmetal: metal(0x353a41, 0.46),
    disc: metal(0x717982, 0.41),
    rim: {
      satin: metal(0xb5b9bc, 0.43),
      polished: metal(0xe1e4e7, 0.18),
      black: metal(0x303237, 0.38),
      painted: coat(p.rimPaint, true),
    }[p.rimFinish],
    rubber: matte(dusty(0x15171b, dirt * 0.5)),
    tyre: matte(dusty(0x292b2c, dirt * 0.6)),
    black: matte(0x181c20, 0.36),
    plastic: matte(0x32373b, 0.58),
    void: matte(0x090b0e),
    glass: {
      rgb: p.glassPaint,
      roughness: 0.14,
      metallic: 0.16,
      opacity: 1 - transmission(p),
      clearFinish: 0.92,
    },
    mirror: metal(0xb5c7d8, 0.13),
    dash: matte(0x252a30, 0.64),
    seat: matte(p.seatPaint),
    white: coat(0xedeeea),
    head: lamp(bulb, 0x9fafbb),
    red: lamp(0xff2820, 0x9d0916),
    amber: lamp(0xff8e14, 0xc56014),
    blue: lamp(0x1778fe, 0x145ab6),
    wood: matte(0xc69056),
    bark: matte(0x64452d),
    bulk: matte(0xa48960),
    cargo: coat(p.freightPaint),
    canvas: matte(dusty(p.canvasPaint, dirt * 0.34)),
    mud: matte(0x695342),
    rubble: matte(0x69675f),
    kraft: matte(0xc69c66),
    strap: matte(0xe87518),
  };
  return vehicleFinishes<Paint>(finishID, roles, (role) => substance[role], {
    cab: "enamel",
    body: "enamel",
    trailer: "enamel",
    second: "enamel",
    frame: "enamel",
    gear: "enamel",
    accent: "enamel",
    cargo: "enamel",
    white: "enamel",
    rim: p.rimFinish === "painted" ? "enamel" : "metal",
    mirror: "smooth",
    void: "smooth",
  });
}
