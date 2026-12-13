import { sitePedestrian } from "../../site/model";
import { mix, noise, type SitePoint, type Stock } from "./stream";

type Vertex = { readonly pos: SitePoint; readonly normal: SitePoint; readonly tint: number };
/** Absolute owner grain and admitted subfacet depth budget. */
export type RunnelCut = { readonly key: number; readonly strength: number };

/** @param strength - Installed incision pressure, in [0,1]; zero preserves 1.11.
 * @param seed - Unchanged survey seed. @param x - Absolute station column.
 * @param z - Absolute station row.
 * @returns A local licence to shape an EXISTING dry fan. Do not use a page
 * address, local vertex index or camera range to choose a geological cut. */
export function runnelAt(
  strength: number | undefined,
  seed: number,
  x: number,
  z: number,
): RunnelCut | undefined {
  if (!strength) return;
  return { strength, key: (noise(seed, x, z) * 0x7fffffff) | 0 };
}

/** @param x - Lateral component. @param y - Up. @param z - Depth.
 * @returns A unit vector. Every cross product here has positive Y. */
function unit(x: number, y: number, z: number): SitePoint {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

/** @param a - Clockwise XZ triangle start. @param b - Next vertex.
 * @param c - End vertex. @returns The actual upward-facing facet normal. */
function normal(a: SitePoint, b: SitePoint, c: SitePoint) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  return unit(y * w - z * v, z * u - x * w, x * v - y * u);
}

/** @param a - First vertex. @param b - Next vertex. @param c - Third vertex.
 * @param u - Weight at a. @param v - Weight at b.
 * @returns Point on the uncut support, before any vertical erosion. */
function bary(a: SitePoint, b: SitePoint, c: SitePoint, u: number, v: number): SitePoint {
  const w = 1 - u - v;
  return [
    a[0] * u + b[0] * v + c[0] * w,
    a[1] * u + b[1] * v + c[1] * w,
    a[2] * u + b[2] * v + c[2] * w,
  ];
}

/** @param a - Start of an oriented lip. @param b - Other end.
 * @param k - Interior groove vertex. @returns Inward XZ distance to this
 * lip. Moving k down by h changes the gradient by exactly h/d. */
function altitude(a: SitePoint, b: SitePoint, k: SitePoint) {
  const x = b[0] - a[0],
    z = b[2] - a[2];
  return (z * (k[0] - a[0]) - x * (k[2] - a[2])) / Math.hypot(x, z);
}

/** @param a - First station of a dry fan facet. @param b - Other station.
 * @param c - Preserved fan centre. @param pitch - Station interval in metres.
 * @param cut - Installation pressure and stable grain. @param side - Edge ordinal.
 * @returns Two on-plane lips and a lowered inner point, or no physical
 * change. Every child lies inside ABC; only the three children of PQC
 * change elevation. The other four triangulate the unchanged outer collar.
 *
 * A-------P
 * |       |  \
 * |       | K  C
 * |       |  /
 * B-------Q
 */
function groove(a: Vertex, b: Vertex, c: Vertex, pitch: number, cut: RunnelCut, side: number) {
  const up = normal(a.pos, b.pos, c.pos);
  const grade = Math.hypot(up[0], up[2]) / up[1];
  // No fluting on a path, a mild shoulder or an extreme authored spire.
  // At the upper bound a metre across climbs 4.5 m (about 77 degrees).
  const limit = 4.5;
  if (grade <= 1 || grade >= limit) return;
  const draw = (lane: number) => noise(cut.key, side, lane);
  // In units of pitch AB has length 1 and C=(.5,.5). Keep every
  // moved triangle inside .372..628 along AB. This protects the
  // maximum .20 station jitter and even the widest outcrop (.08+.29).
  // The lips are interior so an adjacent quad never needs a T vertex.
  // Inset them 4.4–11.7% from the shared edge; with lip ordinates
  // strictly inside (.37,.63) the centre cannot coincide with either lip.
  const x = 0.044 + 0.073 * draw(0),
    v = 0.372 + 0.032 * draw(1),
    w = 0.372 + 0.032 * draw(2);
  const p = bary(a.pos, b.pos, c.pos, 1 - v - x, v - x);
  const q = bary(a.pos, b.pos, c.pos, w - x, 1 - w - x);
  // Each lip gets at least 22.5% influence and the centre at least
  // 23%. Positive weights leave nonzero plan area for all three walls.
  const k = bary(p, q, c.pos, 0.225 + 0.16 * draw(3), 0.225 + 0.16 * draw(4));
  const d = Math.min(altitude(p, q, k), altitude(q, c.pos, k), altitude(c.pos, p, k));
  // |g'| is in [|g|-h/d, |g|+h/d]. Leave a 12 percentage point
  // clearance over the pedestrian limit after Float32 serialization.
  // Never dig below the lowest corner of the parent triangle.
  const room = d * Math.min(grade - (sitePedestrian.maxGrade + 0.12), limit - grade);
  // Cap the notch at 15% of the pitch. Local grain scales a valid
  // cut down, never up; skip incisions below 1% rather than shipping
  // six extra faces for an imperceptible perturbation.
  const depth =
    Math.min(0.15 * pitch, room, k[1] - Math.min(a.pos[1], b.pos[1], c.pos[1])) *
    cut.strength *
    (0.57 + 0.43 * draw(5));
  if (depth < pitch * 0.01) return;
  const floor: SitePoint = [k[0], k[1] - depth, k[2]];
  // Expose each actual inner wall at its lip. The bottom shades with
  // the mean of all three incident unit normals. No normal-map relief,
  // additional material, cover movement or separate collision proxy.
  const left = normal(c.pos, p, floor),
    right = normal(q, c.pos, floor),
    front = normal(p, q, floor);
  const bottom = unit(
    left[0] + right[0] + front[0],
    left[1] + right[1] + front[1],
    left[2] + right[2] + front[2],
  );
  const tint = (t: number) => mix(mix(a.tint, b.tint, (t - x) / (1 - 2 * x)), c.tint, 2 * x);
  return {
    p: { pos: p, normal: left, tint: tint(v) },
    q: { pos: q, normal: right, tint: tint(1 - w) },
    k: { pos: floor, normal: bottom, tint: c.tint },
  };
}

/** @param s - Existing indexed terrain writer or independent face observer.
 * @param rim - Immutable station corners in winding order.
 * @param m - The same signed 1.11 saddle, shading and pigmentation.
 * @param cut - Seed and magnitude admitted by the terrain installation.
 * @returns True after replacing a complete fan. Only the two opposite
 * sectors along the dominant measured descent may erode. This caps an
 * indivisible patch at 11 vertices and 16 triangles, even in a dense field. */
export function runnelFan(
  s: Stock,
  rim: readonly [Vertex, Vertex, Vertex, Vertex],
  m: Vertex,
  cut: RunnelCut,
) {
  const [a, b, c, d] = rim,
    pitch = d.pos[0] - a.pos[0];
  const x = Math.abs(m.normal[0]) > Math.abs(m.normal[2]);
  const first = x ? groove(a, b, m, pitch, cut, 0) : groove(b, c, m, pitch, cut, 1);
  const last = x ? groove(c, d, m, pitch, cut, 2) : groove(d, a, m, pitch, cut, 3);
  if (!first && !last) return false;
  // First-use indices are part of the small-patch paging contract. Never
  // mutate a station sample that may still belong to another facet.
  const verts: Vertex[] = [],
    indices: number[] = [];
  const write = (p: Vertex, q: Vertex, r: Vertex) => {
    if (!s.mesh.indexed) {
      s.mesh.face(
        null,
        "ground",
        "earth",
        0,
        [p.pos, q.pos, r.pos],
        [p.normal, q.normal, r.normal],
        [p.tint, q.tint, r.tint],
      );
      return;
    }
    for (const v of [p, q, r]) {
      const at = verts.indexOf(v);
      indices.push(at < 0 ? verts.push(v) - 1 : at);
    }
  };
  const sector = (u: Vertex, v: Vertex, g?: ReturnType<typeof groove>) => {
    if (!g) {
      write(u, v, m);
      return;
    }
    const { p, q, k } = g;
    write(u, v, p);
    write(p, v, q);
    write(v, m, q);
    write(u, p, m);
    write(p, q, k);
    write(q, m, k);
    write(m, p, k);
  };
  sector(a, b, x ? first : undefined);
  sector(b, c, x ? undefined : first);
  sector(c, d, x ? last : undefined);
  sector(d, a, x ? undefined : last);
  s.mesh.indexed?.(
    null,
    "ground",
    "earth",
    verts.map((v) => v.pos),
    verts.map((v) => v.normal),
    verts.map((v) => v.tint),
    indices,
  );
  return true;
}
