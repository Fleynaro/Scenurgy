import { parseSymbol } from "@scenurgy/contracts";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { finishes, type Finish } from "./draft";
import { resolvedCladding } from "./facade";
import type { House } from "./parameters";

/** @param id - Private vocabulary name. @returns Public pack-qualified reference. */
export const key = (id: string) => parseSymbol("houses:" + id, "/houses/symbol");
/** @param finish - Fabrication role. @returns An appearance key, independent of substrate. */
export const paint = (finish: Finish) => key("finish." + finish);

/** @param p - Material selection. @returns The substrate of each surface before finish or wear. */
export function substances(p: House): Record<Finish, string> {
  const wall = resolvedCladding(p);
  const frame = Math.max(p.modern, p.scifi, p.industrial) > 0.45 ? "metal" : "wood";
  return {
    wall,
    mortar: wall,
    wood: "wood",
    beam: "wood",
    stone: "stone",
    trim: frame,
    glass: "glass",
    metal: "metal",
    roof: frame === "metal" || p.roof === "flat" ? "metal" : "ceramic",
    dark: "metal",
    light: "diffuser",
    accent: frame,
    worn: "weatheredStock",
    plaster: "plaster",
    floor: "wood",
    tile: "ceramic",
    rail: "metal",
    panel: "metal",
    brick: "brick",
  };
}

/** @param a - Initial sRGB8. @param b - Target sRGB8. @param f - Fraction in [0,1].
 * @returns Per-channel interpolation in artist swatch space. The viewer linearizes once. */
function tint(a: number, b: number, f: number): number {
  let rgb = 0;
  for (const shift of [0, 8, 16]) {
    const x = (a >>> shift) & 255,
      y = (b >>> shift) & 255;
    rgb |= Math.round(x + f * (y - x)) << shift;
  }
  return rgb;
}

/** @param p - Independent influences on a common set of architectural roles.
 * @returns Stable inspection swatches. Each style row is wall, roof, trim, frame and
 * accent respectively. Blending the same weights for all five roles keeps the palette
 * coordinated. The explicit paint switch replaces only the colour contribution. */
export function palette(p: House): Readonly<Record<string, GalleryFinish>> {
  const rows = [
    [p.alpine, 0xd39250, 0x603d36, 0xf6ddb5, 0x62381e, 0x41604e],
    [p.russian, 0x298475, 0x504d46, 0xfff5db, 0x503e2e, 0xe6ddbe],
    [p.medieval, 0xb49c7b, 0x634637, 0xd9c6a0, 0x41291c, 0x72422a],
    [p.gothic, 0x9b9891, 0x343e4f, 0xe2d7c8, 0x382c32, 0x712e3d],
    [p.mediterranean, 0xedbe80, 0xa6452d, 0xffedce, 0x703824, 0x39736c],
    [p.classical, 0xede0c8, 0x505a5c, 0xfffae9, 0x604735, 0x36614d],
    [p.japanese, 0xf2e9d7, 0x3b4347, 0xceb89a, 0x46271e, 0x9c372a],
    [p.industrial, 0x99553c, 0x404448, 0x302f32, 0x523a31, 0xc88938],
    [p.modern, 0xf0ebdf, 0x363d42, 0xfeffff, 0x885836, 0xc08655],
    [p.scifi, 0xb2c5cf, 0x27303d, 0xdce8ec, 0x3d5056, 0x31ddf6],
  ] as const;
  const mass = rows.reduce((sum, [weight]) => sum + weight, 0);
  /** @param column - Role index. @param neutral - Base stock. @param custom - Authored override.
   * @returns Weighted average, keeping enough neutral contribution for a single small influence. */
  function mix(column: 1 | 2 | 3 | 4 | 5, neutral: number, custom: number) {
    if (p.customColours) return custom;
    let total = Math.max(0, 1 - mass),
      colour = neutral;
    for (const row of rows) {
      if (!row[0]) continue;
      total += row[0];
      colour = tint(colour, row[column], row[0] / total);
    }
    return colour;
  }
  const wall = mix(1, 0xe5dac3, p.wallColour),
    roof = mix(2, 0x704339, p.roofColour);
  const trim = mix(3, 0xf4efdf, p.trimColour),
    beam = mix(4, 0x523324, p.beamColour);
  const accent = mix(5, 0x42685b, p.accentColour),
    age = p.abandonment;
  const current = (1 - age) ** 3;
  const swatches: Record<Finish, GalleryFinish> = {
    wall: { rgb: wall, roughness: 0.79, metallic: resolvedCladding(p) === "metal" ? 0.27 : 0 },
    mortar: { rgb: tint(wall, 0x241f1a, 0.18), roughness: 0.94 },
    wood: { rgb: tint(0xb77443, beam, 0.22), roughness: 0.61 },
    beam: { rgb: beam, roughness: 0.57 },
    stone: { rgb: tint(0x93877b, trim, 0.16), roughness: 0.95 },
    trim: { rgb: trim, roughness: 0.49 },
    glass: {
      rgb: tint(0x36536b, 0x287f97, p.scifi),
      roughness: 0.13 + 0.35 * age,
      opacity: 0.67 + 0.22 * age,
      metallic: 0.09,
      clearFinish: 0.48 * current,
    },
    metal: { rgb: 0x616769, roughness: 0.4, metallic: 0.61 },
    roof: { rgb: roof, roughness: 0.65, metallic: 0.21 * p.modern },
    dark: { rgb: 0x24272d, roughness: 0.37, metallic: 0.33 },
    light: {
      rgb: tint(0xffe6bd, 0x6aefff, p.scifi),
      roughness: 0.35,
      emission: current * (0.06 + p.scifi * 0.85),
    },
    accent: { rgb: accent, roughness: 0.46, emission: p.scifi * current * 0.38 },
    worn: { rgb: 0x61513b, roughness: 0.97 },
    plaster: { rgb: 0xe8ddc8, roughness: 0.89 },
    floor: { rgb: 0xb79068, roughness: 0.63 },
    tile: { rgb: tint(0xa99b8a, wall, 0.23), roughness: 0.66 },
    rail: { rgb: 0x3f4145, roughness: 0.4, metallic: 0.54 },
    panel: { rgb: tint(beam, 0x373b3c, 0.37), roughness: 0.54 },
    brick: { rgb: 0x9a5940, roughness: 0.84 },
  };
  return Object.fromEntries(
    finishes.map((role) => {
      const swatch = swatches[role];
      // A weathered house loses chroma and gloss before it loses whole panes.
      // A squared age factor lets the exposed substrate dominate only near ruin.
      const patina = tint(0x918577, 0x4a473a, age);
      return [
        paint(role),
        {
          ...swatch,
          rgb: tint(swatch.rgb, patina, age * 0.64),
          roughness: tintRoughness(swatch.roughness, age),
          weathering: Math.min(1, 0.075 + age * 0.92),
          weatheringScale: role === "wall" || role === "mortar" ? 2.8 : 5,
        },
      ];
    }),
  );
}
/** @param roughness - Original microfacet roughness. @param age - Abandonment.
 * @returns Interpolation towards a matte oxidised finish, bounded by 1. */
function tintRoughness(roughness: number, age: number) {
  return roughness + (0.96 - roughness) * age * 0.82;
}
