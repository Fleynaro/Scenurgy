import type { Industrial } from "./parameters";
export type { Bearing } from "../apartments/slab";

/** X,Z coordinates in the common site frame. +Z faces the loading yard. */
export type Point = readonly [number, number];
/** Single, convex buildable volume. Compose concave sites out of these volumes so
 * every roof, wall, slab, and route uses exactly the same supporting lines. */
export interface Hall {
  /** Stable left-to-right occurrence. */ readonly id: string;
  /** Clear-span centre. */ readonly x: number;
  /** Depth midpoint. */ readonly z: number;
  /** Fitted dimensions of this wing only. */ readonly p: Industrial;
  /** Clockwise inside corners, beginning with the front wall. */ readonly ring: readonly Point[];
  /** Largest centred rectangle of the original aspect ratio, metres. */ readonly coreWidth: number;
  /** Clear depth of that rectangle. */ readonly coreDepth: number;
  /** Reserve a west doorway. */ readonly left: boolean;
  /** Reserve an east doorway. */ readonly right: boolean;
  /** Zero-based floor shared by all connected doorways. */ readonly linkFloor: number;
}

/** @param p - Fitted hall including its plan family.
 * @returns A unit half-span contour with axis-centred loading and transfer facets.
 * One quadrant is sampled from the front heading right. Each subsequent
 * quadrant is the preceding one rotated clockwise, before anisotropic scaling.
 * Start at the *end* of the first edge then shift its other endpoint to index zero. */
function contour(p: Industrial): Point[] {
  if (p.profile === "rect")
    return [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ];
  const bevel = p.profile === "chamfer",
    soft = p.profile === "soft";
  // Trimming at most 62% of the half span leaves 69% clear even at the
  // diagonal of a chamfer. A soft corner substitutes a tangent quadrant.
  const r = 0.06 + 0.56 * p.corner;
  const quarter: Point[] = [];
  const n = bevel ? 1 : p.facets;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (soft || bevel) {
      quarter.push([
        1 - r + r * Math.sin((t * Math.PI) / 2),
        1 - r + r * Math.cos((t * Math.PI) / 2),
      ]);
    } else {
      // A regular octagon bounds the coarsest circular section. At finer
      // resolutions clamp the terminal slope so a 30% loading face survives.
      const angle = Math.max(Math.PI / (4 * (n + 1)), Math.atan(0.305));
      const a = angle + (Math.PI / 2 - 2 * angle) * t;
      quarter.push([Math.sin(a) / Math.cos(angle), Math.cos(a) / Math.cos(angle)]);
    }
  }
  const points: Point[] = [];
  for (let i = 0; i < 4; i++) {
    for (const [x, z] of quarter) points.push([x, z]);
    for (let j = 0; j < quarter.length; j++) {
      const [x, z] = quarter[j] as Point;
      quarter[j] = [z, -x];
    }
  }
  points.unshift(points.pop() as Point);
  return points;
}

/** @param p - Admitted controls.
 * @returns Placed halls with their real shared access level. No doorway
 * assumes a neighbouring floor exists. With rooms disabled a grade crossing
 * is the only connected crossing. A single-storey escape likewise lands at grade. */
export function halls(p: Industrial): Hall[] {
  const connected = p.bridges && p.bodies > 1;
  const specs = Array.from({ length: p.bodies }, (_, i) => {
    const end = i === p.bodies - 1;
    const arm =
      (p.layout === "ell" && end) ||
      (p.layout === "court" && (i === 0 || end)) ||
      (p.layout === "comb" && i % 2 === 1);
    const secondary = i !== 0;
    const w = secondary ? Math.max(16, p.width * p.wingWidth) : p.width;
    const depth = p.bodies > 1 && arm ? p.depth * p.wingLength : p.depth;
    const diameter = Math.max(w, depth);
    const ratio =
      p.layout === "cascade"
        ? 1 - ((1 - p.wingHeight) * i) / Math.max(1, p.bodies - 1)
        : secondary
          ? p.wingHeight
          : 1;
    return {
      ...p,
      width: p.profile === "round" ? diameter : w,
      depth: p.profile === "round" ? diameter : depth,
      floors: Math.max(1, Math.round(p.floors * ratio)),
    };
  });
  const linkFloor = p.interior ? Math.min(p.linkLevel, ...specs.map((s) => s.floors)) - 1 : 0;
  // Leave a straight rail segment on both sides of each elbow even at maximum
  // walkway width. At least two roof overhangs also fit in the clear yard.
  const pitch = Math.max(p.gap, connected ? p.linkWidth + 2 : 0) + 2 * p.wallThickness;
  const maxDepth = Math.max(...specs.map((s) => s.depth));
  let station = -(specs.reduce((a, s) => a + s.width, 0) + (specs.length - 1) * pitch) / 2;
  return specs.map((spec, i) => {
    const x = station + spec.width / 2;
    station += spec.width + pitch;
    // Align the front aprons for L and comb plans. Long court wings instead
    // reach towards the street. The connecting route follows the resulting jog.
    const z = ((p.layout === "court" ? -1 : 1) * (maxDepth - spec.depth)) / 2;
    const unit = contour(spec);
    let scale = 1;
    const ring = unit.map(([u, v], j): Point => {
      const [a, b] = unit[(j + 1) % unit.length] as Point;
      // Maximum of the edge normal over a square of radius k is its L1 norm
      // times k. Tighten k until the square lies inside every half-plane.
      const nx = v - b,
        nz = a - u;
      scale = Math.min(scale, (u * nx + v * nz) / (Math.abs(nx) + Math.abs(nz)));
      return [x + (u * spec.width) / 2, z + (v * spec.depth) / 2];
    });
    return {
      id: "h" + String(i),
      p: spec,
      x,
      z,
      ring,
      coreWidth: scale * spec.width,
      coreDepth: scale * spec.depth,
      left: i > 0 ? connected : p.escape,
      right: i + 1 < specs.length && connected,
      linkFloor,
    };
  });
}
