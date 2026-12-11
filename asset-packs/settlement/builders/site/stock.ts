import type { SiteForm, SiteItem } from "../../site/model";
import { sitePalette, type Palette } from "./palette";
import { buildShell } from "./shell";
import { furniture, lamp } from "./joinery";
import { boat, pad, shelter, well } from "./outdoor";
import { cave, rock, tree } from "./vegetation";
import { Extent, Stock, stockSeed, noise, type SiteBounds } from "./stream";

type Shape = (
  s: Stock,
  item: SiteItem,
  width: number,
  depth: number,
  p: Palette,
  seed: number,
) => void;
/** The catalog owns role selection. Dispatch here only invokes the already selected physical technique. */
const stock: Readonly<Record<SiteForm, Shape>> = {
  house: buildShell,
  hall: buildShell,
  tower: buildShell,
  room: buildShell,
  table: furniture,
  seat: furniture,
  bench: furniture,
  shelf: furniture,
  bed: furniture,
  tent: shelter,
  stall: shelter,
  lamp: (s, item, w, d, p) => {
    lamp(s, p, Math.min(1, Math.min(w, d) * 0.82), item.style.period);
  },
  well: (s, item, w, d, p) => {
    well(s, Math.min(1.48, Math.min(w, d) * 0.4), p, item.style.richness);
  },
  tree: (s, _item, w, d, _p, seed) => {
    tree(
      s,
      Math.min(11, Math.min(w, d) * 2.13),
      Math.min(w, d) * 0.455,
      seed,
      noise(seed, 5, 1) < 0.51,
    );
  },
  rock: (s, _item, w, d, p, seed) => {
    rock(s, w * 0.88, Math.min(w, d) * (0.39 + 0.22 * noise(seed, 13, 3)), d * 0.85, seed, p.stone);
  },
  cave: (s, _item, w, d, _p, seed) => {
    cave(s, w, d, seed);
  },
  pad: (s, _item, w, d, p) => {
    pad(s, w, d, p);
  },
  boat: (s, item, w, d, p) => {
    boat(s, w, d, p, item.style.period);
  },
};
/** Emit one selected physical form into a stock frame shared by surveys and isolated previews.
 * @param frame - Oriented construction frame in metres. @param item - Resolved stock inputs.
 * @param width - Nominal foundation width in metres. @param depth - Nominal foundation depth in metres.
 * @param seed - Instance-specific construction seed. */
export function buildSiteStock(
  frame: Stock,
  item: SiteItem,
  width: number,
  depth: number,
  seed: number,
): void {
  stock[item.form](frame, item, width, depth, sitePalette(item.style, seed), seed);
}
/** @param item - Trusted recipe parameters including the resolved storeys and finish.
 * @param step - Survey pitch in metres. @param seed - Survey seed.
 * @param spend - Optional charge for every emitted face during bounded search.
 * @returns The union of the actual local bounds at both details. The measurement sink
 * retains six numbers and allocates no draw buffers. Unknown recipes have no evidence. */
export function stockExtents(
  item: SiteItem,
  step: number,
  seed: number,
  spend?: () => void,
): SiteBounds | undefined {
  if (!Object.hasOwn(stock, item.form)) return;
  const extent = new Extent();
  for (const detail of ["near", "far"] as const) {
    const frame = new Stock(
      {
        detail,
        face(_owner, _part, _material, _tint, points) {
          spend?.();
          for (const point of points) extent.add(point);
        },
      },
      item.id,
      [0, 0, 0],
    );
    buildSiteStock(frame, item, item.width * step, item.depth * step, stockSeed(item.id, seed));
  }
  return extent;
}
