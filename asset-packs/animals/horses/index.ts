import { quadruped } from "@scenurgy/animations-pack/animals";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { AnimalBuilder, family, registration } from "../anatomy/provider";
import { Anatomy, add, fade, mix, mul, rgb, sides } from "../anatomy/shape";
import { eyes, mouth } from "../anatomy/face";
import { legs, tail } from "../anatomy/legs";
import { slider, dye, pigment, select, wear, type Values, variant } from "../anatomy/controls";
import { maneFall } from "./mane";
import { equineFace } from "./profile";
import { tack } from "./tack";

const form = "Conformation",
  hair = "Mane & tail",
  head = "Head";
const schema = {
  ...pigment,
  base: dye("Coat", 0x92532d),
  dark: dye("Points", 0x281f20),
  light: dye("Pale markings", 0xf3e2c7),
  height: slider(form, "Withers (m)", 1.61, 0.72, 2.1),
  length: slider(form, "Back length", 1, 0.78, 1.24),
  barrel: slider(form, "Barrel girth", 0.54),
  chest: slider(form, "Chest width", 0.58),
  slope: slider(form, "Croup slope", 0.26),
  neckReach: slider(form, "Neck length", 0.56),
  neckArch: slider(form, "Crest arch", 0.57),
  throat: slider(form, "Throat depth", 0.4),
  bone: slider(form, "Cannon bone", 0.46),
  pastern: slider(form, "Pastern angle", 0.55),
  hoof: slider(form, "Hoof width", 0.55),
  headSize: slider(head, "Head scale", 1, 0.81, 1.19),
  bridge: slider(head, "Nasal bridge", 0.48),
  ear: slider(head, "Ear height", 0.55),
  blaze: slider(head, "Blaze width", 0.08),
  snip: slider(head, "Pale muzzle patch", 0.12),
  muzzle: dye("Muzzle", 0x503938),
  mane: slider(hair, "Mane length", 0.46),
  crest: slider(hair, "Mane volume", 0.55),
  forelock: slider(hair, "Forelock", 0.5),
  tailLength: slider(hair, "Tail reach", 0.87),
  tailBrush: slider(hair, "Tail brush", 0.56),
  maneColor: dye("Mane and tail", 0x241d1f),
  hoofColor: dye("Hooves", 0x514844),
  sock: slider("Markings", "Stockings", 0.07),
  pattern: select("Markings", "Pattern", "plain", "pinto", "dapple", "leopard", "striped"),
  saddle: wear("Saddle"),
  bridle: wear("Bridle"),
  blanket: wear("Saddle cloth"),
  seat: slider("Integrated clothing", "Seat depth", 0.61),
  leather: dye("Leather", 0x552d1c),
  cloth: dye("Cloth", 0x304356),
};
export type Horse = Values<typeof schema>;
const breed = variant<Horse>;
export const horse = family({
  id: "horse",
  name: "Horse",
  description: "Equine conformation, markings, mane, articulated hooves and optional riding tack.",
  tags: ["лошадь", "pony", "stallion", "mare", "saddle", "equine", "zebra"],
  schema,
  examples: [
    breed("Bay", "Warm bay, dark stockings and black mane."),
    breed("Trail mount", "Leather tack and teal saddle cloth.", {
      bridle: true,
      saddle: true,
      blanket: true,
      blaze: 0.36,
    }),
    breed("Arabian", "Dished face and arched crest.", {
      height: 1.49,
      length: 0.9,
      neckArch: 0.92,
      bridge: 0.12,
      bone: 0.28,
      base: 0xd7d1c5,
      maneColor: 0xe4d9c4,
      pattern: "dapple",
    }),
    breed("Clydesdale", "Heavy bone and broad hooves.", {
      height: 1.85,
      barrel: 0.91,
      chest: 0.92,
      bone: 1,
      hoof: 1,
      throat: 0.86,
      blaze: 0.73,
      sock: 1,
    }),
    breed("Friesian", "Black coat, heavy fall of hair.", {
      base: 0x241f21,
      neckArch: 0.86,
      mane: 0.98,
      crest: 0.92,
      forelock: 0.84,
      tailBrush: 0.82,
    }),
    breed("Shetland pony", "Stocky little pony.", {
      height: 0.94,
      length: 1.16,
      headSize: 1.18,
      barrel: 0.94,
      mane: 0.9,
      neckReach: 0.14,
      pattern: "pinto",
      base: 0x8d4325,
    }),
    breed("Palomino", "Honey coat with flaxen mane.", {
      base: 0xc89042,
      maneColor: 0xf2dfac,
      blaze: 0.54,
      sock: 0.61,
    }),
    breed("Appaloosa", "Spotted hindquarters.", {
      pattern: "leopard",
      base: 0xb37347,
      blaze: 0.44,
    }),
    breed("Thoroughbred", "Fine-boned athletic racehorse.", {
      height: 1.68,
      barrel: 0.28,
      chest: 0.29,
      mane: 0.12,
      crest: 0.21,
      bone: 0.28,
      base: 0x5e331f,
      tailBrush: 0.37,
    }),
    breed("Plains zebra", "Short mane, contrast stripes.", {
      height: 1.37,
      pattern: "striped",
      base: 0xece8d8,
      dark: 0x211f20,
      mane: 0.05,
      ear: 0.87,
      tailBrush: 0.26,
      tailLength: 0.7,
    }),
  ],
});
export class HorseBuilder extends AnimalBuilder<Horse> {
  /** @param digest - Current provider package.
   * @param inspection - Opt in to the articulated Models revision. The
   * existing 1.0.0 world operation must reconstruct its sealed inventory. */
  constructor(
    digest: string,
    private readonly inspection = false,
  ) {
    super(digest, horse);
  }
  /** @param p - Complete conformation and tack. The horse reference sets
   * relative landmarks: high haunch, long distal legs, rising crest and a
   * downward hanging tail ending above the fetlocks. */
  anatomy(p: Horse) {
    const h = p.height,
      L = h * p.length,
      w = h * (0.119 + 0.077 * p.chest),
      depth = h * (0.161 + 0.102 * p.barrel);
    const hip: V = [0, h * (0.822 - 0.06 * p.slope), -0.365 * L],
      fore: V = [0, 0.772 * h, 0.343 * L];
    const d = new Anatomy(
      [0, 0.77 * h, 0],
      [1.87 * w, 1.72 * depth, 0.96 * L],
      h,
      490 * (h / 1.61) ** 3 * p.length * (0.75 + p.barrel * 0.46),
    );
    const base = rgb(p.base),
      dark = rgb(p.dark),
      light = rgb(p.light),
      mane = rgb(p.maneColor);
    // Independent axial pivots keep shoulder and rump roll local to
    // the skin. Hoof IK, saddle seat and tail retain their original root.
    const pelvis = this.inspection ? "pelvis" : "root";
    const chest = this.inspection ? "chest" : "root";
    if (this.inspection) {
      d.joint(pelvis, "root", hip);
      d.joint(chest, "root", fore);
    }
    const mottling = this.inspection ? 0.035 : 0.13;
    // Use the same bind-space field on the shoulder, neck and croup. Hair
    // and individual points are separate substances and keep their own tint.
    function paint(t: number, x: number, y: number, point: V) {
      const u = point[2] / h,
        v = point[1] / h,
        n = Math.sin(u * 19 + p.seed) * Math.sin(v * 22 + x * 4);
      const pattern = {
        plain: base,
        pinto: mix(base, light, fade(n * 4 + 0.12)),
        dapple: mix(base, dark, 0.36 * fade(2 * n)),
        striped: mix(base, dark, fade(Math.sin(u * 76 + v * 13 + 2 * n) * 4 + 0.5)),
        leopard: mix(
          base,
          mix(light, dark, fade((Math.sin(u * 72) * Math.cos(v * 69 + x * 8) - 0.71) * 7)),
          fade(-u * 7),
        ),
      };
      return mul(pattern[p.pattern], 1 - p.variation * mottling * (1 + Math.sin(t * 86 + y * 63)));
    }
    d.loft(
      "barrel",
      "trunk",
      "body",
      "fur",
      paint,
      [
        [add(hip, [0, 0, -0.215 * h]), 0, 0, pelvis],
        [add(hip, [0, -0.03 * h, -0.172 * h]), 0.86 * w, depth * 0.83, pelvis],
        [hip, w * 1.16, depth, pelvis],
        [[0, 0.786 * h, -0.14 * L], w * 0.91, depth * 0.77, "root"],
        [[0, 0.742 * h, 0.073 * L], 1.04 * w, 1.06 * depth, "root"],
        [fore, w * 1.11, depth * 1.04, chest],
        [add(fore, [0, -0.022 * h, 0.139 * h]), w * 0.73, depth * 0.76, chest],
        [add(fore, [0, 0, 0.177 * h]), 0, 0, chest],
      ],
      { axis: [0, 0, 1], sides: [34, 18, 10], steps: [10, 4, 2] },
    );
    const neck = add(fore, [0, h * 0.095, 0]),
      poll = add(neck, [0, h * (0.244 + 0.195 * p.neckReach), h * (0.178 + 0.154 * p.neckReach)]);
    const crest = add(mix(neck, poll, 0.56), [0, 0.081 * h * p.neckArch, -0.053 * h * p.neckArch]);
    d.joint("neck", "root", neck);
    d.joint("head", "neck", poll);
    d.loft(
      "neck",
      "neck",
      "body",
      "fur",
      paint,
      [
        [add(fore, [0, -0.112 * h, -0.14 * h]), 0, 0, chest],
        [neck, 0.99 * w, 0.219 * h, "neck"],
        [crest, 0.7 * w, h * (0.102 + 0.055 * p.throat), "neck"],
        [poll, w * 0.49, 0.082 * h, "head"],
        [add(poll, [0, 0.059 * h, 0.06 * h]), 0, 0, "head"],
      ],
      { sides: [28, 14, 8], steps: [8, 4, 2] },
    );
    if (this.inspection) maneFall(d, p, neck, crest, poll, w);
    // Retain the sealed World geometry: overlap locks on the dorsal curve. Each one follows the neck at its
    // proximal edge, shortening in towards the poll and leaning to one side.
    else
      for (let i = 0; i < 19; i++) {
        const t = i / 18,
          bone = t > 0.79 ? "head" : "neck";
        const from = add(mix(neck, poll, t), [
          0,
          h * (0.114 + 0.057 * p.neckArch * Math.sin(Math.PI * t) - 0.061 * t),
          h * (-0.14 + 0.067 * t),
        ]);
        const fall = h * (0.05 + 0.19 * p.mane) * (0.92 + 0.08 * Math.cos(i * 9 + p.seed));
        const offset = (x: number, y: number, z: number) => add(from, [x * w, y * fall, z * h]);
        d.loft(
          "mane." + String(i),
          "mane",
          "neck",
          "fur",
          mul(mane, 0.72 + 0.26 * Math.sin(i) ** 2),
          [
            [offset(0, -0.29, 0.022), 0, 0, bone],
            [from, w * (0.12 + p.crest * 0.15), 0.035 * h, bone],
            [offset(0.48, 0.11, -0.026), 0.021 * h, 0.031 * h, bone],
            [offset(0.75, -0.41, -0.055), 0.012 * h, 0.025 * h, bone],
            [offset(0.79, -1, -0.089), 0, 0, bone],
          ],
          {
            last: i % 3 === 0 ? 2 : i % 2 === 0 ? 1 : 0,
            width: [0, 0, 1],
            sides: [8, 6, 4],
            steps: [2, 2, 1],
          },
        );
      }
    legs(d, {
      fore,
      hind: hip,
      lane: w * 0.66,
      radius: h * (0.083 + 0.049 * p.bone),
      pad: h * (0.036 + 0.029 * p.hoof),
      stance: 0.066 + 0.085 * p.pastern,
      bend: 0.137,
      upper: base,
      lower: mix(dark, light, p.sock),
      toes: rgb(p.hoofColor),
      foot: "hoof",
    });
    const points = Array.from({ length: 10 }, (_, i): V => {
      const t = i / 9;
      return add(hip, [
        0,
        h * (0.104 - t * (0.36 + 0.467 * p.tailLength)),
        h * (-0.139 - 0.118 * Math.sin((t * Math.PI) / 2) - 0.044 * t),
      ]);
    });
    tail(d, points, h * (0.024 + 0.052 * p.tailBrush), [mane, mul(mane, 0.68)]);
    const r = 0.099 * h * p.headSize,
      pt = (x: number, y: number, z: number) => add(poll, mul([x, y, z], r));
    if (this.inspection) {
      equineFace(d, p, poll, r);
      // The refitted bridle follows the muzzle in its own inclined frame.
      tack(d, { ...p, bridle: false }, fore, hip, poll, r, w, depth);
      return { model: d, locomotion: quadruped, portrait: r * 3.75 };
    }
    d.loft(
      "head",
      "head",
      "neck",
      "fur",
      (t, x, y) =>
        mix(
          mix(base, rgb(p.muzzle), fade((t - 0.6) * 3)),
          light,
          fade((p.blaze * 0.55 - Math.abs(x)) * 7) * fade(2 * y) +
            fade((t - 0.96) * 22) * p.snip * (1 - fade(2 * y)),
        ),
      [
        [pt(0, 0, -0.69), 0, 0, "head"],
        [pt(0, 0.05, -0.14), r * 0.79, r * 0.84, "head"],
        [pt(0, -0.14, 0.59), r * 0.86, r * 1.08, "head"],
        [pt(0, -0.48, 1.24), r * 0.72, r * 0.86, "head"],
        [pt(0, -0.96 + p.bridge * 0.31, 1.81), r * 0.55, r * 0.65, "head"],
        [pt(0, -1.45, 2.49), r * 0.61, r * 0.54, "head"],
        [pt(0, -1.63, 2.94), r * 0.54, r * 0.42, "head"],
        [pt(0, -1.74, 3.17), 0, 0, "head"],
      ],
      { axis: [0, 0, 1], sides: [28, 16, 8], steps: [6, 3, 2] },
    );
    eyes(
      d,
      pt(0.789 * p.eyeSpacing, 0.05, 0.94),
      0.139 * r * p.eyeSize,
      rgb(p.iris),
      dark,
      "fur",
      0.74,
    );
    for (const [s, side] of sides) {
      const id = side + "Ear",
        root = pt(s * 0.45, 0.56, 0.14);
      d.joint(id, "head", root);
      d.loft(
        id,
        "ear",
        "head",
        "fur",
        (_, x, y) => mix(base, dark, fade((-y + Math.abs(x)) * 1.3)),
        [
          [root, 0, 0, id],
          [pt(s * 0.52, 0.887, 0.14), 0.256 * r, 0.155 * r, id],
          [pt(s * 0.61, 1.13 + 0.28 * p.ear, 0.24), 0.202 * r, 0.101 * r, id],
          [pt(s * 0.7, 1.34 + 0.78 * p.ear, 0.48), 0, 0, id],
        ],
        { axis: [0, 1, 0] },
      );
      d.oval(
        side + "Nostril",
        "nostril",
        "head",
        "nose",
        dark,
        pt(s * 0.455, -1.51, 2.95),
        [0.128 * r, 0.171 * r, 0.153 * r],
        "head",
      );
    }
    d.loft("forelock", "mane", "head", "fur", mane, [
      [pt(0, 0.69, -0.41), 0, 0, "head"],
      [pt(0, 0.91, 0.26), 0.39 * r, 0.15 * r, "head"],
      [pt(-0.11, 0.83, 0.82), 0.32 * r, 0.13 * r, "head"],
      [pt(-0.31, 0.57 - p.forelock * 0.57, 1.11 + p.forelock * 0.49), 0, 0, "head"],
    ]);
    mouth(d, pt(0, -1.829, 2.23), 0.817 * r, 0.562 * r, rgb(p.muzzle), rgb(p.tongue), "fur", false);
    tack(d, p, fore, hip, poll, r, w, depth);
    return { model: d, locomotion: quadruped, portrait: r * 3.58 };
  }
}
export const horses = registration(horse, (digest) => new HorseBuilder(digest));

/** Gallery-only revision; never exported as a second species or World pin. */
export const horseInspection = registration(horse, (digest) => new HorseBuilder(digest, true));
