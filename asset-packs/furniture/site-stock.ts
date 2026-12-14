import {
  siteAssetPack,
  siteNativeGround,
  sitePalette,
  type SiteAssetOffer,
  type SiteHorizontalDatum,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import desk from "./tables/writing-desk";
import table from "./tables/leaf-table";
import seat from "./seating/spindle-chair";
import stool from "./seating/milking-stool";
import bed from "./lounge/bed";
import chest from "./storage/linen-chest";
import bookcase from "./storage/bookcase";

const snap = (v: number) => Math.round(v * 100) / 100;

/** @param source - A furniture registry member, not a model or a cached mesh.
 * @param name - Stable public contract. @param label - Discoverable description.
 * @param service - Existing service understood by any installed floor supplier.
 * @param size - Metric envelope including handles and angled feet.
 * @param dials - Independent item parameters in addition to the common stock.
 * @param horizontalDatum - Optional native support window to verify separately.
 * @returns A two-tier realization with native foot and optical proofs. Site
 * remains responsible for all actual placement, pairing and rollback. */
export function nativeFurnitureOffer(
  source: Pick<typeof desk, "buildNative">,
  name: string,
  label: string,
  service: string,
  size: readonly [number, number],
  dials: (style: SiteStyle, p: ReturnType<typeof sitePalette>) => Record<string, number>,
  horizontalDatum?: SiteHorizontalDatum,
) {
  return siteNativeGround(
    {
      namespace: "furniture",
      supportContract: "furniture:floor",
      substancePrefix: "furniture:stock.",
      buildNative: source.buildNative,
    },
    {
      name,
      label,
      services: [service],
      useApproach: true,
      ...(horizontalDatum && { horizontalDatum }),
      parcel: { widthM: size[0], depthM: size[1] },
      settings(style, seed) {
        const p = sitePalette(style, seed);
        return {
          wood: p.wood,
          inset: p.cut,
          rounding: snap(0.18 + 0.6 * style.richness),
          wear: snap((1 - style.richness) * 0.43),
          polish: snap(0.18 + style.richness * 0.75),
          ...dials(style, p),
        };
      },
    },
  );
}

// Seats and writing surfaces also meet the shared opposing use-port depth
// bounds. An open bank or a deep extension leaf is not a seated workplace.
/** Retained native implementation for exact opted-in Site catalogues. */
export const nativeFurniture: readonly SiteAssetOffer[] = [
  nativeFurnitureOffer(desk, "WritingDesk", "Writing desk", "site:Work", [1.58, 0.9], (s, p) => ({
    drawers: 2 + Math.round(3 * s.richness),
    open: 0,
    metal: p.metal,
    fabric: p.cloth,
    trim: p.accent,
    turn: snap(s.richness * (1 - s.period)),
    pad: snap(0.5 + s.richness * 0.42),
  })),
  nativeFurnitureOffer(
    table,
    "LeafTable",
    "Extending table",
    "site:Work",
    [2.25, 0.88],
    (s, p) => ({
      extension: snap(s.richness * 0.28),
      depth: 0.8,
      metal: p.accent,
      turn: snap(s.richness * 0.74),
    }),
  ),
  nativeFurnitureOffer(
    seat,
    "SpindleChair",
    "Spindle dining chair",
    "site:Rest",
    [0.68, 0.62],
    (s) => ({
      spindles: 5 + Math.round(s.richness * 9),
      turn: snap(s.richness * (1 - s.period)),
      lean: snap(0.1 + s.period * 0.04),
    }),
  ),
  nativeFurnitureOffer(stool, "Stool", "Backless stool", "site:Rest", [0.58, 0.58], (s) => ({
    turn: snap(s.richness * 0.68),
    splay: snap(0.07 + 0.08 * (1 - s.period)),
  })),
  nativeFurnitureOffer(bed, "PanelBed", "Panel bed", "site:Sleep", [1.9, 2.5], (s, p) => ({
    fabric: p.cloth,
    trim: p.accent,
    panels: 1 + Math.round(s.richness * 5),
    pillows: 1 + Math.round(s.richness * 2),
  })),
  nativeFurnitureOffer(
    chest,
    "LinenChest",
    "Hinged linen chest",
    "site:Storage",
    [1.55, 0.92],
    (s, p) => ({
      opening: 0,
      metal: p.accent,
      bands: 1 + Math.round(s.richness * 4),
      turn: snap(s.richness * (1 - s.period)),
    }),
  ),
  nativeFurnitureOffer(
    bookcase,
    "Bookcase",
    "Freestanding bookcase",
    "site:Storage",
    [1.35, 0.6],
    (s, p) => ({
      metal: p.metal,
      rows: 4 + Math.round(s.richness * 3),
      doors: Math.round(s.richness * 3),
    }),
  ),
];
export const furnitureSiteV1 = siteAssetPack("furnish", "1.0.0", {}, nativeFurniture);
export default furnitureSiteV1;
