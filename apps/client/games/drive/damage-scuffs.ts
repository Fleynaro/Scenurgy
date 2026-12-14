import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Color3 } from "@babylonjs/core/Maths/math.color";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** The chip stays on this triangle through subsequent dents. Never retain
 * the world-space contact or a second copy of the entire panel. */
export interface Chip {
  i: number;
  j: number;
  k: number;
  points: Vector3[];
  tone: number;
}

type Plane = readonly [number, number, number];

/** @param poly - Polygon in barycentric space, not an extrapolated decal.
 * @param plane - Signed distances to one edge of the scoring tool at
 * each of the backing triangle's corners. @returns The surviving polygon. */
function trim(poly: Vector3[], plane: Plane) {
  const next: Vector3[] = [];
  let a = poly.at(-1);
  if (!a) return next;
  const at = (v: Vector3) => v.x * plane[0] + v.y * plane[1] + v.z * plane[2];
  let before = at(a);
  for (const b of poly) {
    const after = at(b);
    if (after > 0 !== before > 0) next.push(Vector3.Lerp(a, b, before / (before - after)));
    if (after > 0) next.push(b);
    a = b;
    before = after;
  }
  return next;
}

/** @param point - Centre in the original sheet. @param severity - Contact dose.
 * @returns A small fan of uneven flakes with separated flecks. The same
 * rest-space contact reproduces its torn edge across all material batches. */
function flakes(point: Vector3, severity: number) {
  let seed = Math.round(point.x * 241 + point.z * 467 + point.y * 601);
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pieces: {
    edges: Plane[];
    left: number;
    right: number;
    low: number;
    high: number;
    tone: number;
  }[] = [];
  const patch = (
    x: number,
    y: number,
    w: number,
    h: number,
    steps: number,
    tilt: number,
    tone: number,
  ) => {
    const vertex = (angle: number) => {
      const r = 0.46 + 0.85 * rnd(),
        u = r * w * Math.cos(angle),
        v = r * h * Math.sin(angle);
      return [
        x + u * Math.cos(tilt) - v * Math.sin(tilt),
        y + u * Math.sin(tilt) + v * Math.cos(tilt),
      ] as const;
    };
    const first = vertex(0);
    let a = first;
    for (let i = 1; i <= steps; i++) {
      const b = i === steps ? first : vertex((2 * Math.PI * i) / steps);
      // Each half-plane is precomputed once outside the triangle loop.
      const edge = (ax: number, ay: number, bx: number, by: number): Plane => [
        ay - by,
        bx - ax,
        ax * by - ay * bx,
      ];
      pieces.push({
        edges: [edge(x, y, ...a), edge(...a, ...b), edge(...b, x, y)],
        left: Math.min(x, a[0], b[0]),
        right: Math.max(x, a[0], b[0]),
        low: Math.min(y, a[1], b[1]),
        high: Math.max(y, a[1], b[1]),
        tone,
      });
      a = b;
    }
  };
  const broad = severity > 0.44;
  patch(0, -0.045, 0.415, broad ? 0.192 : 0.062, 19, 0.33 * rnd() - 0.18, 0.65);
  patch(0.31, 0.136, 0.142, broad ? 0.089 : 0.027, 9, -0.45, 0.92);
  patch(-0.26, 0.184, 0.17, broad ? 0.064 : 0.018, 8, 0.38, 0.47);
  for (let i = 0; i < 23; i++) {
    const t = ((i + 0.25) * Math.PI * 2) / 23;
    const k = 0.49 + 0.37 * rnd();
    patch(
      Math.cos(t) * k,
      Math.sin(t) * k * 0.48,
      0.026 + 0.09 * rnd(),
      0.007 + 0.03 * rnd(),
      4,
      0.97 * rnd() - 0.51,
      0.45 + 1.4 * rnd(),
    );
  }
  return pieces;
}

/** @param source - Packed backing sheet. @param spans - Authored paint only.
 * @param centre - Contact in that sheet's frame. @param inward - Local normal.
 * @param radius - Metres of paint contact. @param limit - Remaining triangle
 * budget. @param chips - Persistent clips for just this draw.
 * @param severity - Normalised contact dose.
 * @returns Triangles added. Clip *inside* each scored triangle. Long side
 * faces can be struck between vertices, where tinting corners would fail. */
export function scuff(
  source: GalleryMesh,
  spans: readonly { firstIndex: number; indexCount: number }[],
  centre: Vector3,
  inward: Vector3,
  radius: number,
  limit: number,
  chips: Chip[],
  severity: number,
) {
  let added = 0;
  const r = 1 / radius;
  const axis = Math.abs(inward.y) > 0.95 ? Vector3.Right() : Vector3.Up();
  const across = Vector3.Cross(axis, inward).normalize();
  const up = Vector3.Cross(inward, across);
  const positions = source.positions;
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    ab = new Vector3(),
    ac = new Vector3(),
    orientation = new Vector3();
  let brush: ReturnType<typeof flakes> | undefined;
  for (const span of spans) {
    for (let first = span.firstIndex; first < span.firstIndex + span.indexCount; first += 3) {
      const i = 3 * Number(source.indices[first]),
        j = 3 * Number(source.indices[first + 1]),
        k = 3 * Number(source.indices[first + 2]);
      Vector3.FromArrayToRef(positions, i, a);
      Vector3.FromArrayToRef(positions, j, b);
      Vector3.FromArrayToRef(positions, k, c);
      a.subtractInPlace(centre);
      b.subtractInPlace(centre);
      c.subtractInPlace(centre);
      if (
        Math.min(a.x, b.x, c.x) > radius ||
        Math.max(a.x, b.x, c.x) < -radius ||
        Math.min(a.y, b.y, c.y) > radius ||
        Math.max(a.y, b.y, c.y) < -radius ||
        Math.min(a.z, b.z, c.z) > radius ||
        Math.max(a.z, b.z, c.z) < -radius
      )
        continue;
      b.subtractToRef(a, ab);
      c.subtractToRef(a, ac);
      Vector3.CrossToRef(ab, ac, orientation);
      if (Math.abs(Vector3.Dot(orientation, inward)) < 0.08 * orientation.length()) continue;
      const u = Vector3.Dot(across, a) * r,
        v = Vector3.Dot(across, b) * r,
        w = Vector3.Dot(across, c) * r;
      const f = Vector3.Dot(up, a) * r,
        g = Vector3.Dot(up, b) * r,
        h = Vector3.Dot(up, c) * r;
      const l = Vector3.Dot(inward, a) * r,
        m = Vector3.Dot(inward, b) * r,
        n = Vector3.Dot(inward, c) * r;
      const left = Math.min(u, v, w),
        right = Math.max(u, v, w),
        low = Math.min(f, g, h),
        high = Math.max(f, g, h);
      if (
        left > 1 ||
        right < -1 ||
        low > 0.62 ||
        high < -0.62 ||
        Math.min(l, m, n) > 0.85 ||
        Math.max(l, m, n) < -0.85
      )
        continue;
      brush ??= flakes(centre, severity);
      for (const patch of brush) {
        if (left > patch.right || right < patch.left || low > patch.high || high < patch.low)
          continue;
        let poly = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
        for (const [aa, bb, cc] of patch.edges) {
          poly = trim(poly, [aa * u + bb * f + cc, aa * v + bb * g + cc, aa * w + bb * h + cc]);
          if (poly.length < 3) break;
        }
        if (poly.length < 3) continue;
        if (Math.max(l, m, n) > 0.85) poly = trim(poly, [0.85 - l, 0.85 - m, 0.85 - n]);
        if (Math.min(l, m, n) < -0.85) poly = trim(poly, [0.85 + l, 0.85 + m, 0.85 + n]);
        if (poly.length < 3) continue;
        const tone = patch.tone;
        if (added + poly.length - 2 > limit) return added;
        chips.push({ i, j, k, points: poly, tone });
        added += poly.length - 2;
      }
    }
  }
  return added;
}

export interface Scraps {
  positions: number[];
  indices: number[];
  colors: number[];
}

/** @param data - New sparse overlay. @param chips - Small rest-space clips.
 * @param points - Current dented corners. @param tint - Authored substrate. */
export function reveal(
  data: Scraps,
  chips: readonly Chip[],
  points: ArrayLike<number>,
  tint: Color3,
) {
  for (const { i, j, k, points: polygon, tone } of chips) {
    const start = data.positions.length / 3;
    for (const v of polygon) {
      for (let a = 0; a < 3; a++)
        data.positions.push(
          v.x * Number(points[i + a]) + v.y * Number(points[j + a]) + v.z * Number(points[k + a]),
        );
      data.colors.push(tint.r * tone, tint.g * tone, tint.b * tone, 1);
    }
    for (let i = 2; i < polygon.length; i++) data.indices.push(start, start + i - 1, start + i);
  }
}
