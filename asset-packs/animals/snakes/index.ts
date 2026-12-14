import { undulation } from "@scenurgy/animations-pack/animals";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { AnimalBuilder, family, registration } from "../anatomy/provider";
import { Anatomy, add, fade, mix, mul, rgb, type Ring, sides } from "../anatomy/shape";
import { eyes, mouth } from "../anatomy/face";
import { slider, select, dye, pigment, type Values, variant } from "../anatomy/controls";
const form = "Axial proportions",
  scales = "Scales",
  face = "Head";
const controls = {
  ...pigment,
  base: dye("Ground", 0xb47a37),
  dark: dye("Markings", 0x281b1a),
  light: dye("Belly", 0xffdf9d),
  tongue: dye("Tongue", 0x6e2028),
  iris: dye("Iris", 0xe7c35e),
  length: slider(form, "Body length (m)", 1.34, 0.31, 7.5),
  girth: slider(form, "Girth", 0.72),
  taper: slider(form, "Tail taper length", 0.5),
  bend: slider(form, "Bind S curvature", 0.78),
  hood: slider(form, "Neck hood spread", 0),
  rattle: slider(form, "Rattle segments", 0, 0, 8, 1),
  flatten: slider(form, "Body flattening", 0.16),
  skull: slider(face, "Head width", 0.53),
  cheek: slider(face, "Triangular cheeks", 0.28),
  snout: slider(face, "Snout length", 0.47),
  fang: slider(face, "Fang length", 0.4),
  pattern: select(scales, "Pattern", "blotches", "diamond", "bars", "bands", "stripe", "solid"),
  count: slider(scales, "Marking count", 14, 3, 26, 1),
  edge: slider(scales, "Border width", 0.31),
  contrast: slider(scales, "Marking contrast", 0.92),
  keel: slider(scales, "Scale relief", 0.67),
  rim: dye("Border", 0xdcab66),
};
type Snake = Values<typeof controls>;
const kind = variant<Snake>;
export const snake = family({
  id: "snake",
  name: "Snake",
  description: "Adjust the axial sweep, scale fields, rattle and hood; animate a travelling wave.",
  tags: ["змея", "питон", "кобра", "snake", "python", "viper", "boa", "cobra"],
  schema: controls,
  examples: [
    kind("Ball python", "Stocky, warm blotches and a narrow tail."),
    kind("King cobra", "Olive, flared hood, pale belly.", {
      length: 3.72,
      girth: 0.29,
      hood: 1,
      pattern: "bars",
      count: 23,
      base: 0x615d37,
      dark: 0x2c2a1e,
      rim: 0xaa8d49,
      light: 0xd5ac69,
      skull: 0.74,
      contrast: 0.48,
    }),
    kind("Diamondback", "Pale edged diamonds, triangular head and rattle.", {
      pattern: "diamond",
      cheek: 0.94,
      fang: 0.95,
      rattle: 6,
      girth: 0.62,
      base: 0x967e60,
      dark: 0x493225,
      rim: 0xead9bd,
      keel: 1,
    }),
    kind("Emerald tree boa", "Cream chevrons on emerald.", {
      length: 1.8,
      base: 0x29884a,
      pattern: "bars",
      light: 0xe2d595,
      dark: 0xefe5c6,
      rim: 0x59843b,
      cheek: 0.87,
      skull: 0.82,
      count: 12,
      fang: 1,
    }),
    kind("Anaconda", "Large dark rosettes on olive.", {
      length: 5.15,
      girth: 1,
      pattern: "blotches",
      base: 0x80783f,
      dark: 0x252822,
      rim: 0x443525,
      count: 17,
    }),
    kind("Coral snake", "Alternating glossy red, narrow yellow and black rings.", {
      length: 0.87,
      girth: 0.23,
      base: 0xca3e20,
      dark: 0x161317,
      rim: 0xfcd460,
      pattern: "bands",
      count: 12,
      edge: 0.55,
      keel: 0.1,
    }),
    kind("Garter snake", "Three lateral dorsal stripes.", {
      length: 0.67,
      girth: 0.31,
      pattern: "stripe",
      base: 0x363a22,
      dark: 0xf2c151,
      rim: 0x28201d,
      light: 0xac925e,
      cheek: 0.11,
    }),
    kind("Black mamba", "Long slate body, slim coffin-shaped head.", {
      length: 2.8,
      girth: 0.18,
      pattern: "solid",
      base: 0x635f58,
      light: 0xb9ac99,
      skull: 0.48,
      snout: 0.83,
      fang: 0.79,
    }),
  ],
});
/** @param p - Typed pattern controls. Filtered contrast transitions in
 * normalized arc coordinates, never one mesh or texture per scale. */
function markings(p: Snake) {
  const base = rgb(p.base),
    rim = rgb(p.rim),
    dark = rgb(p.dark),
    belly = rgb(p.light);
  return (t: number, x: number, y: number) => {
    const wave = t * p.count + p.seed * 0.0013;
    const striation = Math.sin(2 * Math.PI * wave + y * 0.34);
    const flank = Math.abs(x);
    // Signed distance-like fields: negative samples are inside the marking.
    const inside = {
      diamond: Math.abs(wave - Math.round(wave)) * 2 + flank - 0.82,
      blotches: striation * 0.45 + 0.29 * Math.cos(11 * x + 0.27 * Math.sin(wave)) - 0.05,
      bars: Math.sin(2 * Math.PI * wave - 3 * flank) + 0.78,
      bands: striation + 0.37,
      stripe: Math.min(flank, Math.abs(flank - 0.83)) - 0.086,
      solid: 1,
    }[p.pattern];
    const motif = mix(
      mix(base, rim, fade(0.5 + (p.edge * 0.67 - inside) * 8)),
      dark,
      fade(0.5 - inside * 12),
    );
    const scales = 0.5 + 0.5 * Math.sin(t * 430 + p.seed) * Math.sin(14 * x + 4 * y);
    return mul(
      mix(mix(base, motif, p.contrast), belly, fade((-y - 0.49) * 3.7)),
      1 - p.variation * 0.14 * scales,
    );
  };
}
/** @param d - Construction. @param p - Dimensions. @param c - Cervical
 * attachment. @param r - Body radius in metres. Broaden the cranial end
 * behind the eyes, independently of tapering the distal snout. */
function skull(d: Anatomy, p: Snake, c: V, r: number) {
  const w = r * (1.02 + p.skull * 0.67),
    span = w * (1.5 + 0.66 * p.snout),
    tint = rgb(p.base),
    at = (x: number, y: number, z: number) => add(c, [x * w, y * w, z * span]);
  d.joint("head", "spine32", c);
  d.loft(
    "head",
    "head",
    "body",
    "scale",
    (t, _, y) => mix(tint, rgb(p.dark), fade(0.55 - y * 6) * 0.52),
    [
      [at(0, 0, -0.32), 0, 0, "head"],
      [at(0, 0, -0.05), w * (0.81 + 0.47 * p.cheek), w * 0.51, "head"],
      [at(0, 0.02, 0.37), w * 0.91, w * 0.57, "head"],
      [at(0, -0.04, 0.82), w * 0.63, w * 0.36, "head"],
      [at(0, -0.08, 1), 0, 0, "head"],
    ],
    { axis: [0, 0, 1], steps: [7, 4, 2], sides: [26, 16, 7] },
  );
  eyes(
    d,
    at(0.86 * p.eyeSpacing, 0.18, 0.38),
    w * 0.211 * p.eyeSize,
    rgb(p.iris),
    tint,
    "scale",
    0.74,
  );
  mouth(
    d,
    at(0, -0.34, 0.01),
    span * 0.96,
    w * 0.86,
    rgb(p.light),
    rgb(p.tongue),
    "scale",
    false,
    true,
  );
  for (const [s, side] of sides) {
    d.oval(
      side + "Naris",
      "nostril",
      "head",
      "nose",
      rgb(0x19120c),
      at(s * 0.32, 0.128, 0.86),
      mul([0.08, 0.069, 0.102], w),
      "head",
      { last: 1 },
    );
    if (p.fang) {
      const foot = at(s * 0.49, -0.19, 0.68);
      d.loft(
        side + "Fang",
        "tooth",
        "head",
        "tooth",
        rgb(0xfce9bd),
        [
          [foot, 0, 0, "head"],
          [add(foot, [0, -0.12 * w, 0]), w * 0.081, w * 0.081, "head"],
          [add(foot, [0, -0.39 * w * p.fang - 0.14 * w, -0.12 * w]), 0, 0, "head"],
        ],
        { last: 1 },
      );
    }
  }
}
export class SnakeBuilder extends AnimalBuilder<Snake> {
  constructor(digest: string) {
    super(digest, snake);
  }
  /** @param p - Total centreline length excludes the head and rattle.
   * The straight chord between two joints has length L/32. Connect
   * stations by a monotone sweep and keep the same spine at all LODs. */
  anatomy(p: Snake) {
    const L = p.length,
      r = L * (0.009 + 0.025 * p.girth),
      h = r * (1 - 0.36 * p.flatten);
    const d = new Anatomy([0, h, 0], [r * 2, h * 2, L * 0.59], L, Math.PI * r * h * L * 620);
    let c: V = [0, h, -0.5 * L * (1 - 0.19 * p.bend)];
    const rings: Ring[] = [];
    for (let i = 0; i <= 32; i++) {
      const f = i / 32,
        id = "spine" + String(i),
        distal = fade(f / (0.17 + 0.25 * p.taper));
      d.joint(id, i ? "spine" + String(i - 1) : "root", c);
      const hood = p.hood * fade((f - 0.74) * 9) * fade((1 - f) * 8);
      const taper = Math.sqrt(distal) * (1 - 0.33 * fade((f - 0.71) * 5));
      rings.push([c, r * (taper + 2.5 * hood), h * taper, id]);
      if (i % 4 === 0 && f >= 0.45 && f <= 0.69)
        d.soles.set("section" + String(i / 4), [c[0], 0, c[2]]);
      if (i === 32) break;
      const theta = p.bend * Math.sin(((i + 0.5) * Math.PI) / 8);
      c = add(c, [(L / 32) * Math.sin(theta), i >= 28 ? r * 0.29 : 0, (L / 32) * Math.cos(theta)]);
    }
    rings.push([add(c, [0, 0, 0.46 * r]), 0, 0, "head"]);
    // Each segment borrows neighbouring stations at the cut. Identical
    // interpolation on the boundary keeps the skinned seams watertight.
    for (let i = 0; i < 8; i++) {
      d.loft(
        "section" + String(i),
        i < 2 ? "tail" : i > 5 ? "neck" : "trunk",
        "body",
        "scale",
        markings(p),
        rings,
        {
          segment: [i * 4, i === 7 ? 33 : (i + 1) * 4],
          sides: [34, 18, 9],
          steps: [8, 4, 2],
          relief: (t, a) =>
            p.keel *
            0.032 *
            Math.max(0, Math.sin(a)) ** 2 *
            Math.cos(12 * a) *
            Math.sin(Math.PI * 96 * t),
        },
      );
    }
    const tip = rings[0]?.[0];
    if (tip)
      for (let i = 0; i < p.rattle; i++) {
        const width = r * (0.39 - i * 0.023);
        d.oval(
          "rattle" + String(i),
          "rattle",
          "section0",
          "horn",
          rgb(p.rim),
          add(tip, [0, 0, r * (0.28 - i * 0.37)]),
          [width, width, r * 0.31],
          "spine0",
          { last: 1, sides: [10, 6, 4], steps: [1, 1, 1] },
        );
      }
    skull(d, p, c, r);
    return { model: d, portrait: 4.16 * r, locomotion: undulation };
  }
}
export const snakes = registration(snake, (digest) => new SnakeBuilder(digest));
