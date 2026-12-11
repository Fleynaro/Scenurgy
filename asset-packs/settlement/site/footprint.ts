import { sitePose } from "./contact";
import type { SiteBounds } from "../builders/site/stream";
import { directions } from "./lattice";
import { sitePedestrian, type SitePlacement } from "./model";

/** @param piece - Candidate orientation and subcell contact inset.
 * @param bounds - Actual union in the stock's local metric frame.
 * @param step - Metres per cell. @param size - Survey side in cells.
 * @param mask - Admitted cell-centre polygon mask. @param port - Outward access cell or −1.
 * @param shared - Receives projections into a permitted shared approach or paired cell.
 * @returns Additional occupied cells outside the foundation, or undefined when a hard
 * boundary cannot contain the transformed recipe. Touching an edge consumes no area. */
export function stockSpill(
  piece: SitePlacement,
  bounds: SiteBounds,
  step: number,
  size: number,
  mask: ReadonlySet<number> | undefined,
  port: number,
  shared?: number[],
): number[] | undefined {
  const pose = sitePose(piece, step),
    [dx, dz] = directions[pose.turn];
  // Each quarter turn maps the local axes to exact signed cardinal axes.
  const corners = [bounds.min, bounds.max].map(
    ([u, , v]) => [pose.x + dz * u + dx * v, pose.z - dx * u + dz * v] as const,
  );
  const ax = Math.min(...corners.map(([x]) => x)),
    bx = Math.max(...corners.map(([x]) => x));
  const az = Math.min(...corners.map(([, z]) => z)),
    bz = Math.max(...corners.map(([, z]) => z));
  // Integral survey edges can round by a few ulps through metric translation and division.
  const ratio = (x: number) => {
    const v = x / step,
      n = Math.round(v);
    return Math.abs(n - v) <= 8 * Number.EPSILON * (size + 1) ? n : v;
  };
  const left = Math.floor(ratio(ax)),
    right = Math.ceil(ratio(bx)) - 1,
    top = Math.floor(ratio(az)),
    bottom = Math.ceil(ratio(bz)) - 1;
  const [x0, z0, x1, z1] = piece.region ?? [0, 0, size - 1, size - 1];
  if (left < x0 || right > x1 || top < z0 || bottom > z1) return;
  const [cx, cz] = piece.at,
    [fx, fz] = directions[piece.turn];
  const hx = ((piece.turn % 2 ? piece.depth : piece.width) - 1) / 2,
    hz = ((piece.turn % 2 ? piece.width : piece.depth) - 1) / 2;
  const extra: number[] = [];
  for (let z = top; z <= bottom; z++)
    for (let x = left; x <= right; x++) {
      const i = z * size + x;
      if (mask && !mask.has(i)) return;
      if (Math.abs(x - cx) <= hx && Math.abs(z - cz) <= hz) continue;
      // The paired role alone may share the joint reservation; its verified facing
      // and metric contact keep the two physical pieces apart (checkStations).
      if (piece.joint && x === cx - fx && z === cz - fz) {
        shared?.push(i);
        continue;
      }
      if (i === port) {
        // An overhanging sill can share its own approach only outside the walker envelope.
        const px = (x + 0.5) * step,
          pz = (z + 0.5) * step;
        const gap = Math.hypot(Math.max(ax - px, px - bx, 0), Math.max(az - pz, pz - bz, 0));
        if (gap < sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM)
          return;
        shared?.push(i);
        continue;
      }
      extra.push(i);
    }
  return extra;
}
