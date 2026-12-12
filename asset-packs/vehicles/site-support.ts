import { siteSlab, type SiteAssetOffer, type SiteStockFrame } from "@scenurgy/settlement-pack";

/** A thin but closed paving panel. Markings occupy the margins, never the tyre
 * track. All dimensions are metres; none depend on the site's grid pitch. */
export const apron = 0.018;

/** Top of rail above the graded site. The inner wheel flanges project below it. */
export const railHead = 0.1;
/** Native straight, standard gauge stock is registered by tread centre. */
export const gauge = 1.435;

/** @param width - Clear bay width, inclusive of the painted margins.
 * @param length - Usable paved length. @returns A physical host for parked stock. */
export function hardstand(width: number, length: number) {
  return (frame: SiteStockFrame): void => {
    siteSlab(frame, "bay.paving", "stone", 0x696d70, [0, 0, 0], width, apron, length);
    for (const side of [-1, 1]) {
      // A stripe at each edge distinguishes a reserved bay from a through road.
      siteSlab(
        frame,
        side < 0 ? "bay.left" : "bay.right",
        "stone",
        0xd6cfb4,
        [side * (width / 2 - 0.16), apron, 0],
        0.095,
        0.002,
        length - 0.36,
      );
    }
  };
}

/** @param frame - A straight siding under a stationary car. Sleepers leave an
 * open channel for the 24 mm flanges. Running rails terminate short of the
 * parcel boundary; a passenger approach is not a claim of linked rail service. */
export function siding(frame: SiteStockFrame): void {
  // The end landing is beyond both buffer faces and the last sleeper. Its
  // edges stay within the running rails; no access path crosses the wheels.
  siteSlab(frame, "bed.platform", "stone", 0x858983, [0, 0, 10.64], 1.1, 0.045, 0.52);
  for (let i = -16; i <= 16; i++)
    siteSlab(
      frame,
      "bed.sleeper." + String(i + 16),
      "wood",
      0x584537,
      [0, 0, i * 0.64],
      2.55,
      0.044,
      0.21,
    );
  for (const side of [-1, 1])
    siteSlab(
      frame,
      side < 0 ? "bed.left" : "bed.right",
      "metal",
      0x929598,
      [(side * gauge) / 2, 0.044, 0],
      0.068,
      railHead - 0.044,
      21.4,
    );
}

/** @param kind - The real native wheel/tread feature to inspect.
 * @returns An independent triangle-space bearing check. A missing wheel set,
 * a floating or sunken chassis, a hidden horizontal displacement or an axle
 * registered to a rail flange rather than the running surface is not a berth. */
export function contacts(kind: "tyre" | "rail" | "gear"): SiteAssetOffer["inspect"] {
  const height = kind === "rail" ? railHead : apron;
  return (_item, mesh) => {
    if (Math.abs(mesh.bounds.min[1]) > 0.0001) return false;
    let left = false,
      right = false,
      bearing = 0,
      fore = -Infinity,
      aft = Infinity;
    for (const batch of mesh.batches)
      for (const run of batch.parts) {
        const id = run.part;
        const base =
          kind === "rail" ? id === "bed.left" || id === "bed.right" : id === "bay.paving";
        const wheel =
          kind === "tyre"
            ? id.endsWith(".tyre.tread.tyre")
            : kind === "gear"
              ? id.includes(".axle") && id.endsWith(".rubber")
              : id.includes(".axle") &&
                (id.endsWith(".left.gunmetal") || id.endsWith(".right.gunmetal"));
        if (!base && !wheel) continue;
        for (
          let cursor = run.firstFace * 3;
          cursor < (run.firstFace + run.faceCount) * 3;
          cursor++
        ) {
          const v = batch.indices[cursor];
          if (v === undefined) return false;
          const x = batch.positions[3 * v],
            y = batch.positions[3 * v + 1],
            z = batch.positions[3 * v + 2];
          if (x === undefined || y === undefined || z === undefined) return false;
          if (wheel && y < height - 0.002) return false;
          if (Math.abs(y - height) > 0.002) continue;
          if (base) {
            bearing |= x < 0 ? 1 : 2;
          } else {
            // Rail treads have 140 mm nominal width. Their end rings straddle
            // the actual rail head; a flange is a distinct, non-bearing feature.
            if (kind === "rail" && Math.abs(Math.abs(x) - gauge / 2) > 0.071) continue;
            left ||= x < -0.14;
            right ||= x > 0.14;
            fore = Math.max(fore, z);
            aft = Math.min(aft, z);
          }
        }
      }
    return bearing === 3 && left && right && fore - aft > 1;
  };
}
