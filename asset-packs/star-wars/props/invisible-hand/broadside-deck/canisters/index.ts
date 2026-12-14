import type { Vec3 } from "@scenurgy/contracts";
import { mapProfile, turned, type Profile } from "../../../shared/profiles";
import { workshop } from "../workshop";

/** Closed grey cases with dark recessed tops, narrow red bands and individually
 * indexed rim tabs. Vertical arrangement and rested side orientation are
 * two rigid frames of the same material cut list, not two unrelated models. */
export const canisters = workshop(
  "canisters",
  "Broadside · banded canisters",
  "Striped storage cases in stacks, rows or individually resting on the floor.",
  {
    columns: [5, 1, 8, 1, "Cases across"],
    rows: [2, 1, 3, 1, "Rows on deck"],
    tiers: [1, 1, 3, 1, "Vertical layers"],
    radius: [0.302, 0.18, 0.45, 0.001, "Case radius (m)"],
    height: [1.78, 0.93, 2.5, 0.01, "Overall length (m)"],
    clearance: [0.061, 0.024, 0.22, 0.001, "Case spacing (m)"],
    shoulder: [0.81, 0.62, 0.93, 0.01, "Body / rim radius"],
    bands: [3, 1, 5, 1, "Lower hoop count"],
    stripes: [10, 4, 16, 1, "Rim stripe count"],
    crown: [0.167, 0.12, 0.26, 0.001, "Cap / length"],
    horizontal: [false, "Rest on side"],
    etched: [true, "Indented seam bands"],
    pilots: [false, "Luminous rim marks"],
  },
  {
    enamel: 0xa81f27,
    steel: 0x797274,
    shadow: 0x1b1a1f,
    dull: 0x43444b,
    lip: 0x9a9292,
    crimson: 0xd82a29,
  },
  [
    ["Apron row", "Two ranks with red collars and grey stripes.", {}],
    [
      "Stepped stock",
      "Short double stack with narrow amber rims.",
      {
        columns: 4,
        rows: 1,
        tiers: 2,
        height: 1.36,
        shoulder: 0.75,
        enamel: 0xd98632,
        bands: 4,
        stripes: 12,
      },
    ],
    [
      "Side case",
      "A separate case lying on its two end rings.",
      { columns: 1, rows: 1, height: 2.08, radius: 0.35, horizontal: true, pilots: true },
    ],
  ],
  (d, p) => {
    const r = p.radius,
      h = p.height,
      crown = h * p.crown,
      lo = h * 0.118;
    if (p.horizontal && p.tiers > 1) throw RangeError("Side cases need their own deck contact");
    if (p.columns * p.rows * p.tiers > 24)
      throw RangeError("Split large case banks into independently mounted occurrences");
    // Split the 50k inspection allowance among all requested cases. Even a
    // 24-case bank with five inset bands keeps one uint16 batch per finish.
    const count = p.columns * p.rows * p.tiers;
    const sides = d.samples(24, count > 16 ? 32 : 40, count > 16 ? 44 : 64);
    const dx = (p.horizontal ? h : 2 * r) + p.clearance,
      dz = 2 * r + p.clearance;
    for (let row = 0; row < p.rows; row++)
      for (let col = 0; col < p.columns; col++)
        for (let tier = 0; tier < p.tiers; tier++) {
          const x = dx * (col - (p.columns - 1) * 0.5),
            z = dz * (row - (p.rows - 1) * 0.5);
          const name = "r" + String(row) + "c" + String(col) + "h" + String(tier);
          const local = (u: number, v: number, w: number): Vec3 =>
            p.horizontal ? [x + v - h / 2, r - u, z + w] : [x + u, h * tier + v, z + w];
          const move = (profile: Profile) => mapProfile(profile, ([u, v, w]) => local(u, v, w));
          const ring = (a: number, b: number, size: number, end = size) =>
            move(
              turned(
                [
                  [a, r * size, r * size],
                  [b, r * end, r * end],
                ],
                sides,
              ),
            );
          d.group(name, "case", local(0, h * 0.5, 0));
          const foot = (a: number) =>
            [p.horizontal ? x + a - h / 2 : x, z, (14 * p.tiers) / (p.horizontal ? 2 : 1)] as const;
          d.add(name + ".foot", "foot", "dull", ring(0, lo, 1), {
            solid: true,
            ...(!tier ? { foot: foot(lo / 2) } : {}),
          });
          d.add(name + ".drum", "cabinet", "steel", ring(lo, h - crown, p.shoulder), {
            solid: true,
          });
          d.add(name + ".cap", "crown", "enamel", ring(h - crown, h, 1), {
            solid: true,
            ...(p.horizontal ? { foot: foot(h - crown * 0.5) } : {}),
          });
          d.add(name + ".disc", "inset", "shadow", ring(h - 0.018, h + 0.0008, 0.68), { last: 1 });
          if (p.etched) {
            for (let i = 0; i < p.bands; i++) {
              const y = lo + ((i + 0.3) * 0.18 * h) / p.bands;
              d.add(
                name + ".hoop" + String(i),
                "hoop",
                i % 2 ? "lip" : "dull",
                ring(y, y + (0.086 * h) / p.bands, p.shoulder + 0.052),
                { last: 1 },
              );
            }
            d.add(
              name + ".ridge",
              "seam",
              "dull",
              ring(h - crown - 0.075 * h, h - crown - 0.054 * h, p.shoulder + 0.026),
              { last: 0 },
            );
          }
          // Paint strips are inset into the radius, preserving exact load contact
          // even when the drum is horizontal. No artificial floor under a batch.
          for (let i = 0; i < p.stripes; i++) {
            const a = (2 * Math.PI * (i + 0.5)) / p.stripes,
              w = (Math.PI * 0.18) / p.stripes;
            const piece = (v: number, width: number) =>
              move({
                rows: [v, v + width].map((y) =>
                  [
                    [-w, 0.946],
                    [w, 0.946],
                    [w, 1],
                    [-w, 1],
                  ].map(
                    ([t = 0, q = 0]): Vec3 => [r * q * Math.cos(a + t), y, r * q * Math.sin(a + t)],
                  ),
                ),
              });
            d.add(
              name + ".stripe" + String(i),
              "stripe",
              p.pilots ? "crimson" : "lip",
              piece(h - 0.94 * crown, crown * 0.88),
              { last: 1 },
            );
            if (i % 2 === 0)
              d.add(name + ".tab" + String(i), "tab", "enamel", piece(0.1 * lo, lo * 0.59), {
                last: 0,
              });
          }
        }
  },
);
