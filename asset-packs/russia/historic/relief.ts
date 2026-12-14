import type { Draft, Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Historic } from "./parameters";
import { pilaster } from "../stalinka/relief";

/** Turn a measured meridian around local +Y. Every longitudinal joint is
 * shared exactly even at the reduced sampling. Radii stay positive and
 * the finite end caps are separate from a taper, so there are no zero-area
 * triangles on the centreline. */
export function turned(
  d: Draft,
  parent: string,
  id: string,
  type: string,
  role: Finish,
  c: V,
  profile: readonly (readonly [number, number])[],
  n: number,
) {
  const ring = (i: number, y: number, r: number): V => [
    c[0] + Math.cos((i * Math.PI * 2) / n) * r,
    c[1] + y,
    c[2] + Math.sin((i * Math.PI * 2) / n) * r,
  ];
  let prev: V[] = [];
  for (const [y, r] of profile) {
    const next = Array.from({ length: n }, (_, i) => ring(i, y, r));
    if (!prev.length) d.face(id, type, role, [0, -1, 0], next, { parent });
    else
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n,
          a = ((i + 0.5) * 2 * Math.PI) / n;
        const p = prev[i],
          q = prev[k],
          s = next[k],
          t = next[i];
        if (!p || !q || !s || !t) throw Error("Incomplete turned course");
        d.face(id, type, role, [Math.cos(a), 0, Math.sin(a)], [p, q, s, t], { parent });
      }
    prev = next;
  }
  d.face(id, type, role, [0, 1, 0], prev, { parent });
}

/** A cast medallion with fluted lobes on its shell, not painted shading. */
export function rosette(
  e: Elevation,
  parent: string,
  id: string,
  x: number,
  y: number,
  z: number,
  r: number,
  detail: number,
) {
  if (r < 0.015) return;
  const n = detail === 3 ? 20 : 12,
    point = (i: number, k: number, t: number) =>
      e.at(
        x + Math.cos((i * Math.PI * 2) / n) * r * k,
        y + Math.sin((i * Math.PI * 2) / n) * r * k,
        z + t * r,
      );
  const ring = Array.from({ length: n }, (_, i) => point(i, 0.66, 0.28));
  e.d.face(id, "Roundel", "light", [e.nx, 0, e.nz], ring, { parent });
  for (let i = 0; i < n; i++) {
    const a = ring[i],
      b = ring[(i + 1) % n];
    if (!a || !b) throw Error("Missing lobe");
    const c = point(i, i % 2 ? 1 : 1.25, 0),
      d = point(i + 1, i % 2 ? 1.25 : 1, 0);
    for (const points of [
      [a, c, d],
      [d, b, a],
    ])
      e.d.face(id, "Roundel", "stone", [e.nx, 0, e.nz], points, { parent });
  }
}

/** Shaft starts above the lower rustication. The ground support can be a
 * carved taper broadening at the shoulders under the inset capital, not
 * a separate decorative character asset. */
export function order(
  e: Elevation,
  p: Historic,
  parent: string,
  x: number,
  y: number,
  top: number,
  width: number,
  detail: number,
) {
  const foot = y + 0.04,
    pair = p.paired > 0.12 && width > 0.36;
  const count = pair ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const u = x + (pair ? (i - 0.5) * width * (0.46 + p.paired * 0.24) : 0),
      w = width * (pair ? 0.41 : 1),
      id = parent + ".pil" + String(i);
    pilaster(e, { ...p, flutes: detail ? p.flutes : 0 }, parent, id, u, foot, top - foot - 0.35, w);
    if (!e.d.level && detail >= 2) {
      rosette(
        e,
        id,
        id + ".scroll",
        u,
        top - 0.59,
        p.relief * 1.23,
        w * 0.36 * p.medallion,
        detail,
      );
      for (const s of [-1, 1])
        e.box(
          id,
          id + ".volute" + String(s),
          "Capital",
          "light",
          u + s * w * 0.44,
          top - 0.65,
          p.relief * 1.14,
          w * 0.28,
          0.16,
          p.relief * 0.43,
        );
    }
  }
  if (e.d.random(parent + ".herm") >= p.pierHerms) return;
  herm(e, p, parent, parent + ".herm", x, y, 0, width, detail);
}
/** The abacus touches the slab from below. Back brackets tie a projected
 * sculptural support to the entrance masonry on both sides. */
export function herm(
  e: Elevation,
  p: Historic,
  parent: string,
  id: string,
  x: number,
  y: number,
  z: number,
  width: number,
  detail: number,
) {
  if (y < p.plinth + 1 || e.d.level || !detail) return;
  const dy = (y - p.plinth) * 0.78,
    r = Math.min(width * 0.41, 0.23),
    c = e.at(x, y - dy, z + 0.12);
  turned(
    e.d,
    parent,
    id,
    "SculptedHerm",
    "light",
    c,
    [
      [0, r * 0.44],
      [dy * 0.09, r * 0.6],
      [dy * 0.48, r * 0.77],
      [dy * 0.55, r * 0.63],
      [dy * 0.7, r * 1.21],
      [dy * 0.73, r * 0.46],
      [dy * 0.79, r * 0.75],
      [dy * 0.86, r * 0.78],
      [dy * 0.88, r * 0.95],
      [dy * 0.914, r * 0.54],
      [dy * 0.926, r * 1.26],
      [dy, r * 1.35],
    ],
    detail === 3 ? 12 : 6,
  );
  if (detail >= 2) {
    for (const s of [-1, 1]) {
      e.d.beam(
        id,
        "SculptedHerm",
        "light",
        e.at(x + s * r, y - 0.31 * dy, z + 0.115),
        e.at(x + s * r * 1.22, y - 0.099 * dy, z + 0.21),
        r * 0.54,
        r * 0.56,
        { parent },
      );
      e.d.beam(
        id,
        "SculptedHerm",
        "light",
        e.at(x + s * r * 1.22, y - 0.099 * dy, z + 0.21),
        e.at(x + s * r * 0.72, y - 0.066 * dy, z + 0.25),
        r * 0.49,
        r * 0.48,
        { parent },
      );
    }
    if (detail === 3) {
      // Fluted taper below the console. Keep the shallow fan within the
      // same picked member as the shoulders, not a pile of separate rods.
      for (const t of [-0.65, -0.32, 0, 0.32, 0.65]) {
        e.d.beam(
          id,
          "SculptedHerm",
          "light",
          e.at(x + t * r * 0.47, y - dy * 0.95, z + 0.12 + r * 0.49),
          e.at(x + t * r, y - dy * 0.55, z + 0.12 + r * 0.69),
          0.028,
          0.034,
          { parent },
        );
      }
    }
    rosette(e, parent, id + ".brooch", x, y - 0.38 * dy, z + 0.12 + r, r * 0.42, detail);
  }
}

/** Column pairs flank the swing rather than obstructing its clear width.
 * An odd count adds one centre support at the side of the stair, never on
 * the entrance axis. */
export function portico(
  e: Elevation,
  p: Historic,
  parent: string,
  x: number,
  z: number,
  y: number,
  width: number,
  detail: number,
) {
  const n = p.portico;
  if (!n) return;
  const h = y - 0.212,
    r = Math.min(
      width * 0.073,
      p.columnRadius,
      (width - p.doorWidth - 0.09) / 5.25,
      p.cantilever * (n > 2 ? 0.16 : 0.31),
    );
  if (r < 0.056) return;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? -1 : 1,
      at = x + side * (width / 2 - 1.27 * r),
      depth = z + p.cantilever * (i < 2 ? 0.8 : 0.33),
      id = parent + ".col" + String(i);
    turned(
      e.d,
      parent,
      id,
      "Column",
      "stone",
      e.at(at, 0, depth),
      e.d.level || !detail
        ? [
            [0, r],
            [h, 0.87 * r],
          ]
        : [
            [0, 1.23 * r],
            [0.16, 1.23 * r],
            [0.23, 1.12 * r],
            [0.32, r],
            [h - 0.31, 0.83 * r],
            [h - 0.24, 1.03 * r],
            [h - 0.16, 1.04 * r],
            [h - 0.11, 1.32 * r],
            [h, 1.32 * r],
          ],
      e.d.level ? 6 : 6 + detail * 4,
    );
  }
}
