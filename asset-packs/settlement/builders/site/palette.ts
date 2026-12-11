import type { SiteStyle } from "../../site/model";
import { mix, noise, type Swatch } from "./stream";

/** Physical stock colours shared by architecture, joinery and equipment. */
export interface Palette {
  readonly render: Swatch;
  readonly wood: Swatch;
  readonly cut: Swatch;
  readonly stone: Swatch;
  readonly roof: Swatch;
  readonly roofEdge: Swatch;
  readonly glass: Swatch;
  readonly metal: Swatch;
  readonly cloth: Swatch;
  readonly accent: Swatch;
}
/** @param hue - Degrees, wrapped. @param sat - Saturation. @param lit - Lightness. @returns Packed sRGB. */
function hsl(hue: number, sat: number, lit: number): Swatch {
  const h = (((hue % 360) + 360) % 360) / 360;
  const k = (n: number) => (n + 12 * h) % 12;
  const c = (n: number) =>
    Math.round(
      255 * (lit - sat * Math.min(lit, 1 - lit) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))),
    );
  return (c(0) << 16) | (c(8) << 8) | c(4);
}
/** @param style - Independent era, finish richness and colour family.
 * @param seed - Asset-specific subseed. @returns Cohesive finishes shared across joined pieces. */
export function sitePalette(style: SiteStyle, seed: number): Palette {
  const v = noise(seed, 17, 3),
    period = style.period,
    rich = style.richness;
  const colour = hsl(style.hue + (v - 0.5) * 27, 0.36 + rich * 0.2, 0.41 + v * 0.055);
  const roof = mix(period < 0.36 ? 0x92583f : 0x637581, colour, 0.33 + 0.49 * rich);
  return {
    render: mix(
      mix(0xf1d6a7, 0xbfa985, v * 0.43),
      period > 0.68 ? 0xd2e0da : 0xece6d2,
      period * 0.88,
    ),
    wood: mix(0x523b30, 0x795b3c, v * 0.65),
    cut: mix(0x9c6b41, 0xdab681, rich * 0.56),
    stone: mix(0x747b76, 0xb5ac98, v * 0.75),
    roof,
    roofEdge: mix(roof, 0x3d4242, 0.36),
    glass: mix(0x335953, 0x7b9ca2, period + rich * 0.15),
    metal: mix(0x515b58, 0x9da8a7, period * 0.65 + rich * 0.15),
    cloth: mix(colour, 0xd09960, 0.16),
    accent: period > 0.67 ? mix(colour, 0x7ce9dc, 0.68) : mix(colour, 0xc39a51, 0.63),
  };
}
