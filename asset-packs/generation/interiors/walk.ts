import type { XZ } from "../contracts";
import {
  distance,
  overlap,
  points,
  rectangle,
  within,
  xz,
  type Chamber,
  type Poly,
} from "./geometry";

/** @param room - Convex volume. @param obstacles - Padded and oriented
 * envelopes after placing a hard item. @returns A connected set of protected
 * aisles, when a single fan cannot pass both sides of a large object.
 *
 * Endpoints are checked against the eroded room. Convexity then guarantees
 * a disk stays inside along every segment. Corners of expanded occupied
 * surfaces provide deterministic turn candidates without a floor raster. */
export function detour(room: Chamber, obstacles: readonly Poly[]): Poly[] | undefined {
  const margin = room.kind === "cave" ? 1.12 : 0.82;
  const clear = (test: Poly) => !obstacles.some((o) => overlap(test, o));
  const routes = room.cell.ports.map((s) =>
    rectangle(xz(s.at), Math.PI / 2 - s.yaw, s.width + 0.2, 2.6),
  );
  if (!routes.every(clear)) return;
  const doors = room.cell.ports.map(({ at, yaw }) => ({
    x: at[0] - 1.2 * Math.cos(yaw),
    z: at[2] - 1.2 * Math.sin(yaw),
  }));
  if (!doors.length) return;
  const valid = (p: XZ) =>
    within(room.cell.outline, p, margin) && clear(rectangle(p, 0, 1.16, 1.16));
  if (!doors.every(valid)) return;
  const nodes = [...doors];
  // Only a bounded set of near-obstacle vertices is needed; no work scales
  // with the dimensions or position of the surrounding universe.
  for (const obstacle of obstacles) {
    if (nodes.length >= 64) break;
    const corners = points(obstacle);
    for (const [i, p] of corners.entries()) {
      let x = p.x,
        z = p.z;
      for (const offset of [1, corners.length - 1]) {
        const q = corners[(i + offset) % corners.length];
        if (!q) continue;
        const s = 0.86 / distance(p, q);
        x += (p.x - q.x) * s;
        z += (p.z - q.z) * s;
      }
      if (valid({ x, z })) nodes.push({ x, z });
    }
  }
  const reached = new Set([0]);
  let pending = doors.length - 1;
  for (const i of reached) {
    if (!pending) break;
    const p = nodes[i];
    if (!p) continue;
    for (const [j, q] of nodes.entries()) {
      if (reached.has(j)) continue;
      const yaw = Math.atan2(q.x - p.x, q.z - p.z);
      const piece = rectangle(
        { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 },
        yaw,
        1.1,
        distance(p, q) + 1.1,
      );
      if (!clear(piece)) continue;
      routes.push(piece);
      reached.add(j);
      if (j < doors.length) --pending;
      if (!pending) break;
    }
  }
  return pending ? undefined : routes;
}
