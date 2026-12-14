import type { Vec3 } from "@scenurgy/contracts";
import type { SubtractiveVolume } from "../contract";
import type { ChamberFootprint, ChamberNetworkQuery } from "./contract";

/** @param labels - Measured occupancy: positive room, negative connector, zero rock.
 * @param q - Frame transform and grid dimensions from the authority, never from mesh metadata.
 * @param request - Fixed width and floor; occupancy already proves headroom and support.
 * @param corridor - The one component being certified; another generous corridor cannot lend clearance.
 * @param endpoints - Room label and footprint at each end of the measured connector.
 * @returns A cardinal polyline admitting a continuous square-prism sweep, or undefined if this
 * bounded sampler cannot find one. Failure is not a proof about all possible curved paths. */
export function traceProfile(
  labels: Int16Array,
  q: SubtractiveVolume,
  request: ChamberNetworkQuery,
  corridor: number,
  endpoints: readonly [readonly [number, ChamberFootprint], readonly [number, ChamberFootprint]],
): readonly Vec3[] | undefined {
  const [nx, , nz] = q.size,
    pitch = nx + 1,
    scale = 2 * q.cellMm;
  // Summed-area table: a continuous swept rectangle is free iff every cell whose interior it
  // meets belongs to these two rooms or THIS corridor. Grazing the exact clearance limit is legal.
  const prefix = new Int32Array(pitch * (nz + 1));
  for (let z = 0; z < nz; z++) {
    let row = 0;
    for (let x = 0; x < nx; x++) {
      const label = labels[x + nx * z];
      if (label !== corridor && label !== endpoints[0][0] && label !== endpoints[1][0]) row++;
      prefix[x + 1 + pitch * (z + 1)] = row + Number(prefix[x + 1 + pitch * z]);
    }
  }
  const stride = 2 * nx + 1,
    total = stride * (2 * nz + 1);
  // Half-cell samples include the symmetry axes of even and odd width passages. Check the
  // *swept* rectangle, not just its endpoints: a profile narrower than one sample step may
  // otherwise jump across a forbidden region. Doubled integer millimetres avoid snapping.
  /** @param a - Start half-grid index. @param b - Adjacent finish index, or the same centre.
   * @returns Whether the entire closed sweep stays in owned walkable floor at the fixed height. */
  function clear(a: number, b: number): boolean {
    const x0 = Math.floor((Math.min(a % stride, b % stride) * q.cellMm - request.widthMm) / scale);
    const x1 = Math.ceil((Math.max(a % stride, b % stride) * q.cellMm + request.widthMm) / scale);
    const z0 = Math.floor(
      (Math.min(Math.floor(a / stride), Math.floor(b / stride)) * q.cellMm - request.widthMm) /
        scale,
    );
    const z1 = Math.ceil(
      (Math.max(Math.floor(a / stride), Math.floor(b / stride)) * q.cellMm + request.widthMm) /
        scale,
    );
    return (
      x0 >= 0 &&
      z0 >= 0 &&
      x1 <= nx &&
      z1 <= nz &&
      Number(prefix[x1 + pitch * z1]) -
        Number(prefix[x0 + pitch * z1]) -
        Number(prefix[x1 + pitch * z0]) +
        Number(prefix[x0 + pitch * z0]) ===
        0
    );
  }
  const centre = (r: ChamberFootprint) => r.min[0] + r.max[0] + stride * (r.min[1] + r.max[1]);
  const start = centre(endpoints[0][1]),
    end = centre(endpoints[1][1]);
  const previous = new Int32Array(total).fill(-1),
    queue = [start];
  if (!clear(start, start)) return undefined;
  previous[start] = start;
  for (let i = 0; i < queue.length && previous[end] === -1; i++) {
    const a = Number(queue[i]),
      x = a % stride;
    for (const b of [x > 0 ? a - 1 : -1, x + 1 < stride ? a + 1 : -1, a - stride, a + stride]) {
      if (b < 0 || b >= total || previous[b] !== -1 || !clear(a, b)) continue;
      previous[b] = a;
      queue.push(b);
    }
  }
  if (previous[end] === -1) return undefined;
  // Adjacent collinear segments share their whole transverse profile; merging cannot cut a
  // corner as diagonal/path smoothing could. Floor ordinate is not a capsule-centre height.
  const turns = [end];
  let delta = 0;
  for (let b = end; b !== start; ) {
    const a = Number(previous[b]);
    if (delta !== 0 && b - a !== delta) turns.push(b);
    delta = b - a;
    b = a;
  }
  turns.push(start);
  return turns
    .reverse()
    .map(
      (p): Vec3 => [
        (q.originMm[0] + ((p % stride) * q.cellMm) / 2) / 1000,
        (q.originMm[1] + request.floorCell * q.cellMm) / 1000,
        (q.originMm[2] + (Math.floor(p / stride) * q.cellMm) / 2) / 1000,
      ],
    );
}
