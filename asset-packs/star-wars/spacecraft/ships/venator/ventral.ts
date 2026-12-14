import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down } from "../cruiser/mesh";
import { frames, plate, section, trim } from "./loft";
import type { RefitSkin } from "./refit-skin";
import type { Paint } from "./skin";

/** Proportions from the supplied bottom orthographic: a short wide service
 * dock just behind the nose stripe, a painted cross-member, then the narrow
 * aft channel between the two fins. Neither recess is the walkable side bay.
 * The stern channel stops short of the transom and its drive sockets. */
export const dock = { back: -78, front: 18, half: 30 };
export const trench = { back: -348, front: -110, half: 25 };
type Pocket = typeof dock;

/** @param z - Ship station. @returns Bottom of the centre armour. Match the
 * actual root of the ventral wing, not a second projecting keel underneath. */
export const bellyY = (z: number) => -0.86 * section(z)[3];

/** @param p - Recess extents. @param depth - Requested inset in reference metres.
 * @returns Flat docking plane. Measure the depth at the shallower rim so
 * that the cutout cannot disappear as the foredeck tapers. */
export const pocketY = (p: Pocket, depth: number) =>
  Math.max(bellyY(p.front), bellyY(p.back)) + depth;

// Split both the metal and pigment at the same panel boundaries. The nose
// stripe widens twice in plan, but never floats above unbroken plating.
const stripeWidth = [
  [-110, 9],
  [128, 9],
  [137, 18],
  [204, 18],
  [209, 9],
  [318, 9],
  [324, 17],
  [352, 17],
  [362, 9],
  [490, 8],
  [500, 6],
] as const;
function halfStripe(z: number): number {
  for (const [i, [end, w]] of stripeWidth.entries()) {
    const prev = stripeWidth[i - 1];
    if (prev && z <= end) return prev[1] + ((w - prev[1]) * (z - prev[0])) / (end - prev[0]);
  }
  return 0;
}

export const ventralStations = Array.from(
  new Set([
    ...frames.map((f) => f[0]),
    ...stripeWidth.map((row) => row[0]),
    dock.back,
    dock.front,
    trench.back,
    trench.front,
  ]),
).sort((a, b) => a - b);

/** @param m - Vented underside drawing.
 * @param pocket - Structural cutout. @param main - True for the broad forward dock.
 * The end walls join the same tapered underside as the plating. Visible insets
 * are genuine pockets with inward-facing walls, not shaded decals.
 */
function lining(m: RefitSkin, pocket: Pocket, main: boolean) {
  const { back, front, half: w } = pocket;
  const y = pocketY(pocket, m.params.ventralRecess);
  m.use(main ? "dockCeiling" : "serviceTrench");
  m.tile("carbon", y, -w, w, back, front);
  if (main) m.use("dockRim");
  for (const z of [back, front]) {
    const b = bellyY(z);
    m.face("steel", z === back ? bow : aft, [-w, b, z], [w, b, z], [w, y, z], [-w, y, z]);
  }
  const n = m.level === 2 ? 2 : main ? 5 : 12;
  for (const s of [-1, 1]) {
    const x = s * w;
    // Follow changes of slope precisely; a single diagonal spanning the
    // transition to the forward wedge would expose a narrow sliver of sky.
    for (const [i, z] of ventralStations.entries()) {
      const f = ventralStations[i + 1];
      if (f === undefined || z < back || z >= front) continue;
      m.face("slate", [-s, 0, 0], [x, bellyY(z), z], [x, bellyY(f), f], [x, y, f], [x, y, z]);
    }
    const tile = (
      paint: Paint,
      low: number,
      high: number,
      a: number,
      b: number,
      offset: number,
    ) => {
      m.tile(paint, y - offset, s < 0 ? -high : low, s < 0 ? -low : high, a, b);
    };
    // A deep services channel and interrupted framing read separately at
    // a grazing angle. Keep the middle landing strip entirely clear.
    for (let j = 0; j < n; j++) {
      const a = back + ((front - back) * (j + 0.035)) / n,
        b = back + ((front - back) * (j + 0.965)) / n;
      tile(j % 3 === 0 ? "trench" : "steel", main ? 10 : 3, w - 5, a, b, 0.48);
      if (m.level === 2) continue;
      tile("carbon", main ? 12 : 6, w - 7, a + 2, b - 2, 0.75);
      tile("slate", w - 4, w - 1.5, a, b, 0.65);
      if (m.level === 0) {
        for (let k = 0; k < 3; k++)
          tile("trench", w - 12 + k * 1.6, w - 11.2 + k * 1.6, a + 3, b - 3, 1.15);
        const railX = s * (w - 1.35);
        m.box(
          j % 4 === 0 ? "ash" : "steel",
          [railX - 0.7, bellyY(a) + 0.32, a],
          [railX + 0.7, y, a + 0.9],
        );
        if (main) tile("window", w - 3, w - 2.45, a + 2, b - 2, 1.4);
      }
    }
  }
  if (!main) {
    // A single raised equipment cradle spans the middle of the long slot.
    m.box("ash", [-4.5, y - 2.7, -210], [4.5, y - 0.1, -157]);
    if (m.level === 0)
      for (let j = 0; j < 7; j++) m.tile("steel", y - 2.94, -4, 4, -207 + j * 7, -205 + j * 7);
  }
}

/** @param m - Single, already mirrored wing. @param station - Rear panel station.
 * @returns Whether this panel got split for the transverse recognition bars.
 * The stripes are part of the skin. A decal over an independently triangulated
 * swept wing disappears in slivers as the camera approaches a grazing angle.
 * Keep the station cuts where the rim changes direction at -278, then collapse
 * the unpainted panel widths toward the narrower forward waist.
 */
export function stripedFin(m: RefitSkin, station: number) {
  if (!m.params.keelMarkings || (station !== -311 && station !== -278)) return false;
  const stations =
    station === -311
      ? [-311, -299, -278]
      : m.level === 2
        ? [-278, -270, -258, -157]
        : [-278, -270, -258, -239, -218, -196, -178, -157];
  const cuts = [71, 90, 106, 121, 126, 141, 146, 161, 166, 181, 186, 201];
  const corner = (z: number, index: number): Vec3 => {
    const f = section(z),
      outer = f[2] - trim(f);
    const stock = cuts[index];
    const extent = section(-258);
    const scale = Math.min(1, (outer - f[1]) / (extent[2] - trim(extent) - extent[1]));
    return plate(f, stock === undefined ? outer : f[1] + (stock - f[1]) * scale, -1);
  };
  for (const [j, z] of stations.entries()) {
    const end = stations[j + 1];
    if (end === undefined) break;
    for (let i = 0; i < cuts.length; i++) {
      const painted = i >= 2 && i % 2 === 0 && z >= -299 && z < (i === 10 ? -270 : -258);
      const paint = painted
        ? "stripe"
        : (i + j) % 5 === 0
          ? "dusk"
          : (i + j) % 3 === 0
            ? "pale"
            : "shell";
      m.face(paint, down, corner(z, i), corner(z, i + 1), corner(end, i + 1), corner(end, i));
    }
  }
  return true;
}

/** @param m - All central ventral panels. Side plates meet the original
 * wing root exactly. Omit the centre completely over each open pocket.
 */
export function ventral(m: RefitSkin) {
  for (const [i, z] of ventralStations.entries()) {
    const f = ventralStations[i + 1];
    if (f === undefined) break;
    const pocket =
      z >= dock.back && z < dock.front
        ? dock
        : z >= trench.back && z < trench.front
          ? trench
          : undefined;
    const y = bellyY(z),
      h = bellyY(f),
      painted = m.params.keelMarkings && z >= trench.front;
    const inner = (station: number) => (pocket ? pocket.half : painted ? halfStripe(station) : 0);
    const a = inner(z),
      b = inner(f),
      outer = section(z)[1],
      end = section(f)[1];
    if (!pocket && painted) {
      m.face("stripe", down, [-a, y, z], [a, y, z], [b, h, f], [-b, h, f]);
    }
    for (const s of [-1, 1]) {
      const point = (u: number, v: number): Vec3 => {
        const x = a + (outer - a) * u,
          w = b + (end - b) * u;
        return [s * (x + (w - x) * v), y + (h - y) * v, z + (f - z) * v];
      };
      const n = m.level === 2 ? 1 : Math.ceil((f - z) / (m.level === 0 ? 18 : 45));
      const bands = m.level === 0 ? 4 : 2;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < bands; c++) {
          const l = c / bands,
            k = (c + 1) / bands,
            back = r / n,
            front = (r + 1) / n;
          const finish = (i + r + c) % 7;
          const paint =
            pocket && c === 0 && m.level !== 2
              ? "pale"
              : finish === 0
                ? "ash"
                : finish < 3
                  ? "dusk"
                  : "shell";
          m.face(paint, down, point(l, back), point(k, back), point(k, front), point(l, front));
        }
    }
  }
  lining(m, dock, true);
  lining(m, trench, false);
}
