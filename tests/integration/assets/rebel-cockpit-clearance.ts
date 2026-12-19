import type { Vec3 } from "@scenurgy/contracts";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect } from "vitest";
import type { Draw } from "./starship-probes";

type Tri = readonly [Vec3, Vec3, Vec3];
type Box = { lo: Vec3; hi: Vec3 };
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, mul(sub(b, a), t));
function triangles(d: Draw): Tri[] {
  const ret: Tri[] = [];
  const p = (i: number): Vec3 => {
    const j = 3 * d.mesh.indices[i]!;
    return [d.mesh.positions[j]!, d.mesh.positions[j + 1]!, d.mesh.positions[j + 2]!];
  };
  for (let i = d.range.firstIndex; i < d.range.firstIndex + d.range.indexCount; i += 3)
    ret.push([p(i), p(i + 1), p(i + 2)]);
  return ret;
}
function bounds(tris: readonly Tri[]): Box {
  const lo: [number, number, number] = [Infinity, Infinity, Infinity];
  const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const tri of tris)
    for (const v of tri)
      for (const j of [0, 1, 2] as const) {
        lo[j] = Math.min(lo[j], v[j]);
        hi[j] = Math.max(hi[j], v[j]);
      }
  return { lo, hi };
}
function overlaps(a: Box, b: Box) {
  return ([0, 1, 2] as const).every((k) => a.lo[k] <= b.hi[k] && b.lo[k] <= a.hi[k]);
}
/** Segment distance in units of its own length, using the emitted indexed planes. */
function hit(eye: Vec3, dir: Vec3, [a, b, c]: Tri): number {
  const ab = sub(b, a),
    ac = sub(c, a),
    h = cross(dir, ac),
    det = dot(ab, h);
  if (Math.abs(det) < 1e-10) return Infinity;
  const s = sub(eye, a),
    u = dot(s, h) / det;
  if (u < -1e-8 || u > 1 + 1e-8) return Infinity;
  const q = cross(s, ab),
    v = dot(dir, q) / det;
  if (v < -1e-8 || u + v > 1 + 1e-8) return Infinity;
  return dot(ac, q) / det;
}
function intersects(a: Tri, b: Tri): boolean {
  function cuts(a: Tri, b: Tri) {
    for (const i of [0, 1, 2] as const) {
      const start = a[i],
        delta = sub(a[(i + 1) % 3]!, start),
        t = hit(start, delta, b);
      if (t > 0.0001 && t < 0.9999) return true;
    }
    return false;
  }
  return cuts(a, b) || cuts(b, a);
}
const kind = (id: string) =>
  id.startsWith("live.stick") ? "stick" : id.startsWith("live.throttle") ? "throttle" : undefined;
const moving = (r: { part: string }) => kind(r.part) !== undefined;
function sample(tris: readonly Tri[], m: Matrix, pivot: Vec3): Tri[] {
  const f = (v: Vec3): Vec3 => {
    const r = Vector3.TransformCoordinates(Vector3.FromArray(sub(v, pivot)), m);
    return add([r.x, r.y, r.z], pivot);
  };
  return tris.map(([a, b, c]) => [f(a), f(b), f(c)]);
}
function pivot(tris: readonly Tri[]): Vec3 {
  const { lo, hi } = bounds(tris);
  return [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
}
/** The aircraft and native eye share the body transform during banking,
 * so their relative positions stay unchanged; the hand controls do not.
 * Exercise the same Babylon yaw/pitch/roll order, translations and AABB
 * hinge as LiveCockpit.finish/update under all full-input sign combinations. */
export function cockpitClearance(
  all: readonly Draw[],
  eye: Vec3,
  stock: readonly Draw[],
  retired: RegExp,
) {
  const parts = all.map((d) => ({ ...d, tri: triangles(d) }));
  const legacy = stock.filter((d) => retired.test(d.part));
  expect(legacy.length, "stock fixture must contain the superseded instruments").toBeGreaterThan(0);
  expect(parts.filter((d) => retired.test(d.part)).map((d) => d.part)).toEqual([]);
  const fixed = parts
    .filter((d) => !moving(d))
    .map((d) => ({ ...d, box: bounds(d.tri), cells: d.tri.map((t) => ({ t, box: bounds([t]) })) }));
  const controls = (["stick", "throttle"] as const).map((control) => {
    const tri = parts.filter((d) => kind(d.part) === control).flatMap((d) => d.tri);
    expect(tri.length, control).toBeGreaterThan(0);
    return { control, tri, p: pivot(tri) };
  });
  const screens = fixed.filter((d) => d.part.startsWith("live.screen."));
  const writes = new Map<string, number>();
  const remember = (s: string) => writes.set(s, (writes.get(s) ?? 0) + 1);
  const screensPoints = screens.map((s) => {
    for (const f of fixed) {
      if (f.part === s.part || !overlaps(f.box, s.box)) continue;
      if (
        s.tri.some((t) => f.cells.some((v) => overlaps(bounds([t]), v.box) && intersects(t, v.t)))
      )
        remember(s.part + " intersects " + f.part);
    }
    // Match the exact diagonal and corner vertices from the two native draw
    // triangles, then probe boundaries plus interior, not a single center.
    const [t0, t1] = s.tri;
    const key = (a: Vec3) => a.join(",");
    const unique = t1!.find((v) => !t0!.some((t) => key(v) === key(t)))!;
    const diag = t0!.findIndex((v) => !t1!.some((t) => key(v) === key(t)));
    const a = t0![diag]!,
      b = t0![(diag + 1) % 3]!,
      c = t0![(diag + 2) % 3]!;
    const pts: Vec3[] = [];
    for (const u of [0, 0.22, 0.5, 0.78, 1])
      for (const v of [0, 0.22, 0.5, 0.78, 1]) pts.push(mix(mix(a, b, u), mix(c, unique, u), v));
    return { s, pts };
  });
  const inputs = [
    [0, 0, 0, 0],
    [0, 0, 0, -0.12],
    [0, 0, 0, 0.53],
  ];
  for (const p of [-1, 1])
    for (const y of [-1, 1])
      for (const r of [-1, 1]) for (const t of [-0.12, 0.53]) inputs.push([p, y, r, t]);
  for (const [p, y, r, t] of inputs) {
    const pose = controls.map((g) => ({
      ...g,
      tri: sample(
        g.tri,
        g.control === "stick"
          ? Matrix.RotationYawPitchRoll(r! * 0.15, p! * 0.3, y! * 0.28 + r! * 0.18)
          : Matrix.RotationYawPitchRoll(0, t!, 0),
        g.p,
      ),
    }));
    for (const { s, pts } of screensPoints)
      for (const target of pts) {
        const dir = sub(target, eye),
          ray = bounds([[eye, target, eye]]);
        let first = "",
          limit = 0.998;
        for (const part of [
          ...fixed,
          ...pose.map((m) => ({
            part: "live." + m.control,
            tri: m.tri,
            appearance: "",
            box: bounds(m.tri),
          })),
        ]) {
          if (
            part.part === s.part ||
            part.appearance.endsWith(".glass") ||
            !overlaps(ray, part.box)
          )
            continue;
          for (const tri of part.tri) {
            const k = hit(eye, dir, tri);
            if (k > 0.008 && k < limit) {
              first = part.part;
              limit = k;
            }
          }
        }
        if (first) remember(s.part + " blocked by " + first);
      }
    const [stick, throttle] = pose;
    if (
      overlaps(bounds(stick!.tri), bounds(throttle!.tri)) &&
      stick!.tri.some((a) =>
        throttle!.tri.some((b) => overlaps(bounds([a]), bounds([b])) && intersects(a, b)),
      )
    )
      remember("stick crosses throttle");
    for (const m of pose) {
      const box = bounds(m.tri);
      for (const part of fixed) {
        // The cylindrical moving shaft necessarily occupies its own mount
        // hole/boot. No other owner is exempt from triangle crossings.
        if (part.part === "socket." + m.control) continue;

        if (!overlaps(box, part.box)) continue;
        for (const tri of m.tri) {
          const cell = bounds([tri]);
          if (part.cells.some((b) => overlaps(cell, b.box) && intersects(tri, b.t))) {
            remember(m.control + " crosses " + part.part);
            break;
          }
        }
      }
    }
  }
  const found = [...writes].sort((a, b) => a[0].localeCompare(b[0]));
  expect(found).toEqual([]);
}
