import { reeded } from "../relief";
import { model } from "../model";
import { block } from "../profiles";

/** A turned baluster finial on its own stepped foot, not a copied stair mesh. */
export const urn = model(
  "urn",
  "Foyer urn",
  "A tapered, round-shouldered stone urn for a landing, stair cheek or ledge.",
  [0.41, 0.58, 0.41],
  { stone: 0x887456, dark: 0x665741, trim: 0xb6905b },
  {
    plinth: [0.18, 0.08, 0.26, 0.01, "Pedestal height"],
    base: [0.83, 0.68, 1, 0.01, "Pedestal span"],
    toe: [0.215, 0.14, 0.34, 0.005, "Foot radius"],
    shoulder: [0.726, 0.62, 0.8, 0.001, "Shoulder station"],
    crown: [0.22, 0.14, 0.37, 0.01, "Crown radius"],
    roundBase: [false, "Turned pedestal"],
    lip: [false, "Raised collar"],
    gilt: [false, "Brass bands"],
  },
  [
    ["Stair finial", "Matte stone drop on a square base.", {}],
    [
      "Gallery krater",
      "Light glaze with a gilt collar and stepped circular foot.",
      { stone: 0xd4b984, lip: true, gilt: true, roundBase: true, height: 0.78, crown: 0.36 },
    ],
    [
      "Onyx post",
      "Squat dark body and wide shoulders.",
      {
        width: 0.55,
        depth: 0.55,
        stone: 0x454447,
        dark: 0x27241b,
        shoulder: 0.66,
        toe: 0.325,
        polish: 0.8,
      },
    ],
  ],
  (d, p) => {
    const a = p.plinth,
      b = p.base / 2,
      r = p.toe,
      h = p.shoulder,
      t = p.crown;
    d.add(
      "plinth",
      "plinth",
      "stone",
      p.roundBase
        ? d.lathe([
            [0, b, b],
            [a, b, b],
          ])
        : block(0, a / 2, 0, p.base, a, p.base, 0.035),
      { solid: true, foot: [0, 0, 8] },
    );
    // Keep this seat at every LOD: the turned body overlaps its top.
    d.add(
      "socle",
      "foot",
      "dark",
      d.lathe([
        [a, b * 0.69, b * 0.69],
        [a + 0.024, r, r],
      ]),
    );
    const m = (h + a) / 2;
    const vessel = d.lathe(
      [
        [a + 0.01, r, r],
        [m, r * 0.43 + 0.29, r * 0.43 + 0.29],
        [h - 0.068, 0.49, 0.49],
        [h, 0.5, 0.5],
        [h + (1 - h) * 0.47, 0.47, 0.47],
        [h + (1 - h) * 0.7, 0.42, 0.42],
        [0.971, t + 0.068, t + 0.068],
        [0.99, t, t],
        [1, 0.105, 0.105],
      ],
      32,
    );
    // Fade the cannelures out before the brass rings. They remove stone
    // instead of expanding the shoulder or changing its radial footprint.
    d.add(
      "vessel",
      "body",
      "stone",
      d.relief
        ? reeded(vessel, 0, 0.154, (y) => {
            const t = (y - a - 0.01) / (h - 0.045 - a);
            return t < 0 || t > 1 ? 0 : Math.sin(Math.PI * t) ** 2;
          })
        : vessel,
      { solid: true },
    );
    if (d.relief) {
      // A quoited rim picks up grazing light; the ring penetrates the stock
      // at the socle and the top sits inside the existing foot diameter.
      const lip = b * 0.72;
      d.emboss(
        "socle",
        d.lathe(
          [
            [a - 0.003, lip, lip],
            [a + 0.006, lip + 0.025, lip + 0.025],
            [a + 0.014, lip, lip],
          ],
          24,
        ),
      );
      if (d.relief === 4) {
        const w = t + 0.068;
        d.emboss(
          "vessel",
          d.lathe(
            [
              [0.961, w * 0.94, w * 0.94],
              [0.969, w + 0.01, w + 0.01],
              [0.979, w * 0.93, w * 0.93],
            ],
            24,
          ),
        );
      }
    }
    if (p.lip)
      d.add(
        "collar",
        "lip",
        "stone",
        d.lathe([
          [0.964, t, t],
          [0.992, t * 1.12, t * 1.12],
          [1, t * 1.12, t * 1.12],
        ]),
        { last: 1 },
      );
    if (p.gilt)
      for (const i of [0, 1]) {
        const y = h - 0.031 + i * 0.019;
        d.add(
          "line" + String(i),
          "band",
          "trim",
          d.lathe(
            [
              [y, 0.505, 0.505],
              [y + 0.009, 0.505, 0.505],
            ],
            32,
          ),
          { last: 0 },
        );
      }
  },
);
