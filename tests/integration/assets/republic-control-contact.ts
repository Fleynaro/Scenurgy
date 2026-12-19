import type { Vec3 } from "@scenurgy/contracts";
type Tri = readonly [Vec3, Vec3, Vec3];
type Surface = { name: string; tris: Tri[] };
const axes = [0, 1, 2] as const;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
// Narrow-phase surface crossing in metres, either winding, both directions.
// Flush planar welds are not a penetration. Extents only reject impossible
// pairs; they never report a collision on their own.
function pierces(a: Vec3, b: Vec3, t: Tri) {
  const ray = sub(b, a),
    u = sub(t[1], t[0]),
    v = sub(t[2], t[0]),
    h = cross(ray, v),
    det = dot(u, h);
  if (Math.abs(det) < 1e-12) return false;
  const rel = sub(a, t[0]),
    s = dot(rel, h) / det;
  if (s < 0 || s > 1) return false;
  const q = cross(rel, u),
    r = dot(ray, q) / det;
  if (r < 0 || s + r > 1) return false;
  const d = dot(v, q) / det;
  return d > 1e-5 && d < 1 - 1e-5
    ? ([a[0] + d * ray[0], a[1] + d * ray[1], a[2] + d * ray[2]] as Vec3)
    : false;
}
function shape(tris: readonly Tri[]) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const t of tris)
    for (const p of t)
      for (const i of axes) {
        if (p[i] < lo[i]!) lo[i] = p[i];
        if (p[i] > hi[i]!) hi[i] = p[i];
      }
  return { lo, hi };
}
type Box = ReturnType<typeof shape>;
function outside(a: Box, b: Box) {
  return axes.some((i) => a.lo[i]! > b.hi[i]! || a.hi[i]! < b.lo[i]!);
}
const cache = (s: Surface) => ({
  ...s,
  box: shape(s.tris),
  cells: s.tris.map((t) => ({ t, box: shape([t]) })),
});
export function controlContacts(fixed: Surface[], neutral: Surface[]) {
  const b = shape(neutral.flatMap((r) => r.tris));
  const pivot: Vec3 = [(b.hi[0]! + b.lo[0]!) / 2, b.lo[1]!, (b.hi[2]! + b.lo[2]!) / 2];
  // Cheap conservative broad phase: no limb of a rigid grip can rotate past
  // the sphere defined by its longest rest-pose vertex-to-hinge distance.
  const reach =
    Math.max(...neutral.flatMap((s) => s.tris.flat()).map((p) => Math.hypot(...sub(p, pivot)))) +
    0.0001;
  const bounds = { lo: pivot.map((x) => x - reach), hi: pivot.map((x) => x + reach) };
  const station = fixed
    .filter((s) => !outside(bounds, shape(s.tris)))
    .map((s) => cache({ name: s.name, tris: s.tris.filter((t) => !outside(bounds, shape([t]))) }));
  // Only the bare axial shaft may geometrically mate at its own bearing.
  // Neither grips nor other furniture inherit that exemption. Bound it to
  // the measured mechanical join; an overlap elsewhere on a long pedestal still fails.
  const mates: Record<string, string[]> = {
    "actis.live.stick": ["actis.starboard.gimbal", "actis.starboard.gimbal.seal"],
    "actis.live.throttle": ["actis.port.gimbal", "actis.port.gimbal.seal"],
    "nimbus.live.stick": ["nimbus.column"],
    "aethersprite.live.stick": ["aethersprite.yoke.pedestal"],
  };
  const bad = (src: string, dst: string, p: false | Vec3) =>
    p !== false && !(mates[src]?.includes(dst) && Math.hypot(...sub(p, pivot)) < 0.055);
  return (moving: Surface[]) => {
    const hits = new Set<string>();
    for (const m of moving.map(cache))
      for (const f of station) {
        if (outside(m.box, f.box)) continue;
        for (const a of m.cells) {
          if (outside(a.box, f.box)) continue;
          for (const b of f.cells) {
            if (outside(a.box, b.box)) continue;
            if (
              axes.some(
                (i) =>
                  bad(m.name, f.name, pierces(a.t[i], a.t[(i + 1) % 3]!, b.t)) ||
                  bad(m.name, f.name, pierces(b.t[i], b.t[(i + 1) % 3]!, a.t)),
              )
            ) {
              hits.add(m.name + " -> " + f.name);
              break;
            }
          }
          if (hits.has(m.name + " -> " + f.name)) break;
        }
      }
    return [...hits];
  };
}
