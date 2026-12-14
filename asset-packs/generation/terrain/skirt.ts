import type { Portal } from "./caves";
import type { XYZ, XZ } from "../contracts";
import { type LandSurface, PITCH } from "./fields";

/** The physical top of the entrance. An outer sample has no native index;
 * the inner knots are exactly the eroded vertices returned by Nature. */
export type Rim = XYZ & { index?: number; nx: number; ny: number; nz: number };
type Face = readonly [Rim, Rim, Rim];

/** Walk two convex XZ rings in angular order. Advancing one rim by one
 * vertex at a time consumes every edge exactly once despite non-uniform
 * native sampling. The top is not necessarily flat: the axial outcrop
 * must agree between walking/support queries and the submitted mesh. */
export function stitch(cave: Portal, surface: LandSurface) {
  const v = cave.geometry().positions;
  const inner = new Map<string, Rim>();
  for (let j = 0; j < v.length; j += 3) {
    const u = Number(v[j]),
      h = Number(v[j + 1]),
      station = Number(v[j + 2]);
    if (station > 16 || h < 0 || (station !== 0 && station !== 16 && Math.abs(u) !== 8)) continue;
    inner.set(String(u) + "/" + String(station), {
      ...cave.world(u, station),
      y: cave.y + h,
      index: j / 3,
      nx: 0,
      ny: 0,
      nz: 0,
    });
  }
  const { min, max } = cave.collar;
  const ring = [...inner.values()];
  const push = (x: number, z: number) =>
    ring.push({ x, z, y: surface.knot(x, z).y, nx: 0, ny: 0, nz: 0 });
  for (let x = min.x; x <= max.x; x += PITCH) {
    push(x, min.z);
    push(x, max.z);
  }
  for (let z = min.z + PITCH; z < max.z; z += PITCH) {
    push(min.x, z);
    push(max.x, z);
  }
  const angle = (v: Rim) => Math.atan2(v.x - cave.centre.x, v.z - cave.centre.z);
  ring.sort((a, b) => angle(a) - angle(b));
  let i: Rim | undefined, o: Rim | undefined;
  for (const v of ring) {
    if (v.index !== undefined) i = v;
    else o = v;
  }
  if (!i || !o) throw Error("Empty aperture boundary");
  const faces: Face[] = [];
  for (const p of ring) {
    const ax = o.x - i.x,
      ay = o.y - i.y,
      az = o.z - i.z;
    const bx = p.x - i.x,
      by = p.y - i.y,
      bz = p.z - i.z;
    const nx = ay * bz - az * by,
      ny = az * bx - ax * bz,
      nz = ax * by - ay * bx;
    if (ny <= 0) throw Error("Inverted aperture collar");
    const face: Face = [i, o, p];
    for (const v of face) {
      v.nx += nx;
      v.ny += ny;
      v.nz += nz;
    }
    faces.push(face);
    if (p.index !== undefined) i = p;
    else o = p;
  }
  for (const v of ring) {
    const len = Math.hypot(v.nx, v.ny, v.nz);
    v.nx /= len;
    v.ny /= len;
    v.nz /= len;
  }
  return faces;
}

/** @returns The visible top on a stitched fan, not the hidden soil datum.
 * A point in the central approach has a separate native grade query. */
export function skirtHeight(faces: readonly Face[], p: XZ): number | undefined {
  for (const [a, b, c] of faces) {
    const ax = b.x - a.x,
      az = b.z - a.z,
      bx = c.x - a.x,
      bz = c.z - a.z;
    const x = p.x - a.x,
      z = p.z - a.z,
      d = ax * bz - az * bx;
    const u = (x * bz - z * bx) / d,
      v = (z * ax - x * az) / d;
    if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8)
      return a.y + u * (b.y - a.y) + v * (c.y - a.y);
  }
  return;
}
