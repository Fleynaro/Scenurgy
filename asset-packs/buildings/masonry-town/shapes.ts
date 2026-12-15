import type { Draft, Finish, V } from "../houses/draft";
import type { MasonryBearing } from "./access";

/** @param d - Destination draft. @param id - Individual support.
 * @param b - Exact admitted volume. @param type - Construction meaning.
 * @param finish - Pigment/material slot. */
export function bearing(d: Draft, id: string, b: MasonryBearing, type: string, finish: Finish) {
  d.box(
    id,
    type,
    finish,
    [b.x, (b.bottom + b.top) / 2, b.z],
    [b.width, b.top - b.bottom, b.depth],
    { solid: true },
  );
}
type XY = readonly [number, number];

/** @param d - Receiver. @param id - Owner. @param plane - Convex CCW profile in XY.
 * @param z0 - Rear and @param z1 - front in local metres.
 * @param finish - Actual cross section stock. @param type - Semantic role.
 * Extrude convex wedges as specific surfaces, without any quad through an opening. */
export function extrude(
  d: Draft,
  id: string,
  plane: readonly XY[],
  z0: number,
  z1: number,
  finish: Finish,
  type: string,
) {
  const vertices = (z: number) => plane.map(([x, y]): V => [x, y, z]);
  d.face(id, type, finish, [0, 0, -1], vertices(z0));
  d.face(id, type, finish, [0, 0, 1], vertices(z1));
  for (let i = 0; i < plane.length; i++) {
    const p = plane[i],
      q = plane[(i + 1) % plane.length];
    if (!p || !q) throw Error("Invalid arc boundary");
    const [a, b] = p,
      [x, y] = q;
    const len = Math.hypot(x - a, y - b);
    if (len > 1e-7)
      d.face(
        id,
        type,
        finish,
        [(y - b) / len, (a - x) / len, 0],
        [
          [a, b, z0],
          [x, y, z0],
          [x, y, z1],
          [a, b, z1],
        ],
      );
  }
}

/** @param d - Detail. @param id - Opening owner. @param x - Centre.
 * @param spring - Flat jamb top. @param clear - Inner radius in X.
 * @param rise - Inner rise. @param gauge - Section thickness.
 * @param top - Flat spandrel cap. @param z0 - Rear. @param z1 - Front.
 * Cut a genuine clear arch by extruding only above the inner curve. A facing
 * laid across the mouth would break both street sight lines and support. */
export function arch(
  d: Draft,
  id: string,
  x: number,
  spring: number,
  clear: number,
  rise: number,
  gauge: number,
  top: number,
  z0: number,
  z1: number,
) {
  const n = d.level === 0 ? 13 : d.level === 1 ? 9 : 7;
  const at = (i: number, g: number): XY => [
    x + (clear + g) * Math.cos((i * Math.PI) / n),
    spring + (rise + g) * Math.sin((i * Math.PI) / n),
  ];
  for (let i = 0; i < n; i++) {
    const a = at(i, 0),
      b = at(i + 1, 0),
      p = at(i, gauge),
      q = at(i + 1, gauge);
    const key = id + "." + String(i);
    extrude(
      d,
      key,
      [a, p, q, b],
      z0 - 0.021,
      z1 + 0.024,
      i % 4 === 0 ? "mortar" : i % 4 === 1 ? "worn" : "stone",
      "Voussoir",
    );
    extrude(d, key + ".fill", [q, p, [p[0], top], [q[0], top]], z0, z1, "stone", "Spandrel");
  }
}
