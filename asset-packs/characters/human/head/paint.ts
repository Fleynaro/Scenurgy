import type { Draft, Mesh, V } from "../mesh";
import type { Human } from "../parameters";
import { expressions } from "./expression";
import type { Face, Level } from "./frame";
import { heights, widths } from "./shell";

/** Frontal coordinates on the same nominal 230 mm head chart as the skin. */
type UV = readonly [u: number, y: number];
/** A different topology may register its own triangles in the same
 * brush chart. The ordinary Human and Species keep the analytical grid. */
export interface BrushCorner {
  readonly uv: UV;
  readonly at: V;
  readonly motion: Readonly<Record<string, V>>;
}
export interface BrushSurface {
  /** @param lod - Actual drawn level. @returns Its skin, not a proxy. */
  triangles(lod: Level): readonly (readonly [BrushCorner, BrushCorner, BrushCorner])[];
  /** @param chart - Stroke centre. @returns Anatomical attachment in metres. */
  centre(chart: UV): V;
}

/** A clipped vertex carries its barycentric coordinates on the original
 * skin triangle. Interpolating positions alone would lose the smile. */
type Sample = readonly [u: number, y: number, weights: V];
/** Each convex brush mark has an individual semantic identity, even when
 * the two dyes happen to match. Vertices are counterclockwise in UV. */
interface Stroke {
  /** Stable component suffix. */ readonly id: string;
  /** Alternate stock colour. */ readonly accent: boolean;
  /** Optional move from cheek to forehead. */ readonly brow?: boolean;
  /** Design offsets from a local origin. */ readonly path: readonly UV[];
}

/** @param id - Local ID. @param x - Centre offset from the nose axis.
 * @param y - Offset above the cheek guide. @param r - Painted spot radius.
 * @param accent - Use the second pigment. @returns A small decagonal dab.
 * At this physical size more sides are subpixel in the reference portraits. */
function dab(id: string, x: number, y: number, r: number, accent: boolean): Stroke {
  return {
    id,
    accent,
    path: Array.from({ length: 10 }, (_, i): UV => {
      const a = (Math.PI * i) / 5;
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    }),
  };
}

/** @param style - Previously admitted pattern. @returns One half of the
 * stencil. Coordinates in mm stay within ±19 by ±11 on a cheek, ±15 by
 * ±11 on the forehead. Split concave designs into convex strokes so that
 * clipping against a single triangle cannot produce disconnected pieces. */
function stencil(style: Human["facePaint"]): readonly Stroke[] {
  switch (style) {
    case "none":
      return [];
    case "stripes":
      return [
        {
          id: "sweep",
          accent: false,
          path: [
            [-18, 1],
            [17, 3],
            [18, 10],
            [-17, 7],
          ],
        },
        {
          id: "underline",
          accent: true,
          path: [
            [-14, -6],
            [15, -3],
            [16, 0],
            [-15, -3],
          ],
        },
      ];
    case "chevrons":
      return [-1, 1].flatMap((k) => {
        const y = 4 * k,
          accent = k < 0;
        return [
          {
            id: accent ? "lowerInner" : "upperInner",
            accent,
            path: [
              [-16, y + 5],
              [0, y - 5],
              [0, y],
              [-15, y + 7],
            ],
          },
          {
            id: accent ? "lowerOuter" : "upperOuter",
            accent,
            path: [
              [0, y - 5],
              [16, y + 5],
              [15, y + 7],
              [0, y],
            ],
          },
        ] satisfies Stroke[];
      });
    case "stars":
      return [
        dab("east", 14, 7, 2.55, false),
        dab("south", 2, -6, 1.8, true),
        dab("west", -15, 3, 2, false),
        dab("satellite", 10, -4, 1.35, false),
        {
          id: "flare",
          accent: true,
          path: [
            [-7, 2],
            [-3, -2],
            [1, 2],
            [-3, 10],
          ],
        },
      ];
    case "festival":
      return [
        {
          id: "ray",
          accent: false,
          path: [
            [-14, 6],
            [-3, -11],
            [-6, 9],
          ],
        },
        {
          id: "middle",
          accent: true,
          path: [
            [-2, 9],
            [5, -7],
            [5, 10],
          ],
        },
        {
          id: "outer",
          accent: false,
          path: [
            [9, 10],
            [14, -1],
            [17, 10],
          ],
        },
        {
          id: "crown",
          brow: true,
          accent: true,
          path: [
            [-11, -6],
            [12, 4],
            [15, 10],
            [-8, 1],
          ],
        },
      ];
    case "lightning":
      return [
        // Horizontal cut lines give the bolt two sharp steps without
        // doubling its coating at the inside corners of the zigzag.
        {
          id: "spark",
          accent: true,
          path: [
            [-10, 2],
            [-1, 2],
            [9, 11],
            [-2, 11],
          ],
        },
        {
          id: "bridge",
          accent: false,
          path: [
            [-10, -2],
            [10, -2],
            [10, 2],
            [-10, 2],
          ],
        },
        {
          id: "arc",
          accent: false,
          path: [
            [-9, -11],
            [10, -2],
            [-1, -2],
          ],
        },
      ];
    case "diamonds":
      return [
        {
          id: "centre",
          accent: false,
          path: [
            [-7, 0],
            [0, -11],
            [7, 0],
            [0, 11],
          ],
        },
        {
          id: "outer",
          accent: true,
          path: [
            [9, 0],
            [13, -7],
            [17, 0],
            [13, 7],
          ],
        },
        {
          id: "inner",
          accent: true,
          path: [
            [-17, 0],
            [-13, -7],
            [-9, 0],
            [-13, 7],
          ],
        },
      ];
  }
}

/** @param polygon - Triangle or its surviving fragment.
 * @param a - Start of an oriented stencil edge. @param b - Its endpoint.
 * @returns The left half-plane of that edge, retaining interpolation weights.
 * Signed cross products are twice oriented area. Opposite signs guarantee
 * a nonzero denominator at the intersection, even for nearly parallel edges. */
function clip(polygon: Sample[], a: UV, b: UV): Sample[] {
  const result: Sample[] = [];
  const distance = ([u, y]: Sample) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (u - a[0]);
  let prev = polygon.at(-1);
  if (!prev) return result;
  for (const next of polygon) {
    const p = distance(prev),
      q = distance(next);
    if (p < 0 !== q < 0) {
      const t = p / (p - q),
        s = 1 - t;
      const l = prev[2],
        r = next[2];
      result.push([
        s * prev[0] + t * next[0],
        s * prev[1] + t * next[1],
        [s * l[0] + t * r[0], s * l[1] + t * r[1], s * l[2] + t * r[2]],
      ]);
    }
    if (q >= 0) result.push(next);
    prev = next;
  }
  return result;
}

/** @param m - Pigment batch. @param f - Shared neutral frame.
 * @param lod - Actual skin level. @param path - Counterclockwise contour.
 * @param depth - Forward separation in metres. Bare faces use 0.12 mm.
 * @param registered - Optional correspondence to another skin topology.
 * Reproduce just the overlapping cells from front(), including the same
 * low-left to high-right diagonal. No hidden full-resolution shell is built.
 * Clipping in chart space also works for a very oblique cheek in profile. */
export function project(
  m: Mesh,
  f: Face,
  lod: Level,
  path: readonly UV[],
  depth = 0.00012,
  registered?: BrushSurface,
): void {
  const half = widths(lod),
    xs = [
      ...half
        .slice(1)
        .reverse()
        .map((u) => -u),
      ...half,
    ],
    ys = heights(lod);
  const us = path.map(([u]) => u),
    vs = path.map(([, y]) => y);
  const lo = Math.min(...us),
    hi = Math.max(...us),
    bottom = Math.min(...vs),
    top = Math.max(...vs);
  /** @param a - First skin corner. @param b - Second. @param c - Third.
   * @param actual - Three corresponding skin vertices, if registered.
   * Emit only the convex portion under the brush. Sparse deltas are linear,
   * so their barycentric combination remains attached at every jaw angle. */
  function triangle(a: UV, b: UV, c: UV, actual?: readonly BrushCorner[]) {
    let poly: Sample[] = [
      [...a, [1, 0, 0]],
      [...b, [0, 1, 0]],
      [...c, [0, 0, 1]],
    ];
    let prev = path.at(-1);
    if (!prev) return;
    for (const next of path) {
      poly = clip(poly, prev, next);
      if (poly.length < 3) return;
      prev = next;
    }
    const corners =
      actual ??
      [a, b, c].map(([u, y]) => {
        const at = f.skin(u, y);
        return { at: f.pos(at), motion: expressions(f, at, u) };
      });
    const indices = poly.map(([, , weights]) => {
      const pos: [number, number, number] = [0, 0, depth];
      // A small +Z offset separates coplanar raster depths. Every point
      // belongs to the frontal half-shell and shares its head joint.
      const motion: Record<string, [number, number, number]> = {};
      for (const [i, weight] of weights.entries()) {
        const corner = corners[i];
        if (!corner || !weight) continue;
        for (const axis of [0, 1, 2] as const) pos[axis] += corner.at[axis] * weight;
        for (const [name, v] of Object.entries(corner.motion)) {
          const delta = (motion[name] ??= [0, 0, 0]);
          for (const axis of [0, 1, 2] as const) delta[axis] += v[axis] * weight;
        }
      }
      return m.weld(pos, "head", motion);
    });
    const start = indices[0];
    if (start === undefined) return;
    for (let k = 2; k < poly.length; k++) {
      const v = indices[k - 1],
        w = indices[k];
      if (v !== undefined && w !== undefined) m.tri(start, v, w);
    }
  }
  if (registered) {
    for (const row of registered.triangles(lod)) {
      const [a, b, c] = row;
      if (
        Math.max(a.uv[0], b.uv[0], c.uv[0]) <= lo ||
        Math.min(a.uv[0], b.uv[0], c.uv[0]) >= hi ||
        Math.max(a.uv[1], b.uv[1], c.uv[1]) <= bottom ||
        Math.min(a.uv[1], b.uv[1], c.uv[1]) >= top
      )
        continue;
      triangle(a.uv, b.uv, c.uv, row);
    }
    return;
  }
  for (const [i, u] of xs.entries()) {
    const right = xs[i + 1];
    if (right === undefined || right <= lo || u >= hi) continue;
    for (const [j, y] of ys.entries()) {
      const up = ys[j + 1];
      if (up === undefined || up <= bottom || y >= top) continue;
      triangle([u, y], [right, y], [right, up]);
      triangle([u, y], [right, up], [u, up]);
    }
  }
}

/** @param d - Inventory after the head shell. @param f - Character frame.
 * @param registered - Optional source chart for a different skin topology.
 * A maximum half-height of 11 mm plus 3 mm of placement travel fits the
 * uninterrupted 60–90 mm cheek band at every LOD. The brow guide is 151
 * mm above the chin so that its marks never cross mobile eyelid patches. */
export function facePaint(d: Draft, f: Face, registered?: BrushSurface): void {
  const p = f.p,
    strokes = stencil(p.facePaint);
  if (!strokes.length) return;
  const size = 0.49 + 0.51 * p.paintScale,
    lift = 6 * (p.paintHeight - 0.5);
  for (const side of [-1, 1] as const) {
    const name = side === 1 ? "left" : "right";
    if (p.paintSide !== "both" && p.paintSide !== name) continue;
    const parent = "paint." + name;
    d.group(
      parent,
      "facePaint",
      "head",
      registered?.centre([side * 42, 75 + lift]) ?? f.pos(f.skin(side * 42, 75 + lift)),
    );
    for (const stroke of strokes) {
      const x = stroke.brow ? 23 : 42,
        y = (stroke.brow ? 151 : 75) + lift;
      const path = stroke.path.map(([u, h]): UV => [side * (x + u * size), y + size * h]);
      // Reflection reverses winding and the inside half-plane together.
      if (side < 0) path.reverse();
      const centre = path.reduce<UV>(
        ([a, b], [u, h]) => [a + u / path.length, b + h / path.length],
        [0, 0],
      );
      d.part(
        parent + "." + stroke.id,
        "paintStroke",
        parent,
        registered?.centre(centre) ?? f.pos(f.skin(...centre)),
        stroke.accent ? "accent" : "pigment",
        2,
        (m, lod) => {
          // Paint sits above natural pigments. Clear the deepest flecks
          // by another 0.28 mm without moving paint on unmarked faces.
          const t = f.traits;
          const raised = t && Math.max(t.stripes, t.spots, t.feline) >= 0.005;
          project(m, f, lod, path, registered ? 0.00028 : raised ? 0.0009 : undefined, registered);
        },
      );
    }
  }
}
