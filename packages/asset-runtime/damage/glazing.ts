import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** Independent glass leaf in render order. Warped curtains are two triangles
 * with a shared diagonal. A fitted plane would miss a corner on a helix. */
export type Pane = readonly [Vec3, Vec3, Vec3, Vec3, Vec3, Vec3];

/** @param mesh - One finish batch. @param start - Six-index glass interval.
 * @returns Native vertices in the coordinate system of the batch. */
export function readPane(mesh: GalleryMesh, start: number): Pane {
  const point = (i: number): Vec3 => {
    const j = 3 * Number(mesh.indices[start + i]);
    return [
      Number(mesh.positions[j]),
      Number(mesh.positions[j + 1]),
      Number(mesh.positions[j + 2]),
    ];
  };
  return [point(0), point(1), point(2), point(3), point(4), point(5)];
}

/** @param a - End. @param b - Start. @returns Displacement in native metres. */
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param a - First vector. @param b - Second vector. @returns Scalar product. */
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param a - First edge. @param b - Second edge. @returns Oriented area vector. */
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** @param a - First corner. @param b - Second corner. @param c - Third corner.
 * @param from - Segment origin. @param motion - Complete segment vector.
 * @returns Two-sided barycentric segment contact, infinity on a miss.
 * A grazing coplanar trajectory cannot enter the sheet through its face. */
function triangle(a: Vec3, b: Vec3, c: Vec3, from: Vec3, motion: Vec3) {
  const u = sub(b, a),
    v = sub(c, a),
    h = cross(motion, v),
    det = dot(u, h);
  if (Math.abs(det) < 1e-12) return Infinity;
  const r = sub(from, a),
    s = dot(r, h) / det;
  if (s < -1e-9 || s > 1 + 1e-9) return Infinity;
  const q = cross(r, u),
    t = dot(motion, q) / det;
  if (t < -1e-9 || s + t > 1 + 1e-9) return Infinity;
  const at = dot(v, q) / det;
  return at >= -1e-9 && at <= 1 + 1e-9 ? Math.max(0, Math.min(1, at)) : Infinity;
}

/** @param p - Ordered triangles. @param from - Shot origin.
 * @param motion - Tick displacement. @returns Earliest contact in [0,1] or infinity. */
export function paneContact(p: Pane, from: Vec3, motion: Vec3) {
  return Math.min(
    triangle(p[0], p[1], p[2], from, motion),
    triangle(p[3], p[4], p[5], from, motion),
  );
}

/** @param p - Explosion centre. @param a - Start. @param b - End.
 * @returns Squared distance to a finite edge, including a collapsed edge. */
function edge(p: Vec3, a: Vec3, b: Vec3) {
  const v = sub(b, a),
    u = sub(p, a),
    t = Math.max(0, Math.min(1, dot(u, v) / (dot(v, v) || 1)));
  return dot(u, u) - 2 * t * dot(u, v) + t * t * dot(v, v);
}

/** @param p - Ordered glazing vertices. @param centre - Native explosion position.
 * @param radius - Brittle release radius in metres. @returns True when the sphere
 * reaches the face interior or any edge. A centroid test would spare a large
 * pane even on direct contact near a jamb. */
export function shatters(p: Pane, centre: Vec3, radius: number) {
  const rr = radius * radius;
  for (const [a, b, c] of [
    [p[0], p[1], p[2]],
    [p[3], p[4], p[5]],
  ] as const) {
    const n = cross(sub(b, a), sub(c, a)),
      area = dot(n, n),
      signed = dot(n, sub(centre, a));
    if (area < 1e-18 || signed * signed > rr * area) continue;
    // Edge half-spaces extend along the normal, so they classify the
    // perpendicular projection without computing its world coordinates.
    if (
      (dot(cross(sub(b, a), sub(centre, a)), n) >= 0 &&
        dot(cross(sub(c, b), sub(centre, b)), n) >= 0 &&
        dot(cross(sub(a, c), sub(centre, c)), n) >= 0) ||
      Math.min(edge(centre, a, b), edge(centre, b, c), edge(centre, c, a)) <= rr
    )
      return true;
  }
  return false;
}
