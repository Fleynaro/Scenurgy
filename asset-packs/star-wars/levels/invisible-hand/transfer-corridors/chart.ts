import { need } from "./safe";
import { divisions, section, station, type Run } from "@scenurgy/levels-pack";
import type { Vec3 } from "@scenurgy/contracts";
import type { LocalPose } from "@scenurgy/asset-sdk";
import { add, cross, down, mix, sub, unit, up, type Chart } from "./surface";
/** @param at - Mount. @param normal - Outward unit vector.
 * @returns Local +Z normal with +Y as close to up as possible. A pitch
 * followed by yaw (Hamilton product) also covers the inclined light seats. */
export function frame(at: Vec3, normal: Vec3): LocalPose {
  const a = Math.atan2(normal[0], normal[2]) / 2,
    b = -Math.asin(Math.min(1, Math.max(-1, normal[1]))) / 2;
  return {
    position: at,
    rotation: [
      Math.cos(a) * Math.sin(b),
      Math.sin(a) * Math.cos(b),
      -Math.sin(a) * Math.sin(b),
      Math.cos(a) * Math.cos(b),
    ],
  };
}
/** @param chart - Local manufacturing chart. @param v - Mid-seat elevation.
 * @param facing - Sign witness, independent of wall handedness. @returns The
 * measured tangent-plane pose; the mount cannot drift when a bay is tapered. */
export function seat(chart: Chart, v: number, facing: Vec3) {
  const du = sub(chart(0.501, v), chart(0.499, v)),
    dv = sub(chart(0.5, v + 0.001), chart(0.5, v - 0.001));
  const n = unit(cross(du, dv)),
    s = n[0] * facing[0] + n[1] * facing[1] + n[2] * facing[2];
  return frame(chart(0.5, v), s > 0 ? n : [-n[0], -n[1], -n[2]]);
}
/** @param r - Validated directed run. @returns Correspondence-preserving
 * surface charts. Level geometry is piecewise linear between stations, not
 * the smooth mathematical arc: sample that same chord here to avoid pulling
 * the inside plates off a bend. Treads replace the ramp only on the deck. */
export function transferChart(r: Run) {
  const n = divisions(r),
    A = section(r.a),
    B = section(r.b),
    half = A.length / 2;
  const knots = A.slice(0, half).map(([, y]) => y / r.a.height);
  const stations = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      { at, yaw } = station(r, t),
      lateral: Vec3 = [-Math.sin(yaw), 0, Math.cos(yaw)];
    const ring = A.map(([x, y], j) =>
      add(add(at, lateral, x + (need(B[j])[0] - x) * t), up, y + (need(B[j])[1] - y) * t),
    );
    return { ring, lateral, at, yaw };
  });
  const interval = (t: number) => Math.max(0, Math.min(n - 1, Math.floor(t * n)));
  const at = (i: number, t: number) => {
    const j = interval(t);
    return mix(need(need(stations[j]).ring[i]), need(need(stations[j + 1]).ring[i]), t * n - j);
  };
  const h = (t: number) => r.a.height * (1 - t) + r.b.height * t;
  const across = (t: number) =>
    need(stations[interval(t)]).yaw + (r.turn * (t * n - interval(t))) / n;
  const tangent = (t: number): Vec3 => [Math.cos(across(t)), 0, Math.sin(across(t))];
  const inward = (t: number, sign: number): Vec3 => [
    Math.sin(across(t)) * sign,
    0,
    -Math.cos(across(t)) * sign,
  ];
  /** A point on the actual ruled skin, interpolated between adjacent Levels
   * landmarks. Use an inward, slightly downward bias on the shoulder so a
   * square shoulder and a near-horizontal vault can share the same insert. */
  const wall =
    (sign: number, start: number, end: number): Chart =>
    (u, v, d = 0) => {
      const t = start + (end - start) * u,
        idx = knots.findIndex((q) => q >= v),
        j = idx <= 0 ? (v <= 0 ? 1 : half - 1) : idx;
      const q = (v - need(knots[j - 1])) / (need(knots[j]) - need(knots[j - 1]));
      const point = (k: number) => at(sign < 0 ? k : A.length - 1 - k, t);
      const base = mix(point(j - 1), point(j), q);
      return add(
        add(base, inward(t, sign), d),
        down,
        d * 0.8 * Math.max(0, Math.min(1, (v - 0.67) / 0.12)),
      );
    };
  /** U advances along the run. V traverses the finished chord of the chosen
   * horizontal surface. On stairs only the deck locks to its start altitude. */
  const span =
    (start: number, end: number, roof = false): Chart =>
    (u, v, d = 0) => {
      const t = start + (end - start) * u,
        k = roof ? half - 1 : 0;
      const p = mix(at(k, t), at(A.length - 1 - k, t), v);
      return [
        p[0],
        (!roof && r.steps ? need(stations[interval(start + 1e-8)]).at[1] : p[1]) + (roof ? -d : d),
        p[2],
      ];
    };
  const pitch = (t: number, u: number) => r.length * (u - t);
  const band = (start: number, end: number) => {
    const t = (start + end) / 2;
    const length = pitch(start, end),
      height = h(t),
      ref = span(start, end);
    const cuts = knots.slice(1, -1);
    const witness = [
      length,
      ...[start, end].flatMap((t) => [
        h(t),
        ...knots.map((_, i) => Math.hypot(...sub(at(i, t), at(A.length - i - 1, t)))),
      ]),
      (end - start) * r.turn,
      (end - start) * (r.b.at[1] - r.a.at[1]),
    ];
    // Retain intermediate chord stations even where a single wide rack
    // crosses several treads. Their fractions are relative to this bay.
    const count = Math.round(n * (end - start));
    const spans = r.turn === 0 ? [] : Array.from({ length: count - 1 }, (_, k) => (k + 1) / count);
    return {
      start,
      end,
      length,
      height,
      cuts,
      witness,
      spans,
      wall: (s: number) => wall(s, start, end),
      floor: ref,
      ceiling: span(start, end, true),
      tangent: tangent(t),
      inward: (s: number) => inward(t, s),
    };
  };
  // A mechanical bank spanning ten little treads is preferable to ten
  // miniature banks. Keep a reasonable angular span on tight bends as well.
  const count = Math.min(
    n,
    Math.max(
      1,
      Math.ceil(r.length / r.finish.bay - 1e-9),
      Math.ceil(Math.abs(r.turn) / (Math.PI / 7)),
    ),
  );
  const bands = Array.from({ length: count }, (_, i) =>
    band(Math.round((n * i) / count) / n, Math.round((n * (i + 1)) / count) / n),
  );
  const floors = Array.from({ length: n }, (_, i) => band(i / n, (i + 1) / n));
  return { r, n, bands, floors, knots };
}
export type Bay = ReturnType<typeof transferChart>["bands"][number];
