import { obsoletePocket } from "./fascia";
import type { Vec3 } from "@scenurgy/contracts";
import type { Skin } from "../../../shared/deck-vehicle/skin";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import type { Level } from "../../../shared/deck-vehicle/controls";
import type { Recipe } from "./parameters";
import { directory, layers, sizes } from "./stock";

/** Indexed exterior strips are grouped by residence tier, not by draw.
 * One immutable directory drives both material assignment and picking. */
export type Region = readonly [
  path: string,
  role: string,
  paint: Paint,
  through: Level,
  vertices: number,
  indices: number,
  offset: number,
];
export type Kit = Skin<Recipe>;
type Point = { position: Vec3; normal: Vec3 };

/** @param x - Transverse metre. @param y - Stock y above drawing datum.
 * @param z - Positive forward. @returns A parked occurrence, recentered
 * between the source extremes -6.72005 and +3.04788 with underside on Y=0. */
export const local = (x: number, y: number, z: number): Vec3 => [x, y - 0.19905, z + 1.83608];
const cache = new Map<number, Promise<DataView>>();
/** @param tier - Exclusive data layer, 0 near-only, 2 permanent. @returns
 * Checked private CPU data. Only output batches are transferred to the UI. */
async function unpack(tier: number) {
  const text = layers[tier];
  if (!text) throw Error("AAT survey layer unavailable");
  const input = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const stream = new Blob([input]).stream().pipeThrough(new DecompressionStream("gzip"));
  const bytes = await new Response(stream).arrayBuffer();
  if (bytes.byteLength !== sizes[tier]) throw Error("AAT survey length mismatch");
  return new DataView(bytes);
}
/** @param level - Highest layer the observer needs. @returns Active
 * geometry with 18-byte interleaved XYZ float and signed normal triples.
 * The decoder does not touch the compressed near layer at a distance. */
export async function survey(level: Level) {
  const available = new Map<number, DataView>();
  for (let tier = 2; tier >= level; tier--) {
    const job = cache.get(tier) ?? unpack(tier);
    cache.set(tier, job);
    available.set(tier, await job);
  }
  return directory
    .filter((r) => r[3] >= level)
    .map(([path, role, paint, tier, count, length, offset]) => {
      const view = available.get(tier);
      if (!view) throw Error("AAT surface group not resident");
      const vertices = Array.from({ length: count }, (_, i): Point => {
        const start = offset + 18 * i;
        const n = (d: number) => view.getInt16(start + 12 + d, true) / 32767;
        return {
          position: local(
            view.getFloat32(start, true),
            view.getFloat32(start + 4, true),
            view.getFloat32(start + 8, true),
          ),
          normal: [n(0), n(2), n(4)],
        };
      });
      const byIndex = (i: number) => {
        const v = vertices[view.getUint16(offset + 18 * count + i * 2, true)];
        if (!v) throw Error("Missing AAT vertex");
        return v;
      };
      return { path, role, paint, tier, length, byIndex };
    });
}
/** @param a - First point. @param b - Next point. @returns New section
 * edge position and its interpolated normal. Plane x=0 keeps every
 * source triangle on the negative side; no random whole-triangle culling. */
function crossing(a: Point, b: Point): Point {
  const t = a.position[0] / (a.position[0] - b.position[0]);
  const mix = (u: Vec3, v: Vec3): Vec3 => [
    u[0] + t * (v[0] - u[0]),
    u[1] + t * (v[1] - u[1]),
    u[2] + t * (v[2] - u[2]),
  ];
  return { position: mix(a.position, b.position), normal: mix(a.normal, b.normal) };
}
/** @param m - Native two-pass batch writer. @param paint - Material role.
 * @param a - First surveyed corner. @param b - Second. @param c - Third.
 * Keep the original corner normals, including sharp seams across islands.
 * As a defence against section points at seams, reject sub-micron slivers. */
function facet(m: Kit, paint: Paint, a: Point, b: Point, c: Point) {
  const [x, y, z] = a.position,
    [u, v, w] = b.position,
    [l, h, r] = c.position;
  const normal: Vec3 = [
    (v - y) * (r - z) - (w - z) * (h - y),
    (w - z) * (l - x) - (u - x) * (r - z),
    (u - x) * (h - y) - (v - y) * (l - x),
  ];
  // A cut through a seam can leave a triangle narrower than the
  // Float32 round-trip. Its altitude is twice area / longest side.
  const area = Math.hypot(...normal);
  if (
    area < 1e-8 ||
    area < 0.000004 * Math.max(Math.hypot(u - x, v - y, w - z), Math.hypot(l - x, h - y, r - z))
  )
    return;
  m.face(paint, normal, a.position, b.position, c.position, undefined, (point) => {
    const n = point === a.position ? a.normal : point === b.position ? b.normal : c.normal;
    // Source bevels may average normals across opposite sides of a
    // knife edge. Only keep a corner normal in the outward hemisphere
    // after inverse-transpose stretching. Otherwise use this very face,
    // not the normal from the opposite side, without changing topology.
    const alignment =
      (n[0] * normal[0]) / m.p.width ** 2 +
      (n[1] * normal[1]) / m.p.height ** 2 +
      (n[2] * normal[2]) / m.p.length ** 2;
    return alignment > 0.06 * area ? n : normal;
  });
}
/** Consecutive stock facets used to switch from black to bronze by
 * triangle centroid. Cut the material boundary at one continuous height
 * on the leading face. This changes neither the outside trajectory of a
 * facet nor its place in the original contact stream. */
function leading(m: Kit, paint: Paint, path: string, a: Point, b: Point, c: Point) {
  const edge = 0.194;
  const tri = [a, b, c] as const;
  if ((path !== "skirt.lip" && path !== "skirt.belly") || tri.some((v) => v.position[2] < 2.28)) {
    facet(m, paint, a, b, c);
    return;
  }
  for (const below of [true, false]) {
    const side = (v: Point) => (below ? edge - v.position[1] : v.position[1] - edge);
    const poly: Point[] = [];
    let last: Point = c;
    for (const next of tri) {
      const p = side(last),
        q = side(next);
      if (p * q < 0) {
        const t = p / (p - q);
        const mix = (u: Vec3, v: Vec3): Vec3 => [
          u[0] + (v[0] - u[0]) * t,
          u[1] + (v[1] - u[1]) * t,
          u[2] + (v[2] - u[2]) * t,
        ];
        poly.push({
          position: mix(last.position, next.position),
          normal: mix(last.normal, next.normal),
        });
      }
      if (q >= 0) poly.push(next);
      last = next;
    }
    const [one, two, three, four] = poly;
    if (one && two && three) {
      facet(m, below ? "joint" : "trim", one, two, three);
      if (four) facet(m, below ? "joint" : "trim", one, three, four);
    }
  }
}
/** @param m - Native skin. @param stock - Requested survey layers only.
 * The static shell proxy excludes the moving cap, so it cannot invisibly
 * obstruct the aperture. An inspection cut never changes physical stock. */
export function exterior(m: Kit, stock: Awaited<ReturnType<typeof survey>>) {
  const trace = m.contact.length === 0;
  for (const [id, role] of [
    ["roof", "crown"],
    ["body", "hull"],
    ["skirt", "skirt"],
    ["left", "pod"],
    ["right", "pod"],
  ] as const)
    m.partId(id, role);
  for (const { path, role, paint, tier, length, byIndex } of stock) {
    const lid = path === "roof.lid";
    if (path.startsWith("skirt.inlay")) continue;
    const cut = m.p.section && !lid && path !== "roof.rim";
    m.partId(path, role);
    for (let i = 0; i < length; i += 3) {
      const a = byIndex(i),
        b = byIndex(i + 1),
        c = byIndex(i + 2);
      if (trace && tier === 2 && !lid) m.contact.push(...a.position, ...b.position, ...c.position);
      if (path.startsWith("skirt.") && obsoletePocket([a.position, b.position, c.position]))
        continue;
      if (!cut || Math.max(a.position[0], b.position[0], c.position[0]) <= 0) {
        leading(m, paint, path, a, b, c);
      } else if (Math.min(a.position[0], b.position[0], c.position[0]) < 0) {
        const keep: Point[] = [];
        let prev = c;
        for (const next of [a, b, c]) {
          if (next.position[0] * prev.position[0] < 0) keep.push(crossing(prev, next));
          if (next.position[0] <= 0) keep.push(next);
          prev = next;
        }
        const [one, two, three, four] = keep;
        if (one && two && three) {
          leading(m, paint, path, one, two, three);
          if (four) leading(m, paint, path, one, three, four);
        }
      }
    }
  }
}
