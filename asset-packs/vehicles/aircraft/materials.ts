import { vehicleFinishes } from "../fabrication/finishes";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { key, type AircraftParameters } from "./parameters";
import { substance, type Paint } from "./surface";

/** @param role - Stable surface token. @returns A palette-independent appearance. */
export const finishID = (role: Paint) => key("finish-" + role);
/** @param p - Physical skin selection. @param role - Surface to resolve.
 * @returns Stock independent of RGB, opacity or lamp intensity. */
export function stock(p: AircraftParameters, role: Paint) {
  const original = substance[role];
  if (original !== "Alloy" || role === "metal" || role === "engine") return original;
  return p.finish === "canvas" ? "Fabric" : p.finish === "composite" ? "Composite" : "Alloy";
}
/** @param a - First packed sRGB. @param b - Second packed sRGB.
 * @param t - Share of second pigment. @returns Interpolated artist swatch.
 * Interpolate before the inspector's sRGB decode so that neighbouring
 * decorative bands have equal channel steps in the colour picker. */
function mix(a: number, b: number, t: number) {
  let rgb = 0;
  for (const shift of [16, 8, 0])
    rgb |= Math.round(((a >>> shift) & 255) * (1 - t) + ((b >>> shift) & 255) * t) << shift;
  return rgb;
}
/** @param p - Resolved appearance. @returns Worker-only inspector PBR finishes.
 * Roughness and metallic response are artist targets. The leading edge
 * retains bare-metal highlights even on a fabric-covered biplane. */
export function palette(p: AircraftParameters): Record<string, GalleryFinish> {
  const grime = p.dirt / 100,
    wear = p.wear / 100;
  const [roughness, metallic, gloss] = (
    {
      enamel: [0.28, 0.08, 0.85],
      polished: [0.2, 0.8, 0.63],
      composite: [0.32, 0.03, 0.66],
      canvas: [0.81, 0, 0.03],
      satin: [0.49, 0.14, 0.4],
    } as const
  )[p.finish];
  // Restrained colour and reflection shifts leave the configured hue dominant.
  // Keep a distinct physical stock for the finish even when era is overridden.
  const age = { modern: 0, pioneer: 0.1, classic: 0.05, future: -0.03 }[p.era];
  /** @param rgb - Clean finish. @param exposure - Splash bias. @returns Weathered topcoat. */
  const coat = (rgb: number, exposure = 0.3) => ({
    rgb: mix(rgb, 0x80684e, grime * exposure),
    metallic: Math.min(1, metallic + p.futurism * 0.0016),
    roughness: Math.min(1, roughness + age + grime * 0.18 + wear * 0.14),
    clearFinish: Math.min(1, gloss + p.futurism * 0.002) * (1 - grime * 0.7),
    weathering: wear,
    weatheringScale: Math.min(25, (p.grain * 0.04) / p.width),
  });
  /** @param rgb - Base sRGB. @param roughness - Visible reflection spread.
   * @param metallic - Conductor fraction. @returns Unpainted stock. */
  const plain = (rgb: number, roughness = 0.76, metallic = 0) => ({ rgb, roughness, metallic });
  /** @param rgb - Lit lens. @returns A dark lens when the bus is off. */
  const lamp = (rgb: number) => ({
    ...plain(p.powered ? rgb : mix(rgb, 0x222326, 0.55), 0.15),
    emission: p.powered ? p.lumens * 0.014 : 0,
  });
  const roles: Record<Paint, GalleryFinish> = {
    skin: coat(p.skinPaint),
    belly: coat(p.bellyPaint, 0.62),
    tail: coat(p.tailPaint),
    wing: coat(p.wingPaint),
    engine: coat(p.enginePaint, 0.46),
    stripe: coat(p.stripePaint),
    accent: coat(p.accentPaint),
    fade1: coat(mix(p.skinPaint, p.accentPaint, 0.25)),
    fade2: coat(mix(p.skinPaint, p.accentPaint, 0.5)),
    fade3: coat(mix(p.skinPaint, p.accentPaint, 0.75)),
    metal: plain(0x9099a4, 0.37, 0.72),
    chrome: plain(0xd5dbe3, 0.17, 0.84),
    dark: plain(0x18212b, 0.43, 0.09),
    prop: plain(p.propPaint, 0.38, 0.17),
    seat: plain(p.seatPaint),
    liner: plain(p.linerPaint, 0.63),
    cargo: plain(p.cargoPaint),
    rubber: plain(mix(0x15191e, 0x766c5c, grime * 0.43), 0.85),
    glass: { ...plain(p.glassPaint, 0.12, 0.11), opacity: p.tint / 100, clearFinish: 0.96 },
    seam: plain(0x505962, 0.72),
    red: lamp(0xff2015),
    green: lamp(0x15ffa4),
    light: lamp(p.era === "pioneer" || p.era === "classic" ? 0xffdba1 : 0xf2faff),
  };
  // Bare edge metal does not follow skin paint. Canvas and composite
  // come from stock(), so they remain cloth and resin on every livery band.
  const panel = (role: Paint) => {
    const material = stock(p, role);
    return material === "Alloy" && role !== "metal" && p.finish !== "polished"
      ? "enamel"
      : material;
  };
  return vehicleFinishes<Paint>(finishID, roles, panel, {});
}
