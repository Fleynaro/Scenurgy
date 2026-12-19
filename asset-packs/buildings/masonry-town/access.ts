import type { GalleryValues } from "@scenurgy/asset-sdk";
import type { HillProfile } from "./profile";

type XYZ = Readonly<{ x: number; y: number; z: number }>;
/** Centre in XZ and a vertical bearing interval in metres. Stair tops are
 * support surfaces; do not interpret the entire site as a vertical wall. */
export type MasonryBearing = Readonly<{
  x: number;
  z: number;
  width: number;
  depth: number;
  bottom: number;
  top: number;
}>;
export type HillAccess = Readonly<{
  blocks: readonly MasonryBearing[];
  treads?: readonly MasonryBearing[];
  deck?: MasonryBearing;
  grade?: XYZ;
  entrance?: XYZ;
  exit?: XYZ;
  low?: XYZ;
  high?: XYZ;
  routeWidth: number;
}>;
export const apron = 0.741,
  portal = 1.47,
  jamb = 0.49;

/** @param a - Low and high local Z endpoints (low is towards +Z).
 * @param rise - Exact top height. @param w - Net tread span.
 * @param x - Centre line. @param base - Lowest support underside.
 * @returns Adjacent course supports including both level landings.
 * Half the admissions use a flat court; that is one floor, not a 0/0 stair. */
export function flight(
  a: { low: number; high: number },
  rise: number,
  w: number,
  x: number,
  base: number,
) {
  const run = a.low - a.high,
    n = Math.ceil(rise / 0.164);
  const block = (front: number, back: number, top: number): MasonryBearing => ({
    x,
    z: (front + back) / 2,
    width: w,
    depth: front - back,
    bottom: base,
    top,
  });
  // Pavilion floors cap the soil by two centimetres. Keep the nominal
  // approach marker at local grade but never draw stone exactly in the
  // same plane as the terrain patch. An elevated landing still joins flush.
  const seam = 0.022;
  if (n === 0) return [block(a.low, a.high, seam)];
  const interval = (run - 2 * apron) / n;
  const treads = [block(a.low, a.low - apron, seam)];
  for (let i = 0; i < n; i++)
    treads.push(
      block(a.low - apron - i * interval, a.low - apron - (i + 1) * interval, (rise * (i + 1)) / n),
    );
  treads.push(block(a.high + apron, a.high, rise));
  return treads;
}

/** @param p - Admitted loggia. @returns Symmetric open arcade and mirrored stair.
 * Both fronts use the same arch rhythm, so a door-sized column cannot appear
 * at the back of a through opening. Walk over the first bay, not centre piers. */
export function galleryPlan(p: HillProfile) {
  const left = p.bodyX - p.bodyWidth / 2,
    right = p.bodyX + p.bodyWidth / 2;
  const spacing = (p.bodyWidth - jamb) / p.bays;
  const columns = Array.from({ length: p.bays + 1 }, (_, i) => left + jamb / 2 + i * spacing);
  const path = p.side > 0 ? right + p.stairWidth / 2 + 0.135 : left - p.stairWidth / 2 - 0.135;
  const treads = flight(
    { low: p.depth / 2, high: p.bodyBack },
    p.rise,
    p.stairWidth,
    path,
    -0.22 - p.foundationDrop,
  );
  const pass = left + (jamb + spacing) / 2;
  const deck = {
    x: p.bodyX,
    z: (p.bodyFront + p.bodyBack) / 2,
    width: p.bodyWidth,
    depth: p.bodyDepth,
    bottom: p.floor - 0.24,
    top: p.floor,
  };
  const bridge = {
    x: path - p.side * (0.135 / 2),
    z: p.bodyBack + apron / 2,
    width: p.stairWidth + 0.135,
    depth: apron,
    bottom: deck.bottom,
    top: deck.top,
  };
  return { columns, spacing, path, treads, pass, deck, bridge, left, right };
}

/** @param p - Court lease. @returns Terrace flights beside, not across, the shaded landings.
 * The side walls retain each half of the embankment. A taper is deliberately
 * not baked into the asset yaw so the caller can match real surveyed grade. */
export function courtPlan(p: HillProfile) {
  const treads = flight(
    { low: p.depth / 2, high: -p.depth / 2 },
    p.rise,
    p.routeWidth,
    0,
    -0.22 - p.foundationDrop,
  );
  const w = (p.width - p.routeWidth) / 2,
    x = (p.width + p.routeWidth) / 4;
  const side = (s: number, front: boolean): MasonryBearing => ({
    x: s * x,
    z: ((front ? 1 : -1) * p.depth) / 4,
    width: w,
    depth: p.depth / 2,
    bottom: -0.22 - p.foundationDrop,
    top: front ? 0.022 : Math.max(p.rise, 0.022),
  });
  const columns = [p.width / 2 - 0.43, p.routeWidth / 2 + 0.47].flatMap((x) =>
    [1, -1].map((s) => ({
      x,
      z: -p.depth / 4 + s * (p.depth / 4 - 0.64),
      width: 0.32,
      depth: 0.32,
      bottom: Math.max(p.rise, 0.022),
      top: Math.max(p.rise, 0.022) + 2.51,
    })),
  );
  return {
    treads,
    lowSides: [side(-1, true), side(1, true)],
    highSides: [side(-1, false), side(1, false)],
    columns,
  };
}

/** @param value - The decoded scalar profile (resolved, not raw override dials).
 * @returns Physical support rectangles, useful points and occupiable openings
 * in the offer's axes. Static only; not a declaration of live game physics. */
export function masonryAccess(value: GalleryValues): HillAccess | undefined {
  if (
    value.masonry !== true ||
    !["masonry-house", "masonry-loggia", "masonry-court"].includes(String(value.kind))
  )
    return;
  const p = value as HillProfile;
  if (p.kind === "masonry-court") {
    const { columns, treads, highSides, lowSides } = courtPlan(p);
    const barrier = (b: MasonryBearing, side: number): MasonryBearing => ({
      ...b,
      x: b.x + side * (b.width / 2 - 0.192),
      width: 0.384,
      bottom: b.top,
      top: b.top + 0.86,
    });
    return {
      low: { x: 0, y: 0, z: p.depth / 2 },
      high: { x: 0, y: p.rise, z: -p.depth / 2 },
      routeWidth: p.routeWidth,
      blocks: [
        ...highSides,
        ...lowSides,
        ...highSides.map((v, i) => barrier(v, i === 0 ? -1 : 1)),
        ...lowSides.map((v, i) => barrier(v, i === 0 ? -1 : 1)),
        ...(p.shade ? columns : []),
      ],
      treads,
    };
  }
  if (p.kind === "masonry-loggia") {
    const { columns, pass, spacing, treads, deck, bridge, path } = galleryPlan(p);
    const blocks = columns.flatMap((x) =>
      [p.bodyFront - 0.295, p.bodyBack + 0.295].map((z) => ({
        x,
        z,
        width: jamb,
        depth: 0.59,
        bottom: -0.22 - p.foundationDrop,
        top: p.floor - 0.24,
      })),
    );
    return {
      blocks,
      treads: [...treads, bridge],
      deck,
      routeWidth: spacing - jamb,
      entrance: { x: pass, y: 0, z: p.bodyFront },
      exit: { x: pass, y: 0, z: p.bodyBack },
      low: { x: path, y: 0, z: p.depth / 2 },
      high: { x: path, y: p.floor, z: p.bodyBack + apron / 2 },
    };
  }
  // An occupied lease receives exact member contacts from the drawn
  // survey. This cold approach must never install the old filled proxy.
  if (p.interior)
    return {
      grade: { x: p.entryX, y: 0, z: p.depth / 2 },
      entrance: { x: p.entryX, y: 0.08, z: p.bodyFront },
      routeWidth: portal,
      blocks: [],
    };
  const front = p.bodyFront,
    boundary = p.bodyX - p.bodyWidth / 2,
    right = boundary + p.bodyWidth;
  const depth = p.bodyDepth - 0.42;
  const block = (
    left: number,
    right: number,
    z: number,
    depth: number,
    top: number,
  ): MasonryBearing => ({
    x: (left + right) / 2,
    z,
    width: right - left,
    depth,
    bottom: -0.22 - p.foundationDrop,
    top,
  });
  return {
    grade: { x: p.entryX, y: 0, z: p.depth / 2 },
    entrance: { x: p.entryX, y: 0.08, z: front },
    routeWidth: portal,
    blocks: [
      block(boundary, right, (p.bodyBack + front - 0.42) / 2, depth, p.eaveHeight),
      block(boundary, p.entryX - portal / 2, front - 0.21, 0.42, p.eaveHeight),
      block(p.entryX + portal / 2, right, front - 0.21, 0.42, p.eaveHeight),
      block(p.entryX - portal / 2, p.entryX + portal / 2, front - 0.361, 0.118, 2.26),
    ],
  };
}
