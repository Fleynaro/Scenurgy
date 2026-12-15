import type { Draft, Finish } from "../houses/draft";
import type { Commercial } from "./parameters";
import type { MarketRow } from "./passage";

/** @param d - Same bank owner at every display distance.
 * @param p - Occupancy and fabric dials, independent of the structure.
 * @param row - One quarter of the crossing. @param bays - Paid stall count.
 * @param parent - Tenant group. @param index - Bank ordinal.
 *
 * The counter faces in toward the long street. The other counter faces out
 * at the covered perimeter, both served by a protected gallery in between.
 * Alternating trades and widths are independent of LOD and material budget.
 */
export function vendors(
  d: Draft,
  p: Commercial,
  row: MarketRow,
  bays: number,
  parent: string,
  index: number,
) {
  const { side, x, z, width, depth } = row,
    pitch = depth / bays;
  const start = Math.floor(4 * d.random("trades")) + index;
  const goods =
    p.marketGoods === "fresh"
      ? ["produce", "bread", "garden", "produce"]
      : p.marketGoods === "craft"
        ? ["books", "ceramics", "garden", "books"]
        : ["bread", "produce", "books", "garden"];
  const ink: readonly Finish[] = ["panel", "accent", "brick", "rail"];
  for (let j = 0; j < bays; j++) {
    const stall = parent + ".s" + String(j),
      at = z - depth / 2 + (j + 0.5) * pitch,
      length = pitch - 0.48,
      dye = ink[(start + j) % ink.length] ?? "accent";
    d.group(stall, "MarketStall", [x, 0, at], parent);
    // Partition and uprights stop short of every gangway. Split displays
    // at bay joints instead of tiling a single counter down the street.
    d.box(
      stall + ".back",
      "StallScreen",
      j % 2 ? "wood" : "panel",
      [x, 1.17, at],
      [0.18, 2.34, length],
      { parent: stall, solid: true },
    );
    for (const face of [-1, 1]) {
      const id = stall + (face < 0 ? ".inner" : ".outer"),
        sign = face * side,
        trade = goods[(start + j + (face > 0 ? 2 : 0)) % goods.length],
        high = trade === "books" || trade === "ceramics",
        h = high ? 0.91 : 0.75,
        shelf = x + sign * (width / 2 - 0.81);
      d.group(id, "MarketCounter", [shelf, 0, at], stall);
      d.box(
        id + ".base",
        "StallCase",
        high ? "beam" : "wood",
        [shelf, h / 2, at],
        [0.9, h, length - 0.07],
        { parent: id, solid: true },
      );
      d.box(
        id + ".top",
        "CounterTop",
        high ? "wood" : "tile",
        [shelf, h + 0.045, at],
        [1, 0.09, length],
        { parent: id },
      );
      // At distance the backboard alone reads as a floating strip of
      // fabric. Keep two load-bearing ends and omit only the trim.
      const run = width / 2 - 0.15,
        lift = 0.16 + 0.38 * p.awnings,
        top = 2.24 + lift;
      if (p.awnings > 0) {
        // Vertical mullions terminate on the local canopy slope.
        const post = top - (lift * (run - 1.1)) / run;
        for (const end of [-1, 1]) {
          d.box(
            id + ".post" + String(end),
            "StallFrame",
            "metal",
            [shelf - sign * 0.44, post / 2, at + end * (length / 2 - 0.05)],
            [0.08, post, 0.08],
            { parent: id },
          );
          if (!d.level)
            d.box(
              id + ".frame" + String(end),
              "StallFrame",
              "rail",
              [shelf + sign * 0.455, h / 2, at + end * (length / 2 - 0.08)],
              [0.035, h, 0.075],
              { parent: id },
            );
        }

        const stripes = d.level > 0 ? 3 : Math.min(13, 2 * Math.floor(length / 0.82) + 1);
        for (let k = 0; k < stripes; k++) {
          d.box(
            id + ".awning" + String(k),
            "MarketAwning",
            k % 2 ? "plaster" : dye,
            [
              x + (sign * run) / 2,
              top - lift / 2,
              at + ((k + 0.5 - stripes / 2) * length) / stripes,
            ],
            [Math.hypot(run, lift), 0.058, length / stripes],
            { parent: id, rotateZ: -sign * Math.atan2(lift, run) },
          );
        }
        d.box(id + ".edge", "AwningHem", dye, [x + sign * run, 2.155, at], [0.05, 0.19, length], {
          parent: id,
        });
      }
      if (d.random(id + ".occupied") >= p.marketLoad * (1 - p.abandonment)) continue;
      // Far keeps the breaks between lots without individual trim. The inspection tier
      // separates open crates, uneven books, fired pots and potted plants.
      const pieces =
        d.level === 2 ? 2 : d.level === 1 ? 3 : Math.min(14, Math.floor(length / 0.31));
      const interval = (length - 0.18) / pieces;
      for (let n = 0; n < pieces; n++) {
        const key = id + ".item" + String(n),
          fraction = d.random(key);
        const pos = at + (n + 0.5 - pieces / 2) * interval;
        const shade = ink[(n + index + start) % 4] ?? "wood";
        const plant = trade === "garden",
          book = trade === "books",
          pot = trade === "ceramics";
        const height = book
          ? 0.28 + fraction * 0.27
          : pot
            ? 0.17 + fraction * 0.23
            : plant
              ? 0.18
              : 0.1 + fraction * 0.13;
        const finish: Finish = plant
          ? "brick"
          : pot || book
            ? shade
            : trade === "bread"
              ? "wood"
              : n % 2
                ? "accent"
                : "brick";
        const size = interval * (d.level === 2 ? 0.76 : 0.8);
        d.box(
          key,
          book ? "BookLot" : pot || plant ? "PotteryLot" : "ProduceCrate",
          finish,
          [shelf, h + 0.09 + height / 2, pos],
          [book ? 0.44 : 0.6, height, size],
          { parent: id },
        );
        if (plant)
          d.box(
            key + ".leaf",
            "PottedHerbs",
            "panel",
            [shelf, h + 0.39, pos],
            [0.45, 0.24, size * 0.88],
            { parent: id },
          );
        if (!d.level) {
          if (pot || book)
            d.box(
              key + ".band",
              "DisplayBand",
              "plaster",
              [shelf + sign * (book ? 0.223 : 0.302), h + 0.09 + height * 0.72, pos],
              [0.014, 0.028, size],
              { parent: id },
            );
          else if (!plant)
            d.box(
              key + ".cap",
              "ProduceLot",
              n % 2 ? "wood" : "accent",
              [shelf, h + 0.09 + height + 0.038, pos],
              [0.43, 0.076, size * 0.78],
              { parent: id, rotateY: fraction * 0.32 },
            );
        }
      }
    }
  }
}
