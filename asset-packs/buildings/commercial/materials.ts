import { facing } from "../surface";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { finishes, type Finish } from "../houses/draft";
import { houses } from "../houses/symbols";
import { defaults, type Commercial } from "./parameters";

/** Each row gives a style's preferred cladding, then wall, roof, frame, panel,
 * accent and glass in packed sRGB8. The swatches are artistic choices. Pale
 * frames separate small dark window openings on masonry, while dark posts
 * divide large areas of brighter glass on metal façades. See README.md.
 * The order provides a stable tie break for equal substrate preferences. */
const schemes = [
  ["roman", "brick", 0xc4804a, 0x9e4e35, 0xffdaa5, 0x673e2e, 0x9a3821, 0x392f32],
  ["medieval", "plaster", 0xd6b68a, 0x703e32, 0x603a25, 0x483026, 0x55634b, 0x403a32],
  ["gothic", "stone", 0x988e85, 0x303b4f, 0xe1d5bb, 0x382e38, 0x80293e, 0x282e4a],
  ["neoclassical", "stone", 0xe8cca2, 0x456358, 0xfff3de, 0x505850, 0x967242, 0x354750],
  ["renaissance", "plaster", 0xf5debd, 0xb45333, 0xffffed, 0x245a69, 0x14817e, 0x325973],
  ["baroque", "stone", 0xe5d4b6, 0x445365, 0xfff7df, 0x393738, 0x836444, 0x3a4754],
  ["artNouveau", "stone", 0xe5cca8, 0x386565, 0xffedd1, 0x496958, 0x986038, 0x354b4b],
  ["artDeco", "stone", 0xc89f79, 0x253f45, 0xffe4b5, 0x234b49, 0xd59c46, 0x253944],
  ["oriental", "brick", 0x9e4b36, 0x3e635d, 0xfce5c6, 0x4c3833, 0x1b7262, 0x383441],
  ["japanese", "plaster", 0xf0e5cb, 0x343c48, 0x664732, 0x452d22, 0xa35431, 0x334242],
  ["industrial", "brick", 0x9d5037, 0x393c41, 0x332e30, 0x473734, 0xd18b37, 0x394b53],
  ["constructivism", "plaster", 0xf1ecde, 0x4f5359, 0x3b424d, 0x474746, 0xbc382c, 0x374451],
  ["streamline", "plaster", 0xffefd4, 0x4a716e, 0xfffbe9, 0x216672, 0xc15339, 0x294e65],
  ["brutalism", "concrete", 0xa39f93, 0x585858, 0x393b39, 0x524943, 0xb25124, 0x283842],
  ["modern", "concrete", 0xf2eee6, 0x464950, 0x353c45, 0x635047, 0xc08052, 0x194568],
  ["tropical", "plaster", 0xffefcb, 0x8e452d, 0xfff9e8, 0x903f2d, 0x168374, 0x216370],
  ["eco", "wood", 0xe4c294, 0x3e5146, 0xfaf5e9, 0x394945, 0x628444, 0x385962],
  ["highTech", "metal", 0x88aabb, 0x284561, 0xe9ffff, 0x2b4458, 0xf18635, 0x0a3756],
  ["parametric", "metal", 0xf2ece4, 0x62727b, 0xfdfdff, 0x667788, 0x96fff1, 0x18515e],
  ["scifi", "metal", 0xb5c8d7, 0x29344c, 0xf3f8ff, 0x283c53, 0x43e2fe, 0x136086],
] as const;

/** @param p - Complete admitted request.
 * @returns One physical substance per stock role. Automatic siding follows
 * the strongest style if it outweighs a half-strength neutral plaster vote.
 * An explicit choice always wins. Recessed courses use the wall stock too.
 * Sheet-metal roofs can have any finish, including a terracotta paint. */
export function substances(p: Commercial): Record<Finish, string> {
  let wall: Commercial["cladding"] = p.cladding;
  if (wall === "auto") {
    wall = "plaster";
    let strongest = 0.5;
    for (const [style, stock] of schemes) {
      if (p[style] > strongest) {
        strongest = p[style];
        wall = stock;
      }
    }
  }
  return {
    wall,
    mortar: wall,
    wood: "wood",
    beam: "wood",
    stone: "stone",
    trim: "metal",
    glass: "glass",
    metal: "metal",
    roof: "metal",
    dark: "metal",
    light: "diffuser",
    accent: "metal",
    worn: "weatheredStock",
    plaster: "plaster",
    floor: p.luxury > 0.56 ? "stone" : "ceramic",
    tile: "ceramic",
    rail: "metal",
    panel: "metal",
    brick: "brick",
  };
}

/** @param first - Source sRGB8. @param last - Target sRGB8. @param amount - Unit fraction.
 * @returns Per-channel paint interpolation. The viewer converts to linear light once. */
function tint(first: number, last: number, amount: number): number {
  let rgb = 0;
  for (const shift of [0, 8, 16]) {
    const a = (first >>> shift) & 255,
      b = (last >>> shift) & 255;
    rgb |= Math.round(a + (b - a) * amount) << shift;
  }
  return rgb;
}

/** @param p - Validated controls, independent of seed and level of detail.
 * @returns One descriptor per existing buildings finish symbol. Work scales only
 * with the number of styles and roles, including for a tall tower. */
export function palette(p: Commercial): Readonly<Record<string, GalleryFinish>> {
  const mass = schemes.reduce((sum, [style]) => sum + p[style], 0);
  /** @param index - Swatch column of each row.
   * @param key - Corresponding neutral and explicit paint input.
   * @returns A convex combination in swatch space. Below unit total weight,
   * neutral stock supplies the remainder. Above it, divide by total weight.
   * Round only after accumulation, preserving tiny contributions and avoiding
   * drift from repeated byte quantisation. Geometry sees unmodified weights. */
  function mix(
    index: 2 | 3 | 4 | 5 | 6 | 7,
    key: keyof Pick<
      Commercial,
      "wallColour" | "roofColour" | "trimColour" | "panelColour" | "accentColour" | "glassColour"
    >,
  ) {
    if (p.customColours) return p[key];
    let rgb = 0;
    for (const shift of [0, 8, 16]) {
      let sum = Math.max(0, 1 - mass) * ((defaults[key] >>> shift) & 255);
      for (const row of schemes) sum += p[row[0]] * ((row[index] >>> shift) & 255);
      rgb |= Math.round(sum / Math.max(1, mass)) << shift;
    }
    return rgb;
  }
  const wall = mix(2, "wallColour"),
    roof = mix(3, "roofColour"),
    trim = mix(4, "trimColour"),
    panel = mix(5, "panelColour"),
    accent = mix(6, "accentColour"),
    glass = mix(7, "glassColour");
  const age = p.abandonment;
  // The squared falloff makes electrical fittings dim early. Gloss and the
  // visible fraction of bare metal fall as dirt accumulates on the coating.
  const power = p.lighting * (1 - age) ** 2,
    shine = 1 - age;
  const stock = substances(p);
  const metallic = p.metalness * shine;
  // Roughness targets describe relative surface preparation. Glass starts
  // polished, rails satin, stones almost diffuse. Painted accents stay dielectric.
  const base: Record<Finish, GalleryFinish> = {
    wall: {
      rgb: wall,
      roughness: p.wallRoughness,
      metallic: stock.wall === "metal" ? metallic : 0,
    },
    mortar: { rgb: tint(wall, 0x211e1b, 0.26), roughness: 0.91 },
    wood: { rgb: tint(0xcd884c, panel, 0.23), roughness: 0.62 },
    beam: { rgb: tint(0x633b29, panel, 0.28), roughness: 0.55 },
    stone: { rgb: tint(0x958982, wall, 0.28), roughness: 0.92 - p.luxury * 0.56 },
    trim: { rgb: trim, roughness: 0.47 - 0.23 * p.luxury, metallic: metallic * p.luxury },
    glass: {
      rgb: glass,
      roughness: 0.11,
      opacity: p.glassOpacity,
      clearFinish: (0.32 + 0.42 * p.luxury + 0.24 * p.technology) * shine,
    },
    metal: { rgb: 0x7c858c, roughness: 0.34, metallic },
    roof: { rgb: roof, roughness: 0.56, metallic: 0.3 * metallic },
    dark: { rgb: tint(0x171b22, panel, 0.16), roughness: 0.42, metallic },
    light: { rgb: tint(0xffda9a, 0x70eaff, p.scifi), roughness: 0.28, emission: power },
    accent: {
      rgb: accent,
      roughness: 0.41,
      emission: Math.max(p.scifi, p.technology * 0.36) * power,
    },
    worn: { rgb: 0x69503b, roughness: 0.96 },
    plaster: { rgb: 0xf2e9d8, roughness: 0.85 },
    floor: { rgb: tint(0xc4b8a4, wall, 0.26), roughness: 0.72 - 0.42 * p.luxury },
    tile: { rgb: tint(0xb8b0a1, wall, 0.17), roughness: 0.53 },
    rail: { rgb: tint(0x24282c, panel, 0.31), roughness: 0.36, metallic },
    panel: { rgb: panel, roughness: 0.46, metallic: 0.35 * metallic },
    brick: { rgb: tint(0x9d5339, wall, 0.26), roughness: 0.86 },
  };
  return Object.fromEntries(
    finishes.map((role) => {
      const finish = base[role];
      // Broad mineral stains, rust-brown metal and cloudy glass stay distinct
      // even at maximum wear. Limit the glass haze to retain a reflected highlight.
      const steel = stock[role] === "metal",
        pane = role === "glass";
      const stain = pane ? 0x475154 : steel ? 0x643f2b : 0x665e50;
      const wear = (pane ? 0.32 : 0.66) * age;
      return [
        houses.paint(role),
        {
          ...finish,
          ...facing(role, stock[role], true),
          rgb: tint(finish.rgb, stain, wear),
          roughness: finish.roughness + (1 - finish.roughness) * wear,
          // Wall staining spans bays. Small sections use a finer scale. A little
          // variation on fresh stock breaks up large, otherwise uniform elevations.
          weathering: 0.04 + 0.9 * age,
          weatheringScale: role === "wall" || role === "mortar" ? 3 : 6,
        },
      ];
    }),
  );
}
