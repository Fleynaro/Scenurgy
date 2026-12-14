import { quadruped } from "@scenurgy/animations-pack/animals";
import { mammal, mammalControls, type Cranium } from "../anatomy/mammal";
import { AnimalBuilder, family, registration } from "../anatomy/provider";
import { rgb, fade, mix, mul, add, sides, type Ring } from "../anatomy/shape";
import { slider, dye, select, type Values, variant } from "../anatomy/controls";
const coat = "Coat",
  rack = "Crown",
  form = "Skeleton";
const schema = {
  ...mammalControls,
  height: slider(form, "Withers (m)", 1.21, 0.33, 2.12),
  back: slider(form, "Hip to shoulder", 0.91, 0.61, 1.22),
  neck: slider(form, "Neck length", 0.57),
  pitch: slider(form, "Neck elevation", 0.68),
  muzzle: slider("Face", "Muzzle length", 0.84),
  limb: slider(form, "Leg thickness", 0.26),
  tailLength: slider(form, "Tail length", 0.14),
  base: dye("Ground", 0xb17441),
  dark: dye("Points", 0x432b1e),
  horn: dye("Horn", 0xba976a),
  pattern: select(coat, "Marking", "plain", "spotted", "belt", "piebald", "saddle"),
  contrast: slider(coat, "Contrast", 0.81),
  crown: select(rack, "Type", "antler", "horn", "none"),
  tines: slider(rack, "Tines per side", 4, 1, 7, 1),
  reach: slider(rack, "Beam length", 0.69),
  spread: slider(rack, "Lateral sweep", 0.63),
  curl: slider(rack, "Backward curl", 0.41),
  thickness: slider(rack, "Base diameter", 0.53),
  ridging: slider(rack, "Rings", 0.21),
};
type Ruminant = Values<typeof schema>;
const kind = variant<Ruminant>;
export const ruminant = family({
  id: "ruminant",
  name: "Cloven-hoofed mammal",
  description:
    "Shape a browsing or grazing mammal with cloven hooves, articulated ears, antlers or paired horns.",
  tags: ["олень", "лань", "коза", "антилопа", "корова", "deer", "antelope", "goat", "cattle"],
  schema,
  examples: [
    kind("Red stag", "Branched antlers and a warm reddish mantle."),
    kind("Fallow doe", "Spotted sides and no rack.", {
      height: 0.82,
      crown: "none",
      pattern: "spotted",
      base: 0xbb885c,
      light: 0xffe7c5,
      earSize: 0.71,
      foot: 0.42,
    }),
    kind("Roe buck", "Slender, short upward beams.", {
      height: 0.7,
      neck: 0.42,
      limb: 0.12,
      tines: 2,
      reach: 0.28,
      spread: 0.2,
      curl: 0.11,
      headSize: 1.13,
    }),
    kind("Wapiti", "Tall with long sweeping branches.", {
      height: 1.52,
      reach: 1,
      tines: 6,
      spread: 0.81,
      base: 0xaa8865,
      dark: 0x412d21,
      chest: 0.76,
      limb: 0.47,
      tailLength: 0.07,
    }),
    kind("Springbok", "Fine curved horns and a lateral dark stripe.", {
      height: 0.73,
      crown: "horn",
      pattern: "belt",
      spread: 0.31,
      curl: 0.46,
      thickness: 0.18,
      reach: 0.53,
      ridging: 0.94,
      horn: 0x322b24,
      limb: 0.09,
      base: 0xd7a261,
      light: 0xefe6cd,
    }),
    kind("Alpine ibex", "Tall backward curling ridged horns.", {
      height: 0.91,
      crown: "horn",
      neck: 0.31,
      chest: 0.74,
      barrel: 0.84,
      limb: 0.54,
      spread: 0.46,
      curl: 0.87,
      reach: 0.95,
      thickness: 0.91,
      ridging: 1,
      base: 0x8c7762,
    }),
    kind("Domestic goat", "Short horns and compact limbs.", {
      height: 0.68,
      crown: "horn",
      neck: 0.28,
      limb: 0.54,
      tailLift: 0.95,
      base: 0xede5d4,
      reach: 0.23,
      pattern: "saddle",
      light: 0xfdf4eb,
    }),
    kind("Holstein", "Deep barrel and dark pied flank.", {
      height: 1.45,
      crown: "none",
      neck: 0.31,
      pitch: 0.21,
      limb: 0.78,
      tailLength: 0.59,
      tailLift: 0.07,
      barrel: 0.99,
      chest: 0.99,
      waist: 0.03,
      headSize: 1.24,
      back: 1.15,
      base: 0xe4dfd8,
      dark: 0x272428,
      pattern: "piebald",
      contrast: 1,
    }),
  ],
});
/** @param skull - Head carrier. @param p - Rack profile. A pair of beams
 * grows from the skull, not the moving ears. Sample antler branch bases
 * directly on the same main beam; changing spread cannot detach a tine. */
function crown({ at, d, R }: Cranium, p: Ruminant) {
  if (p.crown === "none") return;
  const antler = p.crown === "antler",
    height = R * (1.14 + 3.42 * p.reach),
    w = R * (0.093 + p.thickness * 0.19),
    color = rgb(p.horn);
  for (const [s, side] of sides) {
    const root = at(s * 0.38, 0.67, 0.04),
      id = side + "Beam",
      rings: Ring[] = [];
    // A half cosine gives the upright beam a soft tip return. Unbranched
    // horns take a longer sweep down behind the poll at maximum curl.
    const path = (f: number) =>
      add(
        root,
        mul(
          [
            s * (0.12 + 0.49 * p.spread) * Math.sin(1.72 * f),
            f - p.curl * (antler ? 0.23 : 0.71) * f ** 3,
            -p.curl * f * f * (antler ? 0.67 : 0.89),
          ],
          height,
        ),
      );
    for (let i = 0; i <= 16; i++) {
      const f = i / 16,
        r = i ? w * (1 - f) ** 0.61 : 0;
      rings.push([path(f), r, r, "head"]);
    }
    d.loft(id, antler ? "antler" : "horn", "head", "horn", color, rings, {
      sides: [12, 8, 5],
      steps: [4, 2, 1],
      relief: (t) => 0.115 * p.ridging * Math.sin(t * 34 * Math.PI),
    });
    if (antler)
      for (let i = 0; i < p.tines; i++) {
        const f = 0.19 + (0.61 * i) / p.tines,
          start = path(f),
          length = height * (0.26 + 0.16 * Math.sin(Math.PI * f)),
          r = w * (1 - f) * 0.74;
        const v = mul([s * (0.08 + 0.23 * Math.cos(i * 2)), 0.81, 0.72 - 0.42 * f], length);
        d.loft(
          id + ".tine" + String(i),
          "tine",
          id,
          "horn",
          (t) => mix(color, rgb(p.light), t * 0.41),
          [
            [start, 0, 0, "head"],
            [add(start, mul(v, 0.11)), r, r, "head"],
            [add(start, mul(v, 0.52)), 0.63 * r, 0.61 * r, "head"],
            [add(start, v), 0, 0, "head"],
          ],
          { sides: [10, 7, 4], steps: [3, 2, 1] },
        );
      }
  }
}
export class RuminantBuilder extends AnimalBuilder<Ruminant> {
  constructor(digest: string) {
    super(digest, ruminant);
  }
  /** @param p - Shared axial controls plus this family's horn and flank fields. */
  anatomy(p: Ruminant) {
    const base = rgb(p.base),
      light = rgb(p.light),
      dark = rgb(p.dark);
    const skull = mammal(p, "cloven", (t, x, y) => {
      const field = Math.sin(53 * t + p.seed + 0.61 * y) * Math.cos(11 * y + 2 * x);
      const markings = {
        plain: 0,
        spotted: fade(4 * (field - 0.52)),
        belt: fade(1.7 - Math.abs(y + 0.14) * 6),
        saddle: fade((y - 0.39) * 2.67),
        piebald: fade(1.6 * Math.sin(t * 22 + x * 6 + y) + 1.3 * Math.cos(y * 6 + x)),
      };
      return mul(
        mix(base, p.pattern === "spotted" ? light : dark, p.contrast * markings[p.pattern]),
        1 - 0.096 * p.variation * (field + 1),
      );
    });
    crown(skull, p);
    return { model: skull.d, portrait: skull.R * 3.15, locomotion: quadruped };
  }
}
export const ruminants = registration(ruminant, (digest) => new RuminantBuilder(digest));
