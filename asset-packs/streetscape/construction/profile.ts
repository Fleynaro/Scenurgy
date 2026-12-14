import type { GalleryGeometryQuality as Tier } from "@scenurgy/asset-sdk";
import { add } from "./frame";
import type { Sweep } from "./sweep";

/** Axial fraction, radial scale, and optionally a shared slope d(scale)/dt.
 * Omitting the slope keeps a real crease between adjacent pieces of stock. */
export type Station = readonly [t: number, radius: number, slope?: number];

/** @param s - Surveyed stock in the fixture frame.
 * @param tier - Close inspection setting. Select by construction role, not
 * card key, menu category, RGB or example. Preserve every end centre and
 * stay inside the same conservative envelope, including on a sloping run.
 * @returns Additional stations including both ends; absent for a normal
 * straight sweep (including all historical and distant representations).
 */
export function pressing(s: Sweep, tier: Tier): readonly Station[] | undefined {
  if (tier === "standard" || tier === "eco") return;
  const ultra = tier === "ultra";
  const k = s.taper;
  if (s.role === "hood" && k < 1) {
    // Spun cover: start with a short drip edge, then turn into a raised
    // shoulder, a stepped reveal and a flat landing for fitted hardware.
    // The same profile works on a square lantern and a circular bin.
    const at = (fraction: number) => 1 - (1 - k) * fraction;
    return ultra
      ? [
          [0, 1],
          [0.2, 1],
          [0.26, 0.995],
          [0.31, at(0.1)],
          [0.36, at(0.11)],
          [0.57, at(0.32)],
          [0.76, at(0.57)],
          [0.81, at(0.7)],
          [0.84, at(0.74)],
          [0.9, at(0.74)],
          [0.95, at(0.79)],
          [1, k],
        ]
      : [
          [0, 1],
          [0.23, 1],
          [0.5, at(0.22)],
          [0.82, at(0.7)],
          [1, k],
        ];
  }
  if (s.role === "cap" && k < 1) {
    // The top plate keeps its full seat, unlike a sphere intersected by
    // a flat slab. Shared tangents avoid a row of faceted highlights.
    const n = ultra ? 8 : 4;
    return Array.from({ length: n + 1 }, (_, i): Station => {
      const t = i / n;
      return [t, 1 - (1 - k) * t * t, -2 * (1 - k) * t];
    });
  }
  if (s.role === "finial" && s.round && k < 0.6)
    return ultra
      ? [
          [0, 0.83],
          [0.11, 1],
          [0.21, 0.95],
          [0.27, 0.61],
          [0.45, 0.64],
          [0.66, 0.93],
          [0.82, 0.88],
          [1, k],
        ]
      : [
          [0, 1],
          [0.33, 0.61],
          [0.72, 0.86],
          [1, k],
        ];
  if (s.role === "fastener")
    return ultra
      ? [
          [0, 1],
          [0.55, 1],
          [0.81, 0.9],
          [0.97, 0.64],
          [1, 0.4],
        ]
      : [
          [0, 1],
          [0.61, 1],
          [1, 0.68],
        ];
  if (s.role === "blade" || s.role === "petal") {
    // The plant base remains at the soil/flower. The leaf opens out from
    // a narrow root and the ray petals swell before tapering at the tip.
    return ultra
      ? [
          [0, 0.38],
          [0.3, 0.97],
          [0.56, 0.93],
          [1, k],
        ]
      : [
          [0, 0.54],
          [0.38, 1],
          [1, k],
        ];
  }
  const depth = Math.hypot(...add(s.b, s.a, -1));
  const x = Math.hypot(...s.x),
    z = Math.hypot(...s.z);
  if (s.role === "diffuser") {
    // Mould the diffuser itself into shallow prisms. Follow the taper
    // under the guard ribs, with plain margins against both end seals.
    // These are physical highlights, not a drawing of light on the lens.
    const bands = Math.min(ultra ? 12 : 5, Math.max(2, Math.ceil(depth / (ultra ? 0.044 : 0.1))));
    const scale = (t: number) => 1 + (k - 1) * t;
    const groove = Math.min(0.032, (depth / bands / Math.max(x, z)) * 0.18);
    const stations: Station[] = [
      [0, 0.96],
      [0.04, scale(0.04)],
    ];
    for (let j = 0; j < bands; j++) {
      const low = 0.04 + ((j + 0.72) * 0.92) / bands;
      const high = 0.04 + ((j + 1) * 0.92) / bands;
      stations.push([low, scale(low) - groove], [high, scale(high)]);
    }
    stations.push([1, k * 0.96]);
    return stations;
  }
  if (s.role === "band" && k === 1 && Math.min(x, z) > 1.3 * depth) {
    // A broad metal lip can carry a recessed bead; a skinny marking
    // cannot. Avoid dropping a freestanding decorative ring into a gap.
    const cut = Math.min(0.085, (depth * 0.32) / Math.max(x, z));
    return ultra
      ? [
          [0, 1 - cut],
          [0.12, 1],
          [0.3, 1],
          [0.38, 1 - cut],
          [0.62, 1 - cut],
          [0.7, 1],
          [0.88, 1],
          [1, 1 - cut],
        ]
      : [
          [0, 1 - cut],
          [0.18, 1],
          [0.82, 1],
          [1, 1 - cut],
        ];
  }
  switch (s.role) {
    case "base":
    case "collar":
    case "sleeve":
    case "rim":
    case "seat":
    case "back":
    case "armrest":
    case "saddle":
    case "hinge":
    case "handle":
    case "shield":
    case "rail":
    case "roof":
    case "stave":
    case "coping":
      break;
    default:
      return;
  }
  // A rolled return is cut into the stock, never added outside a datum.
  // On very flat parts limit the return by the smaller of the axial depth
  // and the short section axis. Never bevel an invisible sub-mm seam.
  const cut = Math.min(0.17 * depth, 0.115 * Math.min(x, z) * Math.min(1, k));
  const h = cut / depth,
    r = cut / Math.max(x, z);
  if (cut < 0.00012 || r * Math.min(x, z) < 0.000025) return;
  const rim = (t: number, loss: number): Station => [t, 1 + (k - 1) * t - loss * r];
  return ultra
    ? [
        rim(0, 1),
        rim(0.293 * h, 0.293),
        rim(h, 0),
        rim(1 - h, 0),
        rim(1 - 0.293 * h, 0.293),
        rim(1, 1),
      ]
    : [rim(0, 1), rim(h, 0), rim(1 - h, 0), rim(1, 1)];
}
