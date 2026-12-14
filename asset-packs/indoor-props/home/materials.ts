import type { GalleryMesh, GalleryStock, SurfaceProfile } from "@scenurgy/asset-sdk";

/** Roles carry physical meaning: a painted iron pan is not made of glaze,
 * and a translucent bottle does not inherit the response of its metal pump. */
export interface SurfaceSettings {
  readonly scale: number;
  readonly depth: number;
  readonly body: number;
  readonly accent: number;
  readonly trim: number;
  readonly polish: number;
  readonly wear: number;
  readonly detail: number;
}
type Palette = "body" | "accent" | "trim" | number;
type Surface = readonly [
  substance: string,
  paint: Palette,
  roughness: number,
  metal: number,
  detail?: "weave" | "grain" | undefined,
  opacity?: number,
];
const finishes = {
  enamel: ["iron", "body", 0.27, 0.16],
  ceramic: ["ceramic", "body", 0.29, 0],
  slip: ["ceramic", "accent", 0.33, 0],
  glaze: ["ceramic", "trim", 0.24, 0],
  copper: ["copper", "body", 0.31, 0.82],
  steel: ["steel", "body", 0.34, 0.72],
  silver: ["steel", "accent", 0.28, 0.8],
  edge: ["steel", "trim", 0.27, 0.72],
  iron: ["iron", 0x39383a, 0.56, 0.63],
  brass: ["brass", 0xd49b53, 0.3, 0.78],
  flame: ["gas", 0xffb454, 0.9, 0],
  ember: ["carbon", 0xe75724, 0.92, 0],
  lumen: ["polymer", "trim", 0.18, 0.05],
  glass: ["glass", "body", 0.14, 0.02, undefined, 0.48],
  mirror: ["glass", "body", 0.09, 0.83],
  resin: ["polymer", "body", 0.41, 0.02],
  grip: ["polymer", "accent", 0.53, 0.02],
  stripe: ["polymer", "trim", 0.39, 0.03],
  rubber: ["rubber", 0x282529, 0.75, 0.01],
  wood: ["wood", "body", 0.59, 0.01, "grain"],
  handle: ["wood", "accent", 0.55, 0.01, "grain"],
  inlay: ["wood", "trim", 0.44, 0.01, "grain"],
  cork: ["cork", 0xb9804e, 0.78, 0.01, "grain"],
  // Woven and grained substrate detail is evaluated in asset metres. The
  // hair-specific fibre shader requires a per-vertex growth chart and is not
  // applicable to these rigid objects or to cut-cell foam.
  wick: ["cotton", 0x4b382d, 0.89, 0, "weave"],
  wax: ["wax", "accent", 0.52, 0],
  cloth: ["cotton", "body", 0.87, 0, "weave"],
  lining: ["cotton", "accent", 0.85, 0, "weave"],
  seam: ["cotton", "trim", 0.73, 0, "weave"],
  cord: ["hemp", 0xc6a472, 0.9, 0, "weave"],
  straw: ["straw", "body", 0.83, 0, "grain"],
  fibre: ["bristle", "accent", 0.8, 0, "grain"],
  foam: ["cellulose", "body", 0.87, 0],
  pore: ["cellulose", "trim", 0.93, 0],
  soil: ["soil", 0x493426, 0.94, 0],
  leaf: ["foliage", "accent", 0.59, 0],
  petal: ["foliage", "trim", 0.56, 0],
  pollen: ["foliage", 0xf6c145, 0.71, 0],
  ink: ["paper", "trim", 0.76, 0],
  print: ["paper", "body", 0.81, 0],
  sand: ["sand", "accent", 0.85, 0],
  paper: ["paper", "accent", 0.87, 0, "weave"],
} as const satisfies Record<string, Surface>;
export type Finish = keyof typeof finishes;
export const response = (kind: Finish): Surface => finishes[kind];
export const materialId = (item: Pick<GalleryMesh, "material">): Finish => {
  const name = item.material;
  if (!Object.hasOwn(finishes, name)) throw Error("Homeware surface is not registered");
  return name as Finish;
};
type FinishControls = Pick<SurfaceSettings, "body" | "accent" | "trim" | "polish" | "wear">;

// Only the live material projection opts in. A silvered mirror, wax,
// labels and botanical parts do not inherit the appearance of the jar,
// moulding or pot around them. Keep woven yarn and bristle detail intact.
const stockByFinish: Partial<Record<Finish, GalleryStock>> = {
  enamel: "enamel",
  ceramic: "ceramic",
  slip: "ceramic",
  glaze: "ceramic",
  copper: "metal",
  steel: "metal",
  silver: "metal",
  edge: "metal",
  iron: "metal",
  brass: "metal",
  glass: "glass",
  resin: "polymer",
  grip: "polymer",
  stripe: "polymer",
  rubber: "rubber",
  wood: "timber",
  handle: "timber",
  inlay: "timber",
  foam: "foam",
  pore: "foam",
};

export function finish(kind: Finish, p: FinishControls, live = false) {
  const stock = live ? stockByFinish[kind] : undefined;
  // A smooth glaze on a small vessel should not inherit the full-scale
  // variation of an exterior industrial finish. Abrasion exposes the
  // substrate again. Polishing cannot close the cells of a sponge.
  const polished =
    stock === "metal" || stock === "enamel" || stock === "ceramic" || stock === "timber";
  const contrast = 0.74 - 0.0046 * p.polish + 0.0026 * p.wear;
  const [, palette, r, m, detail, opacity] = response(kind);
  const rgb = typeof palette === "number" ? palette : p[palette];
  const color = [((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255] as const;
  return {
    material: kind,
    color,
    ...(kind === "lumen" ? { emission: 0.72 } : {}),
    ...(kind === "flame" ? { emission: 1.55 } : {}),
    ...(kind === "ember" ? { emission: 0.95 } : {}),
    roughness: Math.max(0.045, Math.min(0.98, r * (1.37 - 0.0074 * p.polish) + 0.0019 * p.wear)),
    metallic: m,
    weathering: p.wear * 0.01,
    ...(stock
      ? { stock, ...(polished ? { stockStrength: contrast } : {}) }
      : detail
        ? { detail: { kind: detail, strength: 0.38 + 0.004 * p.wear } }
        : {}),
    ...(opacity ? { opacity } : {}),
  };
}

/** Project the same native finish into the standard constant-factor PBR
 * contract, without reopening geometry or changing the Gallery recipe.
 * @param kind - Native finish addressed by an exact prepared slot.
 * @param settings - The original checked recipe controls.
 * @returns Its installed appearance, with optional authored raster opacity.
 * Opacity is presentation data; the independent SDK optical contract stays intact. */
export function homewareSurfaceProfile(
  kind: Finish,
  settings: FinishControls,
): SurfaceProfile & { readonly opacity?: number } {
  const native = finish(kind, settings);
  const {
    color: [r, g, b],
    emission,
  } = native;
  const hex =
    "#" +
    [r, g, b]
      .map((c) =>
        Math.round(c * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  // Match the shared surface transfer before scaling light. Multiplying
  // encoded sRGB would give a different emission factor in dark swatches.
  const light = (c: number, power: number) =>
    (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * power;
  return {
    appearance: "homeware:" + kind,
    version: 1,
    albedo: { space: "srgb8", hex },
    roughness: native.roughness,
    metallic: native.metallic,
    ...(emission !== undefined && {
      emission: {
        space: "linear",
        rgb: [light(r, emission), light(g, emission), light(b, emission)],
      },
    }),
    ...(native.opacity !== undefined && { opacity: native.opacity }),
  };
}
