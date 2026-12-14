import { birdFlight } from "@scenurgy/animations-pack/animals";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { AnimalBuilder, family, registration } from "../anatomy/provider";
import { Anatomy, add, fade, mix, mul, rgb, sides } from "../anatomy/shape";
import { eyes, mouth } from "../anatomy/face";
import { slider, dye, pigment, select, type Values, variant } from "../anatomy/controls";
import { wings } from "./plumage";
const form = "Build",
  plume = "Plumage",
  head = "Head";
const schema = {
  ...pigment,
  base: dye("Mantle", 0x604332),
  dark: dye("Primaries", 0x301e1a),
  light: dye("Breast", 0xd1a972),
  length: slider(form, "Trunk length (m)", 0.48, 0.08, 1.24),
  girth: slider(form, "Breast volume", 0.56),
  neck: slider(form, "Neck length", 0.22),
  leg: slider(form, "Leg length", 0.32),
  talon: slider(form, "Talons", 0.71),
  foot: dye("Feet", 0xc78732),
  headSize: slider(head, "Head scale", 1, 0.75, 1.52),
  bill: slider(head, "Bill length", 0.41),
  curve: slider(head, "Hook", 0.91),
  billWidth: slider(head, "Bill width", 0.48),
  beak: dye("Bill", 0xe1a337),
  crown: dye("Crown", 0xece5cf),
  crest: slider(head, "Crest height", 0),
  eyeAngle: slider(head, "Eye side angle", 0.57),
  span: slider(plume, "Wing span / trunk", 3.61, 1.7, 5.4),
  chord: slider(plume, "Wing chord", 0.71),
  sweep: slider(plume, "Sweep", 0.31),
  primaries: slider(plume, "Primary count", 10, 5, 14, 1),
  fan: slider(plume, "Tip separation", 0.64),
  bars: slider(plume, "Wing bars", 0.36),
  tailLength: slider(plume, "Tail length", 0.51),
  fork: slider(plume, "Tail fork", 0.08),
  tailSpread: slider(plume, "Tail fan", 0.42),
  tailColor: dye("Tail", 0xebe7df),
  pattern: select(plume, "Breast pattern", "plain", "striped", "spots", "bib"),
};
export type Bird = Values<typeof schema>;
const birdType = variant<Bird>;
export const bird = family({
  id: "bird",
  name: "Bird",
  description:
    "Spread articulated wings, shape a bill, feather the tail and animate each flight surface.",
  tags: ["птица", "орёл", "bird", "avian", "wings", "eagle", "owl", "duck"],
  schema,
  examples: [
    birdType("Bald eagle", "Broad fingered primaries, a white crown and hooked bill."),
    birdType("Barn swallow", "Deep fork and long narrow wings.", {
      length: 0.13,
      span: 3.2,
      chord: 0.21,
      sweep: 0.84,
      tailLength: 0.83,
      tailSpread: 0.71,
      fork: 1,
      leg: 0.09,
      bill: 0.06,
      curve: 0.05,
      base: 0x24364e,
      crown: 0x213348,
      dark: 0x111c33,
      tailColor: 0x243142,
      light: 0xe9d3b4,
    }),
    birdType("Mallard", "Broad, low orange bill.", {
      length: 0.41,
      span: 2.47,
      curve: 0.09,
      bill: 0.59,
      billWidth: 0.98,
      crown: 0x164532,
      base: 0x827060,
      light: 0x9a5637,
      beak: 0xe3ad3d,
      leg: 0.17,
      tailLength: 0.18,
      girth: 0.84,
    }),
    birdType("Forest owl", "Wide face and forward eyes.", {
      length: 0.35,
      span: 3.12,
      girth: 0.89,
      bill: 0.15,
      headSize: 1.49,
      eyeSize: 1.35,
      eyeAngle: 0.04,
      crown: 0x957759,
      iris: 0xe3ab32,
      pattern: "striped",
      tailLength: 0.24,
    }),
    birdType("Great blue heron", "Long legs and neck, straight spear-like bill.", {
      length: 0.62,
      leg: 1,
      neck: 1,
      girth: 0.31,
      headSize: 0.79,
      bill: 1,
      billWidth: 0.12,
      curve: 0,
      base: 0x708295,
      light: 0xc4cdd5,
      crown: 0xbac3c8,
      tailLength: 0.18,
    }),
    birdType("Scarlet macaw", "Red, blue and gold flight feathers.", {
      length: 0.38,
      base: 0xb51923,
      dark: 0x1759b0,
      crown: 0xdd2223,
      light: 0xf9be38,
      bars: 0.99,
      tailColor: 0xba1721,
      tailLength: 1,
      tailSpread: 0.1,
      bill: 0.31,
      billWidth: 0.78,
      curve: 1,
      beak: 0x292324,
    }),
    birdType("Raven", "Black, deep bill, wedge-shaped tail.", {
      length: 0.39,
      base: 0x20232b,
      dark: 0x161820,
      light: 0x252738,
      crown: 0x1c1e24,
      tailColor: 0x14161a,
      beak: 0x212229,
      foot: 0x292827,
      curve: 0.34,
      span: 2.98,
    }),
    birdType("Crested jay", "Bright crest and pale wing bars.", {
      length: 0.23,
      base: 0x345396,
      dark: 0x172438,
      light: 0xd9e1ed,
      crown: 0x385c9e,
      crest: 0.79,
      pattern: "bib",
      bars: 0.88,
      beak: 0x221f24,
      curve: 0.13,
    }),
  ],
});
export class BirdBuilder extends AnimalBuilder<Bird> {
  constructor(digest: string) {
    super(digest, bird);
  }
  /** @param p - Trunk dimensions in metres and normalized avian proportions.
   * Wing dimensions derive from span, independent of the neck and bill. */
  anatomy(p: Bird) {
    const L = p.length,
      r = L * (0.144 + 0.113 * p.girth),
      leg = L * (0.19 + 0.52 * p.leg),
      h = leg + r * 0.66;
    const d = new Anatomy([0, h, 0], [1.64 * r, 1.53 * r, 0.81 * L], L, 2.5 * (L / 0.48) ** 3);
    const pt = (x: number, y: number, z: number): V => [x * L, h + y * L, z * L];
    const base = rgb(p.base),
      light = rgb(p.light),
      dark = rgb(p.dark),
      crown = rgb(p.crown),
      bill = rgb(p.beak);
    d.loft(
      "trunk",
      "trunk",
      "body",
      "plume",
      (t, x, y) => {
        const field = Math.sin(48 * t + p.seed) * Math.cos(x * 19),
          spots = {
            plain: 0,
            striped: fade(Math.sin(53 * t + y * 4) * 2),
            spots: fade(field * 4 - 1.2),
            bib: fade((t - 0.69) * 8),
          };
        return mul(
          mix(mix(light, dark, spots[p.pattern]), base, fade((y + 0.7) * 1.22)),
          1 - p.variation * 0.18 * (field + 1),
        );
      },
      [
        [pt(0, -0.07, -0.52), 0, 0, "root"],
        [pt(0, -0.04, -0.31), 0.61 * r, 0.69 * r, "root"],
        [pt(0, 0, 0), r, r, "root"],
        [pt(0, 0.03, 0.24), 0.96 * r, 1.07 * r, "root"],
        [pt(0, 0.12, 0.42), 0.5 * r, 0.66 * r, "neck"],
        [pt(0, 0.14, 0.47), 0, 0, "neck"],
      ],
      { sides: [32, 14, 8], steps: [8, 4, 2] },
    );
    const neck = pt(0, 0.106, 0.26),
      head = pt(0, 0.224 + 0.59 * p.neck, 0.416 + 0.14 * p.neck),
      R = L * 0.149 * p.headSize;
    d.joint("neck", "root", neck);
    d.joint("head", "neck", head);
    d.loft("neck", "neck", "trunk", "plume", (t) => mix(base, crown, fade(t * 2)), [
      [pt(0, -0.05, 0.19), 0, 0, "root"],
      [neck, r * 0.73, r * 0.84, "neck"],
      [mix(neck, head, 0.46), R * 0.82, R * 0.86, "neck"],
      [head, R * 0.76, R * 0.73, "head"],
      [add(head, [0, R * 0.54, R * 0.41]), 0, 0, "head"],
    ]);
    d.oval("head", "head", "neck", "plume", crown, head, [R, R, R * 1.08], "head", {
      sides: [26, 14, 8],
      steps: [4, 2, 1],
    });
    const at = (x: number, y: number, z: number) => add(head, mul([x, y, z], R));
    const reach = 1.17 + 2.31 * p.bill,
      bw = R * (0.21 + 0.39 * p.billWidth);
    d.loft(
      "beak",
      "beak",
      "head",
      "horn",
      bill,
      [
        [at(0, -0.06, 0.52), 0, 0, "head"],
        [at(0, 0, 0.94), bw, 0.36 * R, "head"],
        [at(0, -0.075, reach * 0.83), bw * 0.66, R * 0.232, "head"],
        [at(0, -0.13 - 0.11 * p.curve, reach), bw * 0.33, R * 0.113, "head"],
        [at(0, -0.16 - 0.49 * p.curve, reach + 0.085), 0, 0, "head"],
      ],
      { axis: [0, 0, 1] },
    );
    mouth(
      d,
      at(0, -0.247, 0.79),
      (reach - 0.81) * R,
      bw * 0.81,
      mul(bill, 0.83),
      rgb(p.tongue),
      "horn",
      false,
    );
    const angle = 0.41 + 0.89 * p.eyeAngle;
    eyes(
      d,
      at(Math.sin(angle) * p.eyeSpacing * 0.957, 0.204, Math.cos(angle) * 1.017),
      R * 0.187 * p.eyeSize,
      rgb(p.iris),
      dark,
      "plume",
      (angle * 2) / Math.PI,
    );
    if (p.crest > 0)
      d.loft("crest", "crest", "head", "plume", crown, [
        [at(0, 0.41, 0.28), 0, 0, "head"],
        [at(0, 0.89, 0), 0.36 * R, 0.57 * R, "head"],
        [at(0, 1 + 0.99 * p.crest, -1.25), 0, 0, "head"],
      ]);
    for (const [s, side] of sides) {
      const root: V = [s * r * 0.51, leg, 0],
        hock: V = [root[0], leg * 0.47, -leg * 0.252],
        foot: V = [root[0], 0.026 * L, 0.038 * L];
      d.joint(side + "Leg", "root", root);
      d.joint(side + "Hock", side + "Leg", hock);
      d.joint(side + "Foot", side + "Hock", foot);
      const k = side + "Foot",
        pigment = rgb(p.foot);
      d.loft(
        side + "Leg",
        "hindleg",
        "trunk",
        "scale",
        pigment,
        [
          [add(root, [0, L * 0.11, 0]), 0, 0, "root"],
          [root, L * 0.051, L * 0.061, side + "Leg"],
          [hock, L * 0.027, L * 0.03, side + "Hock"],
          [foot, L * 0.022, L * 0.023, k],
          [add(foot, [0, -0.018 * L, 0]), 0, 0, k],
        ],
        { axis: [0, -1, 0] },
      );
      d.oval(k, "paw", side + "Leg", "scale", pigment, foot, [0.051 * L, 0.026 * L, 0.065 * L], k);
      d.soles.set(k, [foot[0], 0, foot[2]]);
      for (const j of [-1, 0, 1, 2]) {
        const a = j === 2 ? Math.PI : 0.53 * j,
          v: V = [Math.sin(a), 0, Math.cos(a)];
        const tip = add(foot, mul(v, L * (0.113 + 0.068 * p.talon)));
        d.loft(
          k + ".toe" + String(j + 1),
          "claw",
          k,
          "horn",
          (t) => mix(pigment, dark, fade(t * 3 - 1.4)),
          [
            [foot, 0, 0, k],
            [mix(foot, tip, 0.28), 0.019 * L, 0.021 * L, k],
            [mix(foot, tip, 0.78), 0.011 * L, 0.014 * L, k],
            [add(tip, [0, -0.024 * L, 0]), 0, 0, k],
          ],
          { sides: [8, 6, 4], steps: [2, 1, 1] },
        );
      }
    }
    wings(d, p, h);
    return { model: d, portrait: R * 2.73, locomotion: birdFlight };
  }
}
export const birds = registration(bird, (digest) => new BirdBuilder(digest));
