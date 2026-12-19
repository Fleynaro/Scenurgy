import { expect, it } from "vitest";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { buildFlight } from "../../../asset-packs/star-wars/spacecraft/flight";
import type { GalleryModel } from "@scenurgy/asset-sdk";
type V = [number, number, number];
type Tr = { owner: string; p: [V, V, V]; lo: V; hi: V };
const axes = [0, 1, 2] as const;
const mix = (a: V, b: V, t: number): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const tri = (owner: string, p: [V, V, V]): Tr => ({
  owner,
  p,
  lo: axes.map((k) => Math.min(p[0][k], p[1][k], p[2][k])) as V,
  hi: axes.map((k) => Math.max(p[0][k], p[1][k], p[2][k])) as V,
});
function triangles(model: GalleryModel, eye: V) {
  const ts: Tr[] = [];
  for (const mesh of model.meshes) {
    const pos = mesh.positions,
      ii = mesh.indices;
    for (const r of mesh.surfaces ?? [
      { part: mesh.part, sourcePart: mesh.part, firstIndex: 0, indexCount: ii.length },
    ]) {
      const owner = (r.sourcePart ?? r.part).split("/").at(-1)!;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        const p = [0, 1, 2].map((j) => {
          const off = 3 * Number(ii[i + j]);
          return [Number(pos[off]), Number(pos[off + 1]), Number(pos[off + 2])] as V;
        }) as [V, V, V];
        if (
          axes.some(
            (k) => p.every((a) => a[k] < eye[k] - 1.9) || p.every((a) => a[k] > eye[k] + 1.9),
          )
        )
          continue;
        ts.push(tri(owner, p));
      }
    }
  }
  return ts;
}
/** Strictly-interior segment against either winding of a rendered triangle, rather than a part bbox. */
function hits(a: V, b: V, t: Tr) {
  for (const k of axes)
    if (Math.max(a[k], b[k]) < t.lo[k] || Math.min(a[k], b[k]) > t.hi[k]) return false;
  const d = sub(b, a),
    e = sub(t.p[1], t.p[0]),
    f = sub(t.p[2], t.p[0]),
    h = cross(d, f),
    det = dot(e, h);
  if (Math.abs(det) < 1e-12) return false;
  const s = sub(a, t.p[0]);
  const u = dot(s, h) / det;
  if (u < -1e-7 || u > 1.0000001) return false;
  const q = cross(s, e),
    v = dot(d, q) / det;
  if (v < -1e-7 || u + v > 1.0000001) return false;
  const depth = dot(f, q) / det;
  return depth > 0.00001 && depth < 0.99999;
}
const touches = (a: Tr, b: Tr) =>
  !axes.some((k) => a.hi[k] < b.lo[k] || a.lo[k] > b.hi[k]) &&
  (axes.some((k) => hits(a.p[k], a.p[(k + 1) % 3]!, b)) ||
    axes.some((k) => hits(b.p[k], b.p[(k + 1) % 3]!, a)));

/** Clip a real opaque triangle against the pyramid from the eye to *all* four screen edges, not just
 * spot rays. A small occluder between the 49 samples must still fail. Exclude only the glass's own
 * plane and the eye apex; a rim actually intruding onto the active surface remains observable. */
function viewVolume(eye: V, corners: [V, V, V, V]) {
  const centre = mix(corners[0], corners[2], 0.5),
    inside = mix(eye, centre, 0.5);
  const plane = (a: V, b: V, c: V) => {
    let n = cross(sub(b, a), sub(c, a));
    const len = Math.hypot(...n);
    const sign = dot(n, sub(inside, a)) < 0 ? -1 : 1;
    n = n.map((q) => (q * sign) / len) as V;
    return (p: V) => dot(n, sub(p, a)) - 1e-6;
  };
  const faces = corners.map((a, i) => plane(eye, a, corners[(i + 1) % 4]!));
  faces.push(plane(corners[0], corners[1], corners[2]));
  const all = [eye, ...corners],
    lo = axes.map((k) => Math.min(...all.map((p) => p[k]))),
    hi = axes.map((k) => Math.max(...all.map((p) => p[k])));
  return (t: Tr) => {
    if (axes.some((k) => t.hi[k] < lo[k]! || t.lo[k] > hi[k]!)) return false;
    let polygon: V[] = [...t.p];
    for (const depth of faces) {
      const out: V[] = [];
      let a = polygon[polygon.length - 1]!,
        da = depth(a);
      for (const b of polygon) {
        const db = depth(b);
        if (da >= 0 !== db >= 0) out.push(mix(a, b, da / (da - db)));
        if (db >= 0) out.push(b);
        a = b;
        da = db;
      }
      if (out.length < 3) return false;
      polygon = out;
    }
    const base = polygon[0]!;
    for (let i = 1; i < polygon.length - 1; i++)
      if (Math.hypot(...cross(sub(polygon[i]!, base), sub(polygon[i + 1]!, base))) > 1e-10)
        return true;
    return false;
  };
}
it.each([
  ["high", 0],
  ["ultra", 0],
  ["high", -0.08],
  ["high", 0.15],
] as const)(
  "keeps %s ARC pilot screens readable and actuators clear at seat travel %s m",
  async (quality, slide) => {
    const f = await buildFlight("arc-170", {
      lod: "near",
      occupiedCockpit: true,
      geometry: quality,
      values: { slide },
    });
    const eye = [...f.pilot!.eye] as V,
      ts = triangles(f.model, eye),
      conflicts = new Set<string>();
    const rays: { kind: string; target: V }[] = [];
    const fullViews: { kind: string; inFront: (t: Tr) => boolean }[] = [];
    for (const kind of ["radar", "systems", "target"]) {
      const face = ts.filter((t) => t.owner.endsWith("live.screen." + kind));
      expect(face).toHaveLength(2);
      const points = [
        ...new Map(face.flatMap((t) => t.p).map((p) => [p.join(","), p])).values(),
      ].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      expect(points).toHaveLength(4);
      const [a, b, c, d] = points as [V, V, V, V];
      const inFront = viewVolume(eye, [a, b, d, c]);
      fullViews.push({ kind, inFront });
      for (const t of ts)
        if (t.owner !== face[0]!.owner && inFront(t)) conflicts.add(kind + ":glass-fov:" + t.owner);
      for (const u of [0.005, 0.1, 0.25, 0.5, 0.75, 0.9, 0.995])
        for (const v of [0.005, 0.1, 0.25, 0.5, 0.75, 0.9, 0.995]) {
          const target = mix(mix(a, c, u), mix(b, d, u), v);
          rays.push({ kind, target });
          for (const t of ts) {
            if (t.owner === face[0]!.owner) continue;
            if (hits(eye, target, t)) conflicts.add(kind + ":" + t.owner);
          }
        }
    }
    for (const kind of ["stick", "throttle"]) {
      const rot = ts.filter((t) => t.owner.includes("live." + kind)),
        fixed = ts.filter((t) => !t.owner.includes("live." + kind));
      expect(rot.length).toBeGreaterThan(10);
      const pivot = axes.map((k) => {
        const lo = Math.min(...rot.map((t) => t.lo[k])),
          hi = Math.max(...rot.map((t) => t.hi[k]));
        return k === 1 ? lo : (lo + hi) / 2;
      }) as V;
      const angles: V[] =
        kind === "throttle"
          ? [-0.12, 0, 0.13, 0.265, 0.4, 0.53].map((x) => [x, 0, 0])
          : [-1, 0, 1].flatMap((p) =>
              [-1, 0, 1].flatMap((r) =>
                [-1, 0, 1].map((y) => [0.3 * p, 0.15 * r, 0.28 * y + 0.18 * r] as V),
              ),
            );
      for (const [x, y, z] of angles) {
        const m = Matrix.RotationYawPitchRoll(y, x, z);
        const moved = rot.map((t) =>
          tri(
            t.owner,
            t.p.map((p) => {
              const v = Vector3.TransformCoordinates(Vector3.FromArray(sub(p, pivot)), m);
              return [v.x + pivot[0], v.y + pivot[1], v.z + pivot[2]] as V;
            }) as [V, V, V],
          ),
        );
        for (const r of fullViews)
          if (moved.some(r.inFront)) conflicts.add(kind + ":off-ray-overlap:" + r.kind);
        for (const r of rays)
          if (moved.some((t) => hits(eye, r.target, t)))
            conflicts.add(kind + ":reads-in-front-of-" + r.kind);
        const min = axes.map((k) => Math.min(...moved.map((t) => t.lo[k]))),
          max = axes.map((k) => Math.max(...moved.map((t) => t.hi[k])));
        for (const t of fixed) {
          if (axes.some((k) => t.hi[k] < min[k]! || t.lo[k] > max[k]!)) continue;
          if (moved.some((q) => touches(q, t))) conflicts.add(kind + ":" + t.owner);
        }
      }
    }
    expect([...conflicts].sort()).toEqual([]);
  },
  60000,
);
