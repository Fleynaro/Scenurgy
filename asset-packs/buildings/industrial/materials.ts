import { facing } from "../surface";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { finishes, type Finish } from "../houses/draft";
import { houses } from "../houses/symbols";
import { defaults, type Industrial } from "./parameters";

/** Each row gives a style's preferred cladding, then wall, roof, frame, panel,
 * accent and glass in packed sRGB8. The swatches are artistic choices. Pale
 * frames separate small dark window openings on masonry, while dark posts
 * divide large areas of brighter glass on metal façades. See the reference notes in the builder README.
 * The order provides a stable tie break for equal substrate preferences. */
const schemes = [
  ["medieval", "plaster", 0xe1c493, 0x74432d, 0x573225, 0x462b21, 0xc4975c, 0x3c302a],
  ["vernacular", "wood", 0xa97954, 0x4a4035, 0x543420, 0x39211b, 0xd8ac70, 0x424338],
  ["gothic", "stone", 0xad9677, 0x3e5656, 0xe4d3ae, 0x544739, 0xa76236, 0x413433],
  ["victorian", "brick", 0xad5639, 0x47484b, 0xffcd95, 0x37443b, 0xb36931, 0x26353b],
  ["steampunk", "brick", 0x744339, 0x2b5653, 0xc6934c, 0x382c25, 0xec9d45, 0x285050],
  ["artDeco", "brick", 0xa35d44, 0x343c46, 0xfbe2af, 0x284444, 0xd8a753, 0x264048],
  ["constructivist", "plaster", 0xdad6c6, 0x505054, 0xfffbed, 0x333136, 0xc2402f, 0x3a494f],
  ["soviet", "concrete", 0xb9b4a5, 0x616768, 0xd4ded9, 0x50595a, 0xac3c27, 0x43565a],
  ["bauhaus", "brick", 0xe7aa62, 0x34383b, 0x363634, 0x555250, 0xbd3121, 0x435562],
  ["streamline", "plaster", 0xe6ebd7, 0x477d88, 0xfaf9f5, 0x296172, 0xc95833, 0x29445d],
  ["brutalist", "concrete", 0x99948c, 0x484c49, 0xd4c9b6, 0x4b4b47, 0xba5928, 0x263338],
  ["modern", "metal", 0xd3dadb, 0x516170, 0xf2f6f3, 0x293748, 0xe98528, 0x225374],
  ["highTech", "metal", 0xa5b8c3, 0x34475b, 0xf3f6f7, 0x193951, 0xecb641, 0x205779],
  ["sustainable", "wood", 0xd2ad74, 0x426851, 0xe8ebe1, 0x39524a, 0xabcc60, 0x336668],
  ["scifi", "metal", 0xb6c8dd, 0x27344c, 0xecefff, 0x1c273a, 0x48e0f1, 0x115580],
  ["cyberpunk", "metal", 0x494459, 0x282234, 0xacafc7, 0x1c1a2a, 0xff3f7d, 0x145c76],
] as const;

/** @param p - Admitted controls. @returns Physical wall stock, independent
 * of render paint. The first maximum wins only in automatic selection. */
export function cladding(p: Industrial) {
  if (p.cladding !== "auto") return p.cladding;
  let best: (typeof schemes)[number][1] = "metal";
  let weight = 0;
  for (const [style, stock] of schemes)
    if (p[style] > weight) {
      weight = p[style];
      best = stock;
    }
  return best;
}

/** @param p - Full brief. @returns Semantic stock for each material draw.
 * A colour override never turns a glazed pane into an opaque optical surface. */
export function substances(p: Industrial): Record<Finish, string> {
  const wall = cladding(p);
  return {
    wall,
    mortar: wall,
    wood: "wood",
    beam: "wood",
    stone: "stone",
    trim: "metal",
    glass: "glass",
    metal: "metal",
    roof: p.roofStock,
    dark: "metal",
    light: "diffuser",
    accent: "metal",
    worn: "weatheredStock",
    plaster: "plaster",
    floor: "concrete",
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
 * with the number of styles and roles, independent of the number of halls. */
export function palette(p: Industrial): Readonly<Record<string, GalleryFinish>> {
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
      Industrial,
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
    stone: { rgb: tint(0x958982, wall, 0.28), roughness: 0.92 },
    trim: { rgb: trim, roughness: 0.47 },
    glass: { rgb: glass, roughness: 0.11, opacity: p.glassOpacity, clearFinish: 0.58 * shine },
    metal: { rgb: p.metalColour, roughness: 0.34, metallic },
    roof: { rgb: roof, roughness: 0.56, metallic: p.roofStock === "metal" ? 0.3 * metallic : 0 },
    dark: { rgb: tint(0x171b22, panel, 0.16), roughness: 0.42, metallic },
    light: {
      rgb: p.customColours
        ? p.lampColour
        : tint(p.lampColour, 0x70eaff, Math.min(1, p.scifi + p.cyberpunk)),
      roughness: 0.28,
      emission: power,
    },
    accent: {
      rgb: accent,
      roughness: 0.41,
      emission: (0.12 * p.technology + Math.max(p.scifi, p.cyberpunk)) * p.signalPower * shine ** 2,
    },
    worn: { rgb: 0x69503b, roughness: 0.96 },
    plaster: { rgb: 0xaba798, roughness: 0.85 },
    floor: { rgb: p.floorColour, roughness: 0.62 },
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
