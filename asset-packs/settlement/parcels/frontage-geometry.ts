import type {
  GridHeading,
  ProtectedRect,
  SurveyedStation,
} from "../infrastructure/ground-approach";

/** Local, level interface to be satisfied by a separate shell builder, in integer millimetres. */
export interface FrontageProfile {
  /** Inward distance from the threshold/wall plane to the rear bearing edge. */
  readonly depthMm: number;
  /** Lateral distance from the threshold centre to either side of the foundation. */
  readonly halfWidthMm: number;
  /** Horizontal extension past each bearing edge; no roof construction is implied. */
  readonly overhangMm: number;
  /** Half the flush ground connector width; must fit both supplied port and building. */
  readonly openingHalfWidthMm: number;
}

/** Two actual upward triangles spanning the complete at-grade frontage-to-threshold landing. */
export interface FrontageConnector {
  readonly footprint: ProtectedRect;
  readonly from: SurveyedStation;
  readonly to: SurveyedStation;
  readonly halfWidthMm: number;
  /** XYZ integer millimetres in the source frame; no renderer-owned vertices. */
  readonly positionsMm: readonly number[];
  readonly indices: readonly number[];
}

/** An assigned transform and its certified projections, not a shell or a traversability claim. */
export interface FrontageGeometry {
  /** Selected geometric variable in the finite submitted domain. */
  readonly insetMm: number;
  readonly outward: GridHeading;
  readonly threshold: SurveyedStation;
  readonly pad: ProtectedRect;
  readonly roofBounds: ProtectedRect;
  readonly connector: FrontageConnector;
}

interface Axes {
  readonly x: number;
  readonly z: number;
}

/** @param outward - Outward normal from the parcel. @returns Unit inward vector; local lateral
 * is (-z, x), keeping the same oriented basis (and upward triangle winding) in all four cases. */
export function inward(outward: GridHeading): Axes {
  switch (outward) {
    case "-x":
      return { x: 1, z: 0 };
    case "+x":
      return { x: -1, z: 0 };
    case "-z":
      return { x: 0, z: 1 };
    case "+z":
      return { x: 0, z: -1 };
  }
}

/** @param station - Fixed entry base. @param axis - Inward cardinal basis vector.
 * @param depth - Inward distance. @param side - Signed lateral displacement.
 * @returns A frame-local integer point at the unmodified, measured entry elevation. */
function point(station: SurveyedStation, axis: Axes, depth: number, side: number): SurveyedStation {
  return {
    xMm: station.xMm + axis.x * depth - axis.z * side,
    yMm: station.yMm,
    zMm: station.zMm + axis.z * depth + axis.x * side,
  };
}

/** @param station - Frame-local origin. @param axis - Inward basis.
 * @param a - Lower depth. @param b - Higher depth. @param width - Lateral half-width.
 * @returns Exact closed XZ footprint; cardinal orientation means opposite corners suffice. */
export function strip(
  station: SurveyedStation,
  axis: Axes,
  a: number,
  b: number,
  width: number,
): ProtectedRect {
  const lo = point(station, axis, a, -width),
    hi = point(station, axis, b, width);
  return {
    minXmm: Math.min(lo.xMm, hi.xMm),
    maxXmm: Math.max(lo.xMm, hi.xMm),
    minZmm: Math.min(lo.zMm, hi.zMm),
    maxZmm: Math.max(lo.zMm, hi.zMm),
  };
}

/** @param a - Observed closed bounds. @param b - Required bounds. @returns Exact inclusion. */
export const containsRect = (a: ProtectedRect, b: ProtectedRect): boolean =>
  a.minXmm <= b.minXmm && b.maxXmm <= a.maxXmm && a.minZmm <= b.minZmm && b.maxZmm <= a.maxZmm;

/** @param port - Confirmed boundary centre. @param outward - Framed outward normal.
 * @param p - Shell/entry design dimensions. @param inset - One allowed positive setback.
 * @returns Owned placement geometry; the caller still checks permission and level support. */
export function placeAt(
  port: SurveyedStation,
  outward: GridHeading,
  p: FrontageProfile,
  inset: number,
): FrontageGeometry {
  const axis = inward(outward);
  const threshold = point(port, axis, inset, 0);
  const w = p.openingHalfWidthMm,
    end = inset + p.depthMm,
    over = p.overhangMm;
  // Triangle orientation follows the inward/lateral basis. In particular, the west-facing
  // representation is byte-identical to the original finite witness, not a new tessellation.
  const corners = [
    point(port, axis, 0, -w),
    point(port, axis, 0, w),
    point(port, axis, inset, w),
    point(port, axis, inset, -w),
  ];
  return {
    insetMm: inset,
    outward,
    threshold,
    pad: strip(port, axis, inset, end, p.halfWidthMm),
    roofBounds: strip(port, axis, inset - over, end + over, p.halfWidthMm + over),
    connector: {
      footprint: strip(port, axis, 0, inset, w),
      from: point(port, axis, 0, 0),
      to: { ...threshold },
      halfWidthMm: w,
      positionsMm: corners.flatMap((c) => [c.xMm, c.yMm, c.zMm]),
      indices: [0, 1, 2, 0, 2, 3],
    },
  };
}
