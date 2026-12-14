import { quadruped } from "@scenurgy/animations-pack/animals";
import { mammal, mammalControls } from "../anatomy/mammal";
import { AnimalBuilder, family, registration } from "../anatomy/provider";
import { rgb, fade, mix, mul, add, sides } from "../anatomy/shape";
import { slider, dye, select, type Values, variant } from "../anatomy/controls";
const coat = "Coat",
  face = "Face";
const schema = {
  ...mammalControls,
  back: slider("Skeleton", "Hip to shoulder", 0.98, 0.61, 1.22),
  neck: slider("Skeleton", "Neck length", 0.17),
  pitch: slider("Skeleton", "Neck elevation", 0.24),
  headSize: slider(face, "Skull size", 1.14, 0.71, 1.27),
  chest: slider("Skeleton", "Chest breadth", 0.76),
  limb: slider("Skeleton", "Leg thickness", 0.79),
  foot: slider("Skeleton", "Foot size", 0.86),
  undercoat: slider(coat, "Undercoat", 0.76),
  base: dye("Ground", 0xd67a2f),
  dark: dye("Marking", 0x241f19),
  light: dye("Bib", 0xfce3be),
  iris: dye("Iris", 0xd79f26),
  muzzle: slider(face, "Muzzle length", 0.19),
  whiskers: slider(face, "Whisker rows", 4, 0, 6, 1),
  tufts: slider(face, "Ear tip tufts", 0),
  mane: slider(coat, "Ruff depth", 0),
  maneColor: dye("Ruff", 0x87462c),
  pattern: select(coat, "Pattern", "tiger", "rosettes", "leopard", "solid", "tabby", "patches"),
  frequency: slider(coat, "Marking frequency", 11, 4, 15, 1),
  contrast: slider(coat, "Contrast", 0.96),
  spacing: slider(coat, "Marking breadth", 0.58),
};
type Felid = Values<typeof schema>;
const cat = variant<Felid>;
export const felid = family({
  id: "felid",
  name: "Feline",
  description: "Digitigrade paws, vibrissae, tufted ears, patterned flanks and an optional mane.",
  tags: ["кот", "кошка", "лев", "тигр", "рысь", "cat", "tiger", "lion", "leopard", "lynx"],
  schema,
  examples: [
    cat("Bengal tiger", "Black tapering stripes on burnt orange."),
    cat("African lion", "Large dark mane on a pale body.", {
      pattern: "solid",
      height: 1.12,
      base: 0xc79857,
      mane: 1,
      chest: 0.86,
      breadth: 0.79,
      neck: 0.34,
      limb: 0.94,
    }),
    cat("Leopard", "Dark open-centred rosettes.", {
      pattern: "rosettes",
      base: 0xc79246,
      height: 0.68,
      tailLength: 0.96,
      frequency: 8,
    }),
    cat("Cheetah", "Long lower limbs, slim waist and black spots.", {
      pattern: "leopard",
      height: 0.86,
      chest: 0.37,
      limb: 0.13,
      waist: 0.92,
      barrel: 0.29,
      headSize: 0.78,
      base: 0xdbb366,
      tailLength: 1,
      frequency: 12,
    }),
    cat("Eurasian lynx", "Ear tassels and short black-tipped tail.", {
      height: 0.6,
      pattern: "leopard",
      tailLength: 0.12,
      tufts: 0.94,
      earSize: 0.71,
      limb: 0.48,
      base: 0xb68c67,
      mane: 0.19,
      maneColor: 0xd7be8e,
      frequency: 6,
      contrast: 0.61,
    }),
    cat("Snow leopard", "Long raised tail and pale rosettes.", {
      height: 0.61,
      base: 0xbbb9ad,
      light: 0xe6e5d6,
      dark: 0x3b3b3f,
      pattern: "rosettes",
      frequency: 6,
      tailLength: 1,
      tailLift: 0.74,
      foot: 0.94,
    }),
    cat("Black panther", "Melanistic, faint black-on-black markings.", {
      height: 0.68,
      pattern: "rosettes",
      base: 0x2a2525,
      dark: 0x0c0c0c,
      light: 0x363330,
      undercoat: 0.11,
      throat: 0.03,
      iris: 0xfad15f,
    }),
    cat("Mackerel tabby", "Compact domestic cat with green eyes.", {
      height: 0.27,
      headSize: 1.09,
      base: 0x988379,
      light: 0xece5ce,
      iris: 0x91b869,
      pattern: "tabby",
      tailLift: 0.9,
      earSize: 0.71,
      spacing: 0.38,
      foot: 0.43,
    }),
    cat("Calico", "Tricolour patches and a pale bib.", {
      height: 0.26,
      pattern: "patches",
      base: 0xda8741,
      light: 0xf6eee7,
      iris: 0xd8bc55,
      muzzle: 0.09,
      headSize: 1.08,
      tailLift: 0.75,
    }),
  ],
});
export class FelidBuilder extends AnimalBuilder<Felid> {
  constructor(digest: string) {
    super(digest, felid);
  }
  /** @param p - Feline dimensions. Markings in trunk coordinates can
   * stretch over the loin without sliding when the skeleton is posed. */
  anatomy(p: Felid) {
    const base = rgb(p.base),
      dark = rgb(p.dark),
      light = rgb(p.light);
    const { d, head, at, R, span } = mammal(p, "paw", (t, x, y) => {
      const u = p.frequency * t + 0.177 * Math.sin(y * 7 + p.seed * 0.01) + x * 0.26,
        v = 2.3 * y + 0.18 * Math.sin(u * 4.7);
      const distance = Math.hypot(u - Math.round(u), v - Math.round(v));
      const stripe = Math.abs(Math.sin(Math.PI * u));
      const thickness = 0.26 + p.spacing * 0.41;
      const signed = {
        tiger: thickness + 0.26 * y - stripe,
        tabby: thickness - 0.11 - stripe,
        rosettes: 0.102 - Math.abs(distance - thickness * 0.54),
        leopard: thickness * 0.53 - distance,
        solid: -1,
        patches: Math.sin(u * 1.39 + v + x * 3.9),
      }[p.pattern];
      const field = p.pattern === "patches" ? mix(base, light, fade(-signed * 3)) : base;
      return mul(
        mix(field, dark, p.contrast * fade(0.5 + signed * 8)),
        1 - p.variation * 0.13 * (1 + Math.cos(u * 3.4 + y)),
      );
    });
    for (const [s, side] of sides) {
      const c = add(at(s * 0.33, -0.34, 0.49), [0, 0, span * 0.76]);
      d.oval(side + "Pad", "cheek", "muzzle", "fur", light, c, mul([0.37, 0.266, 0.31], R), "head");
      for (let i = 0; i < p.whiskers; i++) {
        const f = (i + 0.5) / p.whiskers - 0.5,
          start = add(c, mul([s * 0.13, f * 0.27, 0.18], R));
        const end = add(start, mul([s * (0.87 + 0.13 * Math.cos(i)), f * 0.48, -0.31], R));
        // Use an upright width guide since the whisker travels almost along X.
        d.loft(
          side + "Whisker" + String(i),
          "whisker",
          side + "Pad",
          "horn",
          light,
          [
            [start, 0, 0, "head"],
            [add(start, mul([s * 0.31, 0.1 * f, 0], R)), 0.012 * R, 0.012 * R, "head"],
            [end, 0, 0, "head"],
          ],
          { last: 0, width: [0, 1, 0], sides: [5, 4, 4], steps: [3, 1, 1] },
        );
      }
      if (p.tufts) {
        const ear = side + "Ear",
          h = R * (0.58 + 0.69 * p.earSize),
          base = at(s * 0.54, 0.62, -0.13);
        const delta = mul([s * (0.39 + p.earAngle * 0.69), 1.1 - 0.64 * p.earAngle, -0.24], h),
          tip = add(base, delta);
        d.loft(
          side + "Tuft",
          "tuft",
          ear,
          "fur",
          dark,
          [
            [add(base, mul(delta, 0.71)), 0, 0, ear],
            [tip, 0.086 * R, 0.09 * R, ear],
            [add(tip, mul([s * 0.08, p.tufts * 0.59, -0.21], R)), 0, 0, ear],
          ],
          { last: 1 },
        );
      }
    }
    // A radial fan of tapered locks hangs from the skull, not from a floating
    // rigid disk. Culling alternate locks at mid LOD leaves the main ruff.
    if (p.mane) {
      const mane = rgb(p.maneColor),
        center = at(0, -0.18, -0.64),
        scale = R * (1 + 0.61 * p.mane);
      d.oval("mane", "mane", "neck", "fur", mane, center, [scale, scale * 1.07, R * 0.77], "head");
      for (let i = 0; i < 22; i++) {
        const a = (2 * Math.PI * i) / 22,
          x = Math.sin(a),
          y = Math.cos(a),
          v = mul([x, y, -0.08], scale);
        d.loft(
          "mane." + String(i),
          "tuft",
          "mane",
          "fur",
          mul(mane, 0.89 + 0.09 * Math.cos(9 * i)),
          [
            [head, 0, 0, "head"],
            [add(center, mul(v, 0.84)), 0.24 * scale, 0.41 * R, "head"],
            [add(add(center, mul(v, 1.14)), [0, -0.23 * scale, -0.3 * R]), 0, 0, "head"],
          ],
          {
            width: [0, 0, 1],
            axis: [x, y, 0],
            last: i % 2 ? 0 : 1,
            sides: [9, 6, 4],
            steps: [2, 1, 1],
          },
        );
      }
    }
    return { model: d, portrait: R * 2.42, locomotion: quadruped };
  }
}
export const felids = registration(felid, (digest) => new FelidBuilder(digest));
