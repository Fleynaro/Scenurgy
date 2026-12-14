import { vehicleFinishes } from "../fabrication/finishes";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { CarParameters } from "./parameters";
import { key } from "./parameters";

// Substance is independent of paint. A wheel can match the roof colour and
// still have a conductive alloy surface. Only passenger glazing passes light.
export const substance = {
  body: "Metal",
  accent: "Metal",
  roof: "Metal",
  trim: "Metal",
  chrome: "Metal",
  black: "Polymer",
  gunmetal: "Metal",
  rubber: "Rubber",
  tyre: "Rubber",
  plastic: "Polymer",
  void: "Polymer",
  rim: "Metal",
  disc: "Metal",
  brake: "Metal",
  glass: "Glass",
  seat: "Leather",
  dash: "Polymer",
  mirror: "Glass",
  white: "Metal",
  head: "Lens",
  red: "Lens",
  amber: "Lens",
  fog: "Lens",
  reflector: "Metal",
  lens: "Lens",
  carbon: "Composite",
} as const;
/** A finite shader vocabulary keeps editable RGB values out of the catalogue lock. */
export type Paint = keyof typeof substance;
/** @param role - Finish shared by one or more draws. @returns Stable appearance key. */
export const finishID = (role: Paint) => key("finish-" + role);
/** @param p - Validated material controls. @returns Transmitted fraction through one pane. */
export const transmission = (p: CarParameters) => 1 - p.tint / 100;
/** @param p - Sealed appearance parameters. @returns Fresh render coefficients for this instance.
 * Roughness and metallic are artistic sRGB showroom choices. Coated steel
 * reflects less like a bare metal than a polished reflector does. */
export function palette(p: CarParameters): Record<string, GalleryFinish> {
  const [roughness, metallic] = (
    {
      gloss: [0.21, 0.14],
      metallic: [0.25, 0.39],
      satin: [0.44, 0.22],
      matte: [0.75, 0.04],
    } as const
  )[p.finish];
  const coat = (rgb: number) => ({
    rgb,
    roughness,
    metallic,
    clearFinish: { gloss: 1, metallic: 0.83, satin: 0.29, matte: 0 }[p.finish],
  });
  const metal = (rgb: number, polish = 0.27) => ({
    rgb,
    roughness: polish,
    metallic: 0.68,
    clearFinish: 0.72,
  });
  const poly = (rgb: number, rough = 0.57) => ({ rgb, roughness: rough });
  const head = { daylight: 0xf6fcff, ice: 0xb1eaff, halogen: 0xffdda4, amber: 0xffae39 }[
    p.temperature
  ];
  const rim = {
    alloy: 0xc3c7cb,
    graphite: 0x515459,
    black: 0x24252b,
    bronze: 0xb4814a,
    white: 0xf1eee3,
    contrast: p.secondary,
  }[p.rimFinish];
  const bright = { chrome: 0xdfe5e9, smoke: 0x70767c, black: 0x191c20, contrast: p.secondary }[
    p.trim
  ];
  // Lamps retain tinted reflectors with power removed. Obscured lenses remain
  // opaque in the optical query, unlike a tinted passenger compartment.
  const lamp = (on: number, off: number, power: number) => ({
    ...poly(p.powered ? on : off, 0.2),
    emission: p.powered ? power : 0,
  });
  const shades: Record<Paint, GalleryFinish> = {
    body: coat(p.paint),
    accent: coat(p.secondary),
    roof: coat(
      p.livery === "blackout"
        ? 0x111418
        : p.livery === "roof" || p.livery === "rally"
          ? p.secondary
          : p.paint,
    ),
    trim: metal(bright),
    chrome: metal(0xdbe0e4, 0.2),
    black: poly(0x17191e, 0.25),
    gunmetal: metal(0x22252a, 0.48),
    rubber: poly(0x16181b, 0.87),
    tyre: poly(0x28292c, 0.83),
    plastic: poly(0x33363c),
    void: poly(0x090b0f, 0.89),
    rim: metal(rim, 0.29),
    disc: metal(0x898c8f, 0.46),
    brake: coat(p.caliperColor),
    glass: {
      rgb: 0x294158,
      metallic: 0.18,
      roughness: 0.15,
      clearFinish: 1,
      opacity: 1 - transmission(p),
    },
    seat: poly(
      { charcoal: 0x3b3b40, tan: 0xb47843, ivory: 0xe7d8bb, red: 0x9e2a27 }[p.interior],
      0.71,
    ),
    dash: poly(0x24272c, 0.69),
    mirror: metal(0x9cbdda, 0.13),
    white: poly(0xeaece8),
    head: lamp(head, 0x8d9ca8, 1.45),
    red: lamp(0xfb2021, 0xa00719, 0.87),
    amber: lamp(0xff9412, 0xc15a08, 0.53),
    fog: lamp(head, 0x76858c, 0.68),
    reflector: metal(0xb2bbc3, 0.18),
    lens: poly(0x172637, 0.18),
    carbon: metal(0x2d3036, 0.41),
  };
  return vehicleFinishes<Paint>(finishID, shades, (role) => substance[role], {
    body: "enamel",
    accent: "enamel",
    roof: "enamel",
    brake: "enamel",
    white: "enamel",
    mirror: "smooth",
    reflector: "smooth",
    void: "smooth",
  });
}
