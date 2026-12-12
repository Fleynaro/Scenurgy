import { quadruped } from "@scenurgy/animations-pack/animals";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { AnimalBuilder, family, registration } from "../anatomy/provider";
import { Anatomy, add, fade, mix, mul, rgb } from "../anatomy/shape";
import { legs, tail } from "../anatomy/legs";
import { slider, dye, pigment, select, wear, type Values, variant } from "../anatomy/controls";
import { portrait, dress } from "./details";
const body = "Conformation",
  face = "Head",
  fur = "Coat";
const schema = {
  ...pigment,
  height: slider(body, "Withers (m)", 0.63, 0.15, 1.05),
  length: slider(body, "Back length", 1, 0.74, 1.75),
  chest: slider(body, "Brisket depth", 0.64),
  width: slider(body, "Rib breadth", 0.52),
  tuck: slider(body, "Abdominal tuck", 0.54),
  slope: slider(body, "Croup slope", 0.72),
  neck: slider(body, "Neck reach", 0.48),
  limb: slider(body, "Leg bone", 0.46),
  paws: slider(body, "Paw width", 0.58),
  stance: slider(body, "Rear angulation", 0.72),
  headSize: slider(face, "Head scale", 1, 0.73, 1.38),
  skull: slider(face, "Cheek breadth", 0.46),
  muzzle: slider(face, "Muzzle reach", 0.72),
  snout: slider(face, "Muzzle width", 0.47),
  stop: slider(face, "Forehead break", 0.42),
  earSize: slider(face, "Ear length", 0.64),
  ears: select(face, "Ear carriage", "erect", "drop", "rose", "button"),
  earSpread: slider(face, "Ear spread", 0.38),
  nose: dye("Nose", 0x211d20),
  pattern: select(
    fur,
    "Markings",
    "saddle",
    "solid",
    "points",
    "mantle",
    "patches",
    "speckled",
    "brindle",
    "wolf",
  ),
  mask: slider(fur, "Facial mask", 0.91),
  coverage: slider(fur, "Marking coverage", 0.56),
  blaze: slider(fur, "White blaze", 0),
  ruff: slider(fur, "Neck ruff", 0.62),
  fluff: slider(fur, "Furnishings", 0.35),
  socks: slider(fur, "Pale feet", 0.2),
  tailLength: slider(body, "Tail reach", 0.82),
  tailBrush: slider(fur, "Tail brush", 0.67),
  tailLift: slider(body, "Tail lift", 0.28),
  tailCurl: slider(body, "Tail curl", 0.11),
  collar: wear("Collar"),
  harness: wear("Tracking harness"),
  coat: wear("Weather coat"),
  webbing: dye("Strap colour", 0x773d30),
  cloth: dye("Coat fabric", 0x274d51),
};
export type Dog = Values<typeof schema>;
const breed = variant<Dog>;
export const dog = family({
  id: "dog",
  name: "Dog",
  description: "Shape the skull, chest, coat, ear leather and gait of a companion or working dog.",
  tags: ["собака", "овчарка", "canine", "pet", "shepherd", "puppy"],
  schema,
  examples: [
    breed("German Shepherd", "Upright ears, black saddle, tan cheeks and a sloping topline."),
    breed("Belgian Malinois", "Narrow fawn runner with a strong mask.", {
      pattern: "solid",
      base: 0xc48750,
      ruff: 0.24,
      fluff: 0.11,
      tailBrush: 0.3,
      width: 0.31,
      earSize: 0.48,
      tuck: 0.78,
    }),
    breed("White Swiss Shepherd", "Pale, heavily furnished shepherd.", {
      pattern: "solid",
      base: 0xede5d1,
      light: 0xfff9ef,
      mask: 0.07,
      ruff: 0.88,
      fluff: 0.68,
    }),
    breed("Labrador Retriever", "Broad yellow retriever with an otter tail.", {
      height: 0.57,
      pattern: "solid",
      mask: 0.14,
      ears: "drop",
      earSize: 0.35,
      base: 0xe7bc7b,
      width: 0.79,
      skull: 0.72,
      ruff: 0.24,
      muzzle: 0.5,
      tailLift: 0.53,
      tailBrush: 0.43,
    }),
    breed("Siberian Husky", "Grey double coat and a white blaze.", {
      height: 0.58,
      pattern: "wolf",
      mask: 0.32,
      base: 0xafb4ba,
      dark: 0x39404a,
      light: 0xfbf7ed,
      blaze: 0.6,
      iris: 0x80c5df,
      tailLift: 0.78,
      tailCurl: 0.62,
      earSize: 0.42,
    }),
    breed("Rottweiler", "Drop ears, rust points, strong barrel.", {
      height: 0.65,
      pattern: "points",
      base: 0x241f20,
      dark: 0x151416,
      light: 0xa85d31,
      ears: "drop",
      earSize: 0.34,
      skull: 0.89,
      width: 0.93,
      limb: 0.79,
      socks: 0.96,
      muzzle: 0.36,
      snout: 0.91,
    }),
    breed("Beagle", "Tricolour hound with a white flag.", {
      height: 0.37,
      ears: "drop",
      earSize: 0.85,
      mask: 0.21,
      blaze: 0.63,
      socks: 1,
      light: 0xf7f5e9,
      tailLift: 0.85,
      tailBrush: 0.24,
    }),
    breed("Dachshund", "Long red low-slung hound.", {
      height: 0.23,
      length: 1.72,
      chest: 0.96,
      headSize: 1.29,
      pattern: "solid",
      mask: 0.1,
      ears: "drop",
      base: 0x9d4f29,
      tailLift: 0.57,
      tailBrush: 0.13,
    }),
    breed("Doberman", "Black and tan, deep chest and tight tuck.", {
      height: 0.71,
      pattern: "points",
      base: 0x201e21,
      light: 0xc06d3a,
      socks: 1,
      tuck: 0.95,
      chest: 0.96,
      neck: 0.81,
      ruff: 0.07,
      fluff: 0.06,
      tailBrush: 0.09,
      ears: "button",
    }),
    breed("Border Collie", "Black coat with a high white blaze.", {
      height: 0.5,
      base: 0x27282c,
      light: 0xfffaf2,
      pattern: "mantle",
      blaze: 0.82,
      mask: 0.1,
      socks: 0.93,
      fluff: 0.76,
      ears: "button",
      tailBrush: 0.86,
    }),
    breed("Golden Retriever", "Long golden fringes and feathered tail.", {
      height: 0.59,
      pattern: "solid",
      base: 0xd69945,
      mask: 0.09,
      ears: "drop",
      fluff: 0.8,
      ruff: 0.86,
      skull: 0.7,
      tailLift: 0.54,
      tailBrush: 0.88,
    }),
    breed("Welsh Corgi", "Large ears, white bib and short legs.", {
      height: 0.29,
      length: 1.59,
      headSize: 1.3,
      pattern: "solid",
      mask: 0.15,
      base: 0xc97835,
      light: 0xfff9e6,
      blaze: 0.6,
      earSize: 0.86,
      tailLength: 0.12,
      chest: 0.82,
      socks: 1,
    }),
    breed("Dalmatian", "White spotted running hound.", {
      height: 0.58,
      pattern: "speckled",
      mask: 0.1,
      ears: "drop",
      base: 0xf3eee3,
      light: 0xfff8f0,
      tailBrush: 0.17,
      fluff: 0.03,
    }),
    breed("Pug", "Compact fawn, folded ears and a curled tail.", {
      height: 0.3,
      length: 0.82,
      ears: "button",
      mask: 1,
      muzzle: 0.01,
      skull: 0.96,
      snout: 0.9,
      eyeSize: 1.3,
      pattern: "solid",
      tailLift: 1,
      tailCurl: 1,
      tailLength: 0.49,
      width: 0.83,
    }),
    breed("French Bulldog", "Upright bat ears above a short face.", {
      height: 0.31,
      length: 0.86,
      base: 0x655442,
      pattern: "brindle",
      muzzle: 0.02,
      snout: 1,
      skull: 1,
      tailLength: 0.04,
      earSpread: 0.71,
      width: 1,
      limb: 0.83,
    }),
    breed("Chihuahua", "Tiny, fine-legged and large-eared.", {
      height: 0.19,
      length: 0.86,
      headSize: 1.26,
      mask: 0.1,
      earSize: 0.9,
      earSpread: 0.85,
      pattern: "solid",
      limb: 0.13,
      eyeSize: 1.29,
      muzzle: 0.27,
      tailLift: 0.81,
    }),
    breed("Shiba Inu", "Compact red spitz and curled brush.", {
      height: 0.4,
      length: 0.89,
      mask: 0.07,
      pattern: "solid",
      base: 0xd37c33,
      light: 0xfbeed5,
      earSize: 0.39,
      tailLift: 0.98,
      tailCurl: 0.91,
      tailLength: 0.64,
    }),
    breed("Great Dane", "Tall harlequin with pendulous ears.", {
      height: 0.85,
      pattern: "patches",
      base: 0xf3eee6,
      ears: "drop",
      mask: 0.21,
      headSize: 0.94,
      snout: 0.86,
      chest: 0.88,
      tailBrush: 0.1,
    }),
    breed("Greyhound", "Deep brisket, tucked flanks and fine limbs.", {
      height: 0.73,
      tuck: 1,
      chest: 0.87,
      limb: 0.12,
      paws: 0.12,
      muzzle: 0.98,
      ears: "rose",
      ruff: 0.04,
      fluff: 0.06,
      pattern: "brindle",
      tailBrush: 0.04,
    }),
    breed("Search dog", "Weather coat, collar and tracking harness.", {
      collar: true,
      harness: true,
      coat: true,
      cloth: 0xb54b1b,
    }),
  ],
});
export class DogBuilder extends AnimalBuilder<Dog> {
  constructor(digest: string) {
    super(digest, dog);
  }
  /** @param p - Metric and normalized shape controls, independent of breed names. */
  anatomy(p: Dog) {
    const h = p.height,
      L = h * p.length,
      w = h * (0.141 + 0.089 * p.width + 0.023 * p.fluff);
    const hip: V = [0, h * (0.84 - 0.138 * p.slope), -0.43 * L],
      fore: V = [0, 0.772 * h, 0.38 * L];
    const d = new Anatomy(
      [0, h * 0.765, 0],
      [1.73 * w, 0.39 * h, L],
      h,
      31 * (h / 0.63) ** 3 * p.length * (0.74 + p.width * 0.5),
    );
    const base = rgb(p.base),
      dark = rgb(p.dark),
      light = rgb(p.light);
    const head: V = add(fore, [0, h * (0.34 + 0.195 * p.neck), h * (0.235 + 0.14 * p.neck)]);
    const r = h * p.headSize * (0.122 + 0.057 * p.skull),
      neck: V = add(fore, [0, 0.109 * h, 0.051 * h]);
    d.joint("neck", "root", neck);
    d.joint("head", "neck", head);
    // Bind-space pigment follows the fur as the creature moves. Sampling
    // density changes with LOD, never the coordinates of the pattern itself.
    d.loft(
      "trunk",
      "trunk",
      "body",
      "fur",
      (t, x, y, point) => {
        const noise = Math.sin(p.seed + (point[2] * 31) / h + 2 * y) * Math.cos(x * 11 + y * 8);
        const line = 1 - p.coverage * 2.25 + 3 * (t - 0.43) ** 2 + 0.12 * noise;
        const markings = {
          saddle: fade(5 * (y - line)),
          mantle: fade(6 * (y + 0.36)),
          wolf: fade(y * 1.3 + 0.37),
          solid: 0,
          points: fade(y + 0.65),
          brindle: fade(3 * Math.cos(t * 93 + y * 6 + noise)),
          patches: fade(3 * noise + 0.2),
          speckled: fade(
            7 * (Math.sin(t * 59 + y * 4) * Math.sin(y * 19 + x * 13 + p.seed) - 0.53),
          ),
        };
        const v = mix(base, dark, markings[p.pattern]);
        return mul(mix(v, light, fade((-y - 0.43) * 1.7)), 1 - p.variation * 0.24 * (1 + noise));
      },
      [
        [add(hip, [0, 0, -0.24 * h]), 0, 0, "root"],
        [add(hip, [0, 0, -0.16 * h]), w * 0.84, h * 0.182, "root"],
        [hip, w, h * 0.227, "root"],
        [
          [0, h * (0.736 + 0.083 * p.tuck), -0.16 * L],
          w * 0.85,
          h * (0.21 - 0.069 * p.tuck),
          "root",
        ],
        [[0, h * 0.755, 0.15 * L], w, h * (0.197 + 0.086 * p.chest), "root"],
        [fore, 1.04 * w, h * (0.194 + 0.101 * p.chest), "root"],
        [add(fore, [0, -0.034 * h, 0.187 * h]), 0.7 * w, h * 0.179, "root"],
        [add(fore, [0, -0.021 * h, 0.24 * h]), 0, 0, "root"],
      ],
      {
        axis: [0, 0, 1],
        sides: [42, 22, 12],
        steps: [9, 4, 2],
        relief: (t, a) => 0.013 * p.fluff * Math.sin(43 * a + t * 12 + p.seed),
      },
    );
    d.loft(
      "neck",
      "neck",
      "body",
      "fur",
      (t, _, y) =>
        mix(mix(base, light, fade(-y + 0.21)), dark, fade((y - 0.28) * 1.6) * (1 - t) * p.coverage),
      [
        [add(fore, [0, -0.11 * h, 0]), 0, 0, "root"],
        [neck, w * 0.95, w * 1.12, "neck"],
        [mix(neck, head, 0.42), h * (0.125 + 0.071 * p.ruff), h * (0.129 + 0.092 * p.ruff), "neck"],
        [mix(neck, head, 0.83), r * 1.03, r * 1.14, "head"],
        [head, r * 0.86, r * 0.78, "head"],
        [add(head, [0, r * 0.63, 0]), 0, 0, "head"],
      ],
      { sides: [26, 14, 8] },
    );
    legs(d, {
      fore,
      hind: hip,
      lane: w * 0.67,
      radius: h * (0.093 + 0.051 * p.limb),
      pad: h * (0.049 + 0.033 * p.paws),
      stance: 0.056 + 0.133 * p.stance,
      bend: 0.139,
      upper: mix(base, dark, 0.44 * p.coverage),
      lower: p.pattern === "points" ? light : base,
      toes: mix(base, light, p.socks),
      foot: "paw",
    });
    const points: V[] = [add(hip, [0, 0.113 * h, -0.14 * h])];
    let cursor = points[0] ?? hip;
    for (let i = 0; i < 8; i++) {
      const angle = (p.tailLift - 0.62) * 2.76 + (i / 7) ** 1.7 * (0.52 + 3.27 * p.tailCurl);
      const step = (h * (0.09 + 0.89 * p.tailLength)) / 8;
      cursor = add(cursor, [0, step * Math.sin(angle), -step * Math.cos(angle)]);
      points.push(cursor);
    }
    tail(d, points, h * (0.022 + 0.068 * p.tailBrush), [
      base,
      p.pattern === "solid" ? light : dark,
    ]);
    portrait(d, p, head, r);
    dress(d, p, fore, hip, neck, head, w);
    return { model: d, portrait: r * 2.13, locomotion: quadruped };
  }
}
export const dogs = registration(dog, (digest) => new DogBuilder(digest));
