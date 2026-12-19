import type { Bounds } from "../contracts";
import {
  fade,
  type Knot,
  type LandSurface,
  noise,
  outside,
  STAGE,
} from "./fields";

// Keep the draw in the same transparent pass, including pages whose
// vertices all sit over deep water. Vertex alpha restores the original
// 0.86 in salt water and on the wet lip of a freshwater bank.
export const WATER_MAX = 0.998;
const clearAlpha = 0.86 / WATER_MAX;

/**
 * Relative optical depth, not a second bathymetric mesh. Linear return
 * from quartz shallows survives farther than from a dark rock slope.
 * The same clipped vertices serve water, picking and the optical finish.
 * @param target - Existing linear RGBA vertex buffer under construction.
 * @param field - Page terrain, with a shared 24 m fetch/curvature cache.
 * @param p - Submerged station of an edge in absolute world metres.
 * @param q - Dry station of that edge, or p itself inside a wet cell.
 * @param t - Physical waterline intersection, or zero inside a wet cell.
 * @param normalY - Up component already sampled by the ground zipper.
 * @param opening - Native window within a sparse 64 m terrain apron.
 * @param offset - Destination RGBA slot in complete-sheet order.
 */
export function waterColumn(
  target: number[],
  field: LandSurface,
  p: Knot,
  q: Knot,
  t: number,
  normalY: (v: Knot) => number,
  opening?: Bounds,
  offset = target.length,
): void {
  const write = (r: number, g: number, b: number, a: number) => {
    target[offset] = r;
    target[offset + 1] = g;
    target[offset + 2] = b;
    target[offset + 3] = a;
  };
  const x = p.x + t * (q.x - p.x),
    z = p.z + t * (q.z - p.z);
  // A connected river can retain its coastal stock far inland even when
  // the local terrain halo no longer needs a sea contour. No salt there.
  const sea = Number.isFinite(p.sea) && Number.isFinite(q.sea)
    ? p.sea + t * (q.sea - p.sea) : Infinity;
  // Unbounded distance means no river or lake. Avoid Infinity - Infinity.
  const fresh =
    Number.isFinite(p.fresh) && Number.isFinite(q.fresh)
      ? p.fresh + t * (q.fresh - p.fresh)
      : Infinity;
  const depth = p === q ? STAGE - p.y : 0;
  const seed = field.landscape.seed;
  const plume = noise(seed ^ 71, x, z, 112);
  // A river or inland lake always wins over the marine palette on the dry
  // side of the sea contour. Dilute a mouth over tens of metres offshore.
  // Do not accidentally whiten a lake merely because its map has a sea.
  const salt = fade(sea, 10) * (1 - fade(fresh - 1, 11) * fade(-sea - 3, 38));
  const beyond = depth < 4 && opening ? outside({ x, z }, opening) : 0;
  const film = 0.135 + 0.865 * fade(beyond, 36);
  // A dark freshwater basin has a muted olive edge and a cool deep centre.
  // The coarse apron integrates rather than stretches the narrow wet band.
  const bar = salt < 1 ? fade(depth, 3.1 + 0.75 * plume) * film : 0;
  const r = 0.009 + bar * 0.025,
    g = 0.077 + plume * 0.012 + bar * 0.059,
    b = 0.109 + plume * 0.018 + bar * 0.025;
  // The bottom of a lake stops showing through with depth. In particular,
  // the four-metre live soil and the coarser, untextured bed meet under
  // water without exposing a rectangular change of substrate at six metres.
  const alpha =
    clearAlpha + (1 - clearAlpha) * (1 - salt) * (1 - fade(depth - 0.85, 4.65));
  if (salt === 0) {
    write(r, g, b, alpha);
    return;
  }

  let red = 0.005,
    green = 0.069 + plume * 0.014,
    blue = 0.152 + plume * 0.023;
  if (depth < 4) {
    // Only the first few metres can return the colour of the bed. Reuse
    // the same continental survey that selects beach, marsh or headland
    // on land, never scan polygons or neighbouring pages per fragment.
    // A wide apron cell already surveyed its endpoint banks. A fresh
    // 24 m exposure stencil per clipped remote vertex can re-query the
    // entire coastline. Keep exact optics at the shared fine boundary,
    // then use an existing bank endpoint in the optical far field.
    const bank =
      beyond >= 36
        ? (p.bankProfile ?? q.bankProfile)
        : ((p === q ? p.bankProfile : undefined) ??
          field.landscape.shoreline?.at({ x, z }));
    const rock = bank?.rock ?? 0,
      mud = bank?.marsh ?? 0,
      sand = Math.max(0, 1 - rock - mud);
    const ny = normalY(p);
    // 1-cos(theta) rejects nearly horizontal bottoms. Changes of about
    // 9° to 31° progressively attenuate the glancing return of steep banks.
    const slope = 1 - fade(1 - ny - t * (normalY(q) - ny) - 0.012, 0.13);
    const shoal = noise(seed ^ 781, x, z, 31);
    const column = depth * (1 + 1.42 * rock + 0.54 * mud + 0.87 * slope);
    // Deep water takes over after 1.52–3.98 m over sand. This fluctuates
    // alongshore over sub-bay tongues; it is not a fixed-width outline.
    const bottom = film * fade(column, 2.75 + 0.78 * shoal + 0.45 * plume);
    // The existing animated finish reads red > .058 as breaking water.
    // Only an open, energetic intertidal strip reaches that code. Dampen
    // sheltered creeks and foreshorten the optical wash over a cliff.
    const breaker =
      film *
      (1 - mud) *
      (1 - 0.29 * rock) *
      (0.84 + 0.16 * shoal) *
      fade(column, 0.45 + 0.14 * shoal + 0.12 * sand);
    red +=
      bottom * (0.029 * sand + 0.017 * mud + 0.008 * rock) + 0.192 * breaker;
    green +=
      bottom * (0.202 * sand + 0.061 * mud + 0.052 * rock) + 0.102 * breaker;
    blue +=
      bottom * (0.141 * sand + 0.009 * mud + 0.049 * rock) + 0.083 * breaker;
  }
  write(
    r + salt * (red - r),
    g + salt * (green - g),
    b + salt * (blue - b),
    alpha,
  );
}
