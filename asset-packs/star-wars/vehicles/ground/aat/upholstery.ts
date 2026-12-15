import type { Vec3 } from "@scenurgy/contracts";
import type { Kit } from "./shell";

/**
 * @param m - Vehicle facet writer with the upholstery part already selected.
 * @param at - Seat-local centre, metres in the final stock frame.
 * @param size - Full XYZ envelope. No corner exceeds the old fixture envelope.
 * @param bevel - Roll radius in metres, clamped by the thinnest cushion axis.
 * @param steps - Samples across one rolled edge; zero is the remote box.
 *
 * Round the face grid of a box against its inset core, not against the
 * seat's centre. For every sample q, nearest point c on the core and
 * surface normal (q − c)/|q − c| define the rolled point c + r*n.
 * Adjacent face grids share the boundary curve and its true normal.
 * The flat middle remains broad enough for a cushion without swelling
 * past the adjoining hatchway. No pose or contact geometry is changed.
 */
export function cushion(m: Kit, at: Vec3, size: Vec3, bevel: number, steps: number) {
  if (steps === 0) {
    m.box(at, size, "dark");
    return;
  }
  type Axis = 0 | 1 | 2;
  const r = Math.min(bevel, Math.min(...size) * 0.42);
  const half = (i: Axis) => size[i] / 2;
  const inner = (i: Axis) => half(i) - r;
  const span = (i: Axis) => [
    ...Array.from({ length: steps + 1 }, (_, j) => -half(i) + (j * r) / steps),
    ...Array.from({ length: steps + 1 }, (_, j) => inner(i) + (j * r) / steps),
  ];
  for (const [axis, u, v] of [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ] as const) {
    const us = span(u),
      vs = span(v);
    for (const sign of [-1, 1]) {
      const normals = new Map<Vec3, Vec3>();
      const data = us.map((a) =>
        vs.map((b): Vec3 => {
          const q: [number, number, number] = [0, 0, 0];
          q[axis] = sign * half(axis);
          q[u] = a;
          q[v] = b;
          const x = Math.max(-inner(0), Math.min(inner(0), q[0]));
          const y = Math.max(-inner(1), Math.min(inner(1), q[1]));
          const z = Math.max(-inner(2), Math.min(inner(2), q[2]));
          const dx = q[0] - x,
            dy = q[1] - y,
            dz = q[2] - z;
          const length = Math.hypot(dx, dy, dz);
          const normal: Vec3 = [dx / length, dy / length, dz / length];
          const pt: Vec3 = [
            at[0] + x + r * normal[0],
            at[1] + y + r * normal[1],
            at[2] + z + r * normal[2],
          ];
          normals.set(pt, normal);
          return pt;
        }),
      );
      const exterior: [number, number, number] = [0, 0, 0];
      exterior[axis] = sign;
      const normalAt = (point: Vec3) => normals.get(point) ?? exterior;
      for (let a = 1; a < us.length; a++) {
        for (let b = 1; b < vs.length; b++) {
          const p = data[a - 1]?.[b - 1],
            q = data[a]?.[b - 1],
            r = data[a]?.[b],
            s = data[a - 1]?.[b];
          if (p && q && r && s) m.face("dark", exterior, p, q, r, s, normalAt);
        }
      }
    }
  }
}
