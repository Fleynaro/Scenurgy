import { sprawl } from "@scenurgy/animations-pack/animals";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { AnimalBuilder, family, registration } from "../anatomy/provider";
import { Anatomy, add, mul, mix, rgb, sides, type Ring, fade } from "../anatomy/shape";
import { eyes, mouth } from "../anatomy/face";
import { slider, dye, pigment, type Values, variant } from "../anatomy/controls";
const body = "Body",
  head = "Skull",
  armor = "Armour";
const controls = {
  ...pigment,
  base: dye("Dorsal", 0x736f41),
  light: dye("Belly", 0xd5b677),
  dark: dye("Bar", 0x302e22),
  iris: dye("Iris", 0xddad47),
  keel: dye("Keel", 0x5c5934),
  length: slider(body, "Trunk length (m)", 1.25, 0.25, 2.48),
  girth: slider(body, "Girth", 0.68),
  height: slider(body, "Ground clearance", 0.29),
  splay: slider(body, "Lateral stance", 0.72),
  paw: slider(body, "Foot spread", 0.55),
  leg: slider(body, "Limb girth", 0.56),
  tail: slider(body, "Tail length", 0.67),
  paddle: slider(body, "Paddle depth", 0.62),
  curve: slider(body, "Tail curve", 0.31, -1, 1),
  skull: slider(head, "Skull width", 0.55),
  snout: slider(head, "Rostrum length", 0.55),
  breadth: slider(head, "Tip width", 0.52),
  bulge: slider(head, "Nasal boss", 0.29),
  tooth: slider(head, "Tooth depth", 0.48),
  scutes: slider(armor, "Armour rows", 13, 7, 17, 1),
  ridge: slider(armor, "Dorsal keel height", 0.42),
  bars: slider(armor, "Tail bands", 8, 2, 14, 1),
  contrast: slider(armor, "Band intensity", 0.72),
};
export type Crocodilian = Values<typeof controls>;
const kind = variant<Crocodilian>;
export const crocodilian = family({
  id: "crocodilian",
  name: "Crocodilian",
  description: "Splayed limbs, raised eyes, keeled armour and an articulated lateral paddle.",
  tags: ["крокодил", "аллигатор", "гавиал", "crocodile", "alligator", "caiman", "gharial"],
  schema: controls,
  examples: [
    kind("Nile crocodile", "Medium snout, olive crossband markings."),
    kind("American alligator", "Wide U-shaped snout, black dorsal plates.", {
      length: 1.19,
      breadth: 1,
      skull: 0.99,
      snout: 0.34,
      base: 0x454540,
      dark: 0x1b1e1c,
      keel: 0x242623,
      light: 0xada58d,
      girth: 0.88,
    }),
    kind("Gharial", "Narrow rostrum ending in a nasal boss.", {
      length: 1.54,
      breadth: 0.03,
      skull: 0.4,
      snout: 1,
      bulge: 1,
      tail: 0.96,
      girth: 0.27,
      base: 0x756849,
      paddle: 0.93,
      leg: 0.33,
    }),
    kind("Dwarf caiman", "Short rostrum and prominent scutes.", {
      length: 0.56,
      snout: 0.22,
      scutes: 10,
      ridge: 0.98,
      skull: 0.91,
      base: 0x574333,
      keel: 0x422b22,
      light: 0xc07841,
    }),
    kind("Saltwater crocodile", "Wide skull and a powerful long paddle.", {
      length: 2.01,
      skull: 0.88,
      snout: 0.71,
      paddle: 0.93,
      girth: 0.85,
      contrast: 0.45,
      ridge: 0.76,
      scutes: 16,
      base: 0x72664b,
    }),
    kind("Juvenile", "Yellow striped, lightly built.", {
      length: 0.33,
      eyeSize: 1.31,
      base: 0xbe994a,
      dark: 0x191911,
      keel: 0xab8235,
      contrast: 0.98,
      girth: 0.38,
    }),
  ],
});
/** @param d - Trunk and support inventory. @param p - Splay and foot size.
 * @param h - Girdle height in metres. @param r - Body radius. The knee is
 * farther out than the ankle. Front and rear stations point opposite ways
 * to leave space between consecutive feet at full stride. */
function limbs(d: Anatomy, p: Crocodilian, h: number, r: number) {
  const L = p.length,
    w = L * (0.028 + 0.024 * p.leg),
    pad = L * (0.036 + 0.023 * p.paw),
    color = rgb(p.base),
    toe = rgb(p.dark);
  for (const [s, side] of sides)
    for (const fore of [false, true]) {
      const id = side + (fore ? "Fore" : "Hind"),
        foot = id + "Foot",
        z = (fore ? 0.286 : -0.281) * L,
        bend = fore ? -1 : 1;
      const base: V = [s * 0.62 * r, h, z],
        elbow: V = [s * (r + L * (0.062 + p.splay * 0.1)), h * 0.69, z + bend * 0.101 * L];
      const wrist: V = [elbow[0] - s * w * 0.66, h * 0.23, z - bend * 0.024 * L],
        tip: V = [wrist[0] + s * 0.015 * L, pad * 0.36, z - bend * 0.024 * L + 0.046 * L];
      d.joint(id, "root", base);
      d.joint(id + "Bend", id, elbow);
      d.joint(id + "Hock", id + "Bend", wrist);
      d.joint(foot, id + "Hock", tip);
      const rings: Ring[] = [
        [base, 0, 0, "root"],
        [mix(base, elbow, 0.37), w, w, id],
        [elbow, w * 0.76, w * 0.87, id + "Bend"],
        [mix(elbow, wrist, 0.49), w * 0.71, w * 0.75, id + "Bend"],
        [wrist, w * 0.52, w * 0.48, id + "Hock"],
        [tip, w * 0.55, w * 0.29, foot],
        [add(tip, [0, 0, pad * 0.4]), 0, 0, foot],
      ];
      d.group(id, fore ? "foreleg" : "hindleg", "body", base);
      for (const [name, a, b] of [
        ["upper", 0, 2],
        ["lower", 2, 4],
        ["ankle", 4, 6],
      ] as const)
        d.loft(id + "." + name, name, id, "scale", color, rings, {
          segment: [a, b],
          width: [1, 0, 0],
        });
      d.oval(foot, "paw", id, "scale", color, tip, [pad, 0.36 * pad, pad * 1.42], foot);
      d.soles.set(foot, [tip[0], 0, tip[2]]);
      // Five front rays and four rear rays. A separate keratin tip retains
      // its own optical slot without adding one draw per toe.
      const n = fore ? 5 : 4;
      for (let i = 0; i < n; i++) {
        const f = (2 * i) / (n - 1) - 1,
          delta: V = [f * pad * 1.21, 0, pad * (2.15 - 0.82 * f * f)],
          end = add(tip, delta),
          digit = foot + ".toe" + String(i);
        d.loft(
          digit,
          "digit",
          foot,
          "scale",
          color,
          [
            [tip, 0, 0, foot],
            [mix(tip, end, 0.55), 0.26 * pad, 0.23 * pad, foot],
            [end, 0, 0, foot],
          ],
          { sides: [8, 6, 4], steps: [2, 1, 1] },
        );
        if (i < 3)
          d.oval(
            digit + ".claw",
            "claw",
            digit,
            "horn",
            toe,
            end,
            mul([0.12, 0.123, 0.39], pad),
            foot,
            { last: 1, sides: [6, 5, 4], steps: [1, 1, 1] },
          );
      }
    }
}
/** @param d - Body. @param p - Caudal profile. @param r - Base radius.
 * @param h - Girdle elevation. The paddle is tall and narrow, unlike the
 * rotationally symmetric tails on furry mammals. */
function tail(d: Anatomy, p: Crocodilian, r: number, h: number) {
  const L = p.length,
    span = L * (0.84 + 0.82 * p.tail),
    rings: Ring[] = [],
    color = rgb(p.base),
    dark = rgb(p.dark);
  for (let i = 0; i <= 10; i++) {
    const f = i / 10,
      id = "tail" + String(i),
      at: V = [p.curve * span * 0.4 * f * f, h * (1 - 0.76 * f), -L * 0.29 - span * f];
    d.joint(id, i ? "tail" + String(i - 1) : "root", at);
    const w = i ? r * 0.81 * (1 - f) ** 1.44 : 0,
      v = i ? h * (0.62 + 0.17 * p.paddle) * (1 - f) ** 0.91 : 0;
    rings.push([at, w, v, id]);
    if (i > 0 && i < 10) {
      const y = v * (0.2 + p.ridge * 0.69);
      d.loft(
        "tail.crest" + String(i),
        "scute",
        "body",
        "horn",
        rgb(p.keel),
        [
          [add(at, [0, v * 0.53, 0]), 0, 0, id],
          [add(at, [0, v * 0.83, 0]), w * 0.3, span * 0.062, id],
          [add(at, [0, v + y, -0.048 * span]), 0, 0, id],
        ],
        { axis: [0, 1, 0], sides: [10, 6, 4] },
      );
    }
  }
  for (let i = 0; i < 5; i++)
    d.loft(
      "tail" + String(i),
      "tail",
      "body",
      "scale",
      (t, _, y) => mix(color, dark, p.contrast * fade(3 * Math.sin(t * p.bars * Math.PI * 2 + y))),
      rings,
      { segment: [i * 2, 2 * i + 2], steps: [7, 4, 2], sides: [22, 12, 7] },
    );
}
/** @param d - Body. @param p - Head controls. @param h - Bind height.
 * @param r - Body radius. A wedge-shaped snout is defined by two
 * independent dimensions: rostrum length and width at the distal end. */
function skull(d: Anatomy, p: Crocodilian, h: number, r: number) {
  const L = p.length,
    w = r * (0.48 + 0.36 * p.skull),
    span = L * (0.29 + 0.46 * p.snout),
    tip = w * (0.17 + 0.64 * p.breadth),
    top = rgb(p.base);
  const at = (x: number, y: number, z: number): V => [
    x * w,
    h * 1.03 + y * w,
    0.417 * L + z * span,
  ];
  d.joint("neck", "root", at(0, 0, -0.21));
  d.joint("head", "neck", at(0, 0, 0));
  d.loft(
    "head",
    "head",
    "trunk",
    "scale",
    top,
    [
      [at(0, 0, -0.24), 0, 0, "neck"],
      [at(0, 0, 0), w, w * 0.63, "head"],
      [at(0, 0.06, 0.22), w * 0.91, w * 0.62, "head"],
      [at(0, 0, 0.47), tip * 1.09, w * 0.31, "head"],
      [at(0, -0.04, 0.82), tip * 0.86, w * 0.23, "head"],
      [at(0, -0.012, 0.95), tip, w * 0.27, "head"],
      [at(0, -0.049, 1.02), 0, 0, "head"],
    ],
    { axis: [0, 0, 1], sides: [28, 14, 7], steps: [6, 3, 1] },
  );
  eyes(
    d,
    at(0.64 * p.eyeSpacing, 0.54, 0.175),
    0.18 * w * p.eyeSize,
    rgb(p.iris),
    top,
    "scale",
    0.52,
  );
  mouth(
    d,
    at(0, -0.265, 0.13),
    0.89 * span,
    tip * 1.11,
    rgb(p.light),
    rgb(p.tongue),
    "scale",
    false,
  );
  for (const [s, side] of sides) {
    const boss = at((s * tip * 0.46) / w, 0.191, 0.898),
      extent = tip * (0.21 + p.bulge * 0.4);
    d.oval(
      side + "Boss",
      "nose",
      "head",
      "scale",
      top,
      boss,
      [extent, w * (0.13 + 0.18 * p.bulge), 0.079 * span],
      "head",
    );
    d.oval(
      side + "Naris",
      "nostril",
      side + "Boss",
      "nose",
      rgb(0x1a1712),
      add(boss, [0, w * (0.12 + 0.18 * p.bulge), 0]),
      [extent * 0.47, w * 0.044, 0.04 * span],
      "head",
      { last: 1 },
    );
    for (let i = 0; i < 13; i++) {
      const f = i / 12,
        z = 0.39 + f * 0.54,
        a = at(((s * tip) / w) * (0.84 + 0.11 * Math.cos(f * 6)), -0.134, z);
      const n = w * (0.125 + 0.25 * p.tooth) * (1 + 0.27 * Math.cos(i * 2.41));
      d.loft(
        side + "Tooth" + String(i),
        "tooth",
        "head",
        "tooth",
        rgb(0xead6a7),
        [
          [a, 0, 0, "head"],
          [add(a, [0, -n * 0.28, 0]), 0.045 * w, span * 0.016, "head"],
          [add(a, [0, -n, -n * 0.18]), 0, 0, "head"],
        ],
        { last: 1, sides: [8, 5, 4], steps: [2, 1, 1] },
      );
    }
  }
}
export class CrocodilianBuilder extends AnimalBuilder<Crocodilian> {
  constructor(digest: string) {
    super(digest, crocodilian);
  }
  /** @param p - Trunk length excludes the separately measured head and tail.
   * Keels follow the same elliptical dorsal cross section as the body,
   * so a wider or lower profile also relocates the optical armour. */
  anatomy(p: Crocodilian) {
    const L = p.length,
      r = L * (0.13 + 0.099 * p.girth),
      height = L * (0.09 + 0.041 * p.girth),
      h = height + L * (0.013 + 0.067 * p.height);
    const d = new Anatomy(
      [0, h, 0],
      [r * 1.62, height * 1.58, L * 0.84],
      L,
      Math.PI * r * height * L * 940,
    );
    const base = rgb(p.base),
      light = rgb(p.light),
      dark = rgb(p.dark),
      keel = rgb(p.keel);
    const at = (z: number): V => [0, h, z * L];
    d.loft(
      "trunk",
      "trunk",
      "body",
      "scale",
      (t, x, y) =>
        mix(
          mix(
            base,
            dark,
            p.contrast * fade(Math.sin(t * 40 + Math.sin(x * 8) + p.seed) + p.variation * 0.63),
          ),
          light,
          fade((-y - 0.16) * 1.34),
        ),
      [
        [at(-0.55), 0, 0, "root"],
        [at(-0.38), r * 0.71, height * 0.79, "root"],
        [at(-0.19), r, height, "root"],
        [at(0.19), r, height, "root"],
        [at(0.38), r * 0.69, height * 0.8, "root"],
        [at(0.51), 0, 0, "neck"],
      ],
      { sides: [32, 14, 8], steps: [10, 5, 2] },
    );
    for (let i = 0; i < p.scutes; i++)
      for (const row of [-3, -1, 1, 3]) {
        const f = i / (p.scutes - 1),
          x = 0.172 * row,
          k = 1 - 0.19 * Math.abs(2 * f - 1) ** 3,
          y = height * k * Math.sqrt(1 - x * x);
        const c: V = [r * x * k, h + y * 0.89, L * (f - 0.5) * 0.644],
          width = r * 0.17 * k;
        const v = height * (0.18 + 0.34 * p.ridge),
          depth = (L * 0.39) / p.scutes;
        d.loft(
          "scute" + String(i) + "." + String(row + 3),
          "scute",
          "trunk",
          "horn",
          keel,
          [
            [c, 0, 0, "root"],
            [add(c, [0, v * 0.31, 0]), width, depth, "root"],
            [add(c, [0, v, -0.74 * depth]), 0, 0, "root"],
          ],
          { axis: [0, 1, 0], sides: [10, 6, 4], steps: [2, 1, 1], last: Math.abs(row) > 1 ? 1 : 2 },
        );
      }
    limbs(d, p, h, r);
    tail(d, p, r, h);
    skull(d, p, h, r);
    return { model: d, portrait: L * 0.61, locomotion: sprawl };
  }
}
export const crocodilians = registration(crocodilian, (digest) => new CrocodilianBuilder(digest));
