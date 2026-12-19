import type { Vec3 } from "@scenurgy/contracts";
import { type Mason, Jig, tau } from "../kit";
import type { Role } from "../identity";

/** y, lateral/depth half extents, series offsets and degree of fluting.
 * Offsetting the centres of consecutive sections lets a sleeve bend or
 * a head bow without a skeleton. These are new modelling proportions,
 * not a retopology or a copy of the measured decorative sculpture. */
type Section = readonly [y: number, rx: number, rz: number, x?: number, z?: number, pleat?: number];

function cast(
  k: Mason,
  f: Jig,
  id: string,
  role: Role,
  w: number,
  h: number,
  d: number,
  sections: readonly Section[],
  n: number,
) {
  const rings = sections.map(([y, rx, rz, x = 0, z = 0, pleat = 0]) =>
    Array.from({ length: n }, (_, j) => {
      const t = (tau * j) / n;
      const fold = 1 + pleat * Math.cos(5 * t - 2 * y);
      return f.p((x + rx * Math.cos(t) * fold) * w, y * h, (z + rz * Math.sin(t) * fold) * d);
    }),
  );
  const top = rings.length - 1;
  const p = (l: number, j: number) => rings[l]![(j + n) % n]!;
  // A station tangent and a meridian tangent intersect at each sample.
  // Smooth them in actual metres (not the unscaled authoring space).
  const normals = rings.map((r, l) =>
    r.map((_, j): Vec3 => {
      const a = p(Math.min(l + 1, top), j),
        b = p(Math.max(0, l - 1), j),
        u = p(l, j + 1),
        v = p(l, j - 1);
      const A = a[0] - b[0],
        B = a[1] - b[1],
        C = a[2] - b[2],
        D = u[0] - v[0],
        E = u[2] - v[2];
      const x = B * E,
        y = C * D - A * E,
        z = -B * D,
        L = Math.hypot(x, y, z);
      return [x / L, y / L, z / L];
    }),
  );
  const q = (l: number, j: number) => normals[l]![j % n]!;
  const center = (l: number) => {
    const [y, , , x = 0, z = 0] = sections[l]!;
    return f.p(x * w, y * h, z * d);
  };
  for (let j = 0; j < n; j++) {
    for (let l = 0; l < top; l++) {
      k.face(id, role, "bronze", p(l, j), p(l + 1, j), p(l + 1, j + 1), p(l, j + 1), false, [
        q(l, j),
        q(l + 1, j),
        q(l + 1, j + 1),
        q(l, j + 1),
      ]);
    }
    k.face(id, role, "bronze", center(0), p(0, j), p(0, j + 1));
    k.face(id, role, "bronze", center(top), p(top, j + 1), p(top, j));
  }
}

/** Each of the nine numbered plinths carries a little bronze guard, not
 * a lamp or a chess pawn. Deliberately abstract, one-piece court dress.
 * Pair the figures across the flight; no ornamental mesh is a blocker. */
export function sentinel(
  k: Mason,
  f: Jig,
  id: string,
  w: number,
  h: number,
  d: number,
  yaw: number,
) {
  const front = new Jig(f.at, f.yaw + yaw),
    ultra = k.detail > 1.6;
  const form = (label: string, rings: readonly Section[], count: number) =>
    cast(k, front, id + "." + label, "statuary", w, h, d, rings, count);
  form(
    "figure",
    [
      [0.24, 0.409, 0.32, 0, -0.015, 0.055],
      [0.29, 0.395, 0.31, 0, -0.014, 0.11],
      [0.51, 0.318, 0.225, 0, -0.024, 0.086],
      [0.61, 0.283, 0.195, 0, -0.02, 0.041],
      [0.69, 0.345, 0.195, 0, -0.026, 0.016],
      [0.785, 0.408, 0.182, 0, -0.052],
      [0.835, 0.28, 0.163, 0, -0.044],
      [0.851, 0.166, 0.108, 0, -0.012],
    ],
    ultra ? 16 : 12,
  );
  form(
    "hood",
    [
      [0.804, 0.222, 0.167, 0, -0.054],
      [0.867, 0.232, 0.199, 0, -0.018],
      [0.936, 0.205, 0.174, 0, 0.024],
      [0.982, 0.142, 0.131, 0, 0.023],
      [1, 0.065, 0.063, 0, 0.021],
    ],
    ultra ? 12 : 10,
  );
  for (const a of [-1, 1]) {
    form(
      "shoulder" + a,
      [
        [0.612, 0.089, 0.102, a * 0.306, 0.044],
        [0.665, 0.143, 0.136, a * 0.33, 0.018],
        [0.764, 0.104, 0.118, a * 0.363, -0.025],
        [0.8, 0.053, 0.076, a * 0.307, -0.037],
      ],
      ultra ? 8 : 6,
    );
    form(
      "sleeve" + a,
      [
        [0.595, 0.075, 0.095, a * 0.325, 0.051],
        [0.642, 0.126, 0.133, a * 0.334, 0.083],
        [0.689, 0.115, 0.118, a * 0.172, 0.159],
        [0.716, 0.094, 0.08, a * 0.075, 0.173],
      ],
      ultra ? 8 : 6,
    );
  }
}
