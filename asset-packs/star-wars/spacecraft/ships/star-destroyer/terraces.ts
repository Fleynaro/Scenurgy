import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "../../shared/paint";
import { gallery, inset, plate } from "./fascia";
import type { Skin } from "./fascia";
import { skin as hullHeight } from "./layout";
import type { ImperialMesh } from "./mesh";

/** One transverse radius and one longitudinal station in reference metres.
 * Each half-outline runs monotonically from the pointed bow to the stern.
 */
type Corner = readonly [radius: number, z: number];

/** Design stations estimated from the supplied three-quarter silhouette.
 * The 420 m base narrows to a 258 m crown. Inward jogs between flared
 * shoulders break the long side galleries and expose the deck below.
 * The noses are staggered by about one tenth of the ship length. Heights are
 * cumulative offsets above the common pitched hull, preserving its ridge.
 */
const decks = [
  {
    owner: "terraceBase",
    floor: 0,
    ceiling: 40,
    outline: [
      [0, -30],
      [23, -42],
      [98, -138],
      [122, -174],
      [117, -197],
      [136, -214],
      [190, -361],
      [204, -391],
      [194, -418],
      [205, -449],
      [210, -525],
      [202, -590],
      [163, -628],
      [77, -649],
      [0, -654],
    ],
  },
  {
    owner: "terraceMiddle",
    floor: 40,
    ceiling: 78,
    outline: [
      [0, -130],
      [26, -143],
      [92, -235],
      [115, -286],
      [111, -305],
      [143, -371],
      [166, -474],
      [157, -490],
      [168, -536],
      [151, -596],
      [116, -617],
      [0, -632],
    ],
  },
  {
    owner: "terraceCrown",
    floor: 78,
    ceiling: 114,
    outline: [
      [0, -257],
      [34, -281],
      [75, -358],
      [81, -407],
      [103, -446],
      [129, -509],
      [119, -579],
      [87, -604],
      [0, -618],
    ],
  },
] as const;

/** Return the pitched deck at an optional inset or overhang. Scale about
 * the shared interior station z=-470 m so even a notched corner has just
 * one position for both adjoining walls. Reflection changes only X.
 * @param corner - Unscaled half-outline station.
 * @param side - Negative on port, positive on starboard.
 * @param height - Vertical distance in metres above the exterior hull.
 * @param expansion - Relative plan scale about the common interior station.
 * @returns One reference-space corner on the selected deck plane.
 */
function station([radius, z]: Corner, side: number, height: number, expansion = 1): Vec3 {
  const x = radius * expansion;
  const longitudinal = -470 + (z + 470) * expansion;
  // At the bow (z=800) the dorsal ridge is 15 m high. It rises 62 mm
  // per metre aft and falls 205 mm per metre outboard, matching the hull.
  return [side * x, hullHeight(x, longitudinal) + height, longitudinal];
}

/** The roof is a ruled strip from each perimeter edge to the ridge. At
 * either end of the outline one of the two sides collapses to a single
 * corner. Use exactly one triangle there to keep upload normals finite.
 * @param m - Active terrace owner. @param seed - Deterministic variation.
 * @param address - Stable side and edge identifier.
 * @param height - Offset above the pitched hull in reference metres.
 * @param a - Forward eave corner. @param b - Aft eave corner.
 * @returns Nothing. Appends the pitched roof and exposed maintenance strips.
 */
function roof(
  m: ImperialMesh,
  seed: number,
  address: number,
  height: number,
  a: Vec3,
  b: Vec3,
): void {
  const up: Vec3 = [0, 1, 0];
  const d: Vec3 = [0, hullHeight(0, a[2]) + height, a[2]];
  const c: Vec3 = [0, hullHeight(0, b[2]) + height, b[2]];
  if (a[0] === 0) m.face("plate", up, a, b, c);
  else if (b[0] === 0) m.face("plate", up, a, b, d);
  else m.face("plate", up, a, b, c, d);
  // The next deck covers most of the inner span. Leave the centre ridge
  // clear, concentrating tiedown channels on the exposed outer sixth.
  if (m.level === 2 || a[0] === 0 || b[0] === 0) return;
  const skin: Skin = [a, b, c, d];
  plate(m, "ash", up, inset(skin, 0.015, 0.018, 0.985, 0.045), 0.18);
  const count = Math.ceil((a[2] - b[2]) / 35);
  for (let i = 0; i < count; i++) {
    const key = address * 128 + i * 4;
    const pad = inset(
      skin,
      (i + 0.05) / count,
      0.06,
      (i + 0.91) / count,
      0.16 + 0.08 * sample(seed, key),
    );
    if (sample(seed, key + 1) < m.params.panelDensity / 100) {
      // Low relief projects 0.6 to 2 m. The middle representation bakes
      // the same footprint onto the deck and discards its four short sides.
      if (m.level === 0)
        plate(
          m,
          sample(seed, key + 2) < 0.5 ? "ash" : "pearl",
          up,
          pad,
          0.6 + 1.4 * sample(seed, key + 3),
          "slate",
        );
      else plate(m, "ash", up, pad, 0.18);
    }
  }
}

/** Sweep the three independent silhouettes. The gallery falls back behind a
 * lip on both edges, leaving a readable light/dark/light section from afar.
 * @param m - Writer for the requested visual level.
 * @param seed - Prepared recipe variation independent of tessellation.
 * @returns Nothing. Appends the three named deck structures.
 */
export function terraces(m: ImperialMesh, seed: number): void {
  for (const [deckIndex, deck] of decks.entries()) {
    m.use(deck.owner);
    const outline = m.refit?.deckEnds[deck.owner] ?? deck.outline;
    for (const side of [-1, 1]) {
      for (const [i, a] of outline.entries()) {
        const b = outline[i + 1];
        if (!b) break; // The mirrored half closes both ends on X=0.
        // A ninety-degree turn in the XZ plane points away from the ridge
        // on the front, the side and the aft bevel. Normalize for relief.
        const dx = b[0] - a[0],
          dz = a[1] - b[1],
          span = Math.hypot(dx, dz);
        const out: Vec3 = [(side * dz) / span, 0, dx / span];
        /** @param y - Height above hull. @param scale - Plan expansion.
         * @returns A pair of matching corners for this station interval.
         */
        const edge = (y: number, scale = 1): [Vec3, Vec3] => [
          station(a, side, y, scale),
          station(b, side, y, scale),
        ];
        // A metre of overlap seats each unexposed bottom in the roof below.
        // The sill is 4 m deep, the upper flange 6 m deep. The ±1.5%
        // plan offsets put the exposed wall several metres into shadow.
        const bottom = edge(deck.floor - 1);
        const sill = edge(deck.floor + 4);
        const lo = edge(deck.floor + 5, 0.985);
        const hi = edge(deck.ceiling - 8, 0.985);
        const lip = edge(deck.ceiling - 7, 1.015);
        const bevel = edge(deck.ceiling - 3, 1.015);
        const top = edge(deck.ceiling, 0.987);
        if (m.level === 2) {
          // Keep the shadow line and broad silhouette, omitting subpixel
          // bevels. Shared gallery corners stay fixed through LOD changes.
          m.face("ash", out, ...bottom, lo[1], lo[0]);
          m.face("plate", out, ...hi, top[1], top[0]);
        } else {
          m.face("ash", out, ...bottom, sill[1], sill[0]);
          m.face("steel", [0, 1, 0], ...sill, lo[1], lo[0]);
          m.face("steel", [0, -1, 0], ...hi, lip[1], lip[0]);
          m.face("pearl", out, ...lip, bevel[1], bevel[0]);
          m.face("plate", [0, 1, 0], ...bevel, top[1], top[0]);
        }
        // 32 edge slots per half and 64 per deck leave room for local
        // station edits without renumbering the other side or deck.
        const address = deckIndex * 64 + (side < 0 ? 32 : 0) + i;
        const wall: Skin = [...lo, hi[1], hi[0]];
        m.face(m.refit ? "dark" : "slate", out, ...wall);
        if (m.refit) m.refit.serviceBands(m, seed, address, out, wall, false);
        else gallery(m, seed, address, out, wall);
        roof(m, seed, address, deck.ceiling, ...top);
      }
    }
  }
}
