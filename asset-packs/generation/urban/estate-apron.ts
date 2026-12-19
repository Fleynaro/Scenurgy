import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

/** An internal, owner-certified public-paving layout, not a new parcel. */
export const estateApronLayout = "estate-use-apron";
export type ApronUse = "play" | "bikes" | "rest";

/** A protected footprint in its original lot chart, metres. */
export type ApronBox = Readonly<{ x: number; z: number; width: number; depth: number }>;
/** Local SW, NW, NE, SE cuts, measured along both edges in metres. */
export type ApronCuts = readonly [number, number, number, number];
type Side = -1 | 1;
type Vertex = readonly [number, number];

/** Both planner and provider validate one inward integer-centimetre bound.
 * Multiplication alone can round a binary 1.35999… up to an unsafe 136 cm. */
function capFor(width: number, depth: number): number {
  const limit = Math.min(1.45, (Math.min(width, depth) - 0.08) / 2);
  const rounded = Math.round(limit * 100);
  return (rounded / 100 > limit ? rounded - 1 : rounded) / 100;
}
// A 45-degree cut needs sqrt(2) times the required perpendicular clearance.
const fitMargin = 0.16 * Math.SQRT2;
const minimumExposedShare = 0.025;
// The maximum effect is restrained; the real use/entry footprint determines
// each cut, not the city seed or a position in the fixture.
const emphasis = {
  play: [0.88, 1, 0.67, 0.94],
  bikes: [1, 0.62, 0.90, 0.59],
  rest: [1, 0.76, 1, 0.83],
} as const;

/** @param pad - Whole previously admitted rectangular reservation.
 * @param use - Play sweep, bike handling, or a sitting pocket.
 * @param hand - Local side of the receiving bay, so profiles mirror with their entrance.
 * @param keep - Actual equipment, furniture and connecting aisle boxes in the same chart.
 * @returns A real cut exposing existing soil, or undefined for unchanged rectangular paving.
 * The closest point of a box to a corner minimizes Manhattan distance, which
 * gives an exact conservative intersection test against an isosceles chamfer. */
export function estateApronCuts(pad: ApronBox, use: ApronUse, hand: Side, keep: readonly ApronBox[]): ApronCuts | undefined {
  const { width, depth } = pad;
  if (!(width >= 2 && depth >= 2 && Number.isFinite(width + depth + pad.x + pad.z)) ||
      !keep.length || keep.some(b => !(Number.isFinite(b.x + b.z + b.width + b.depth) &&
        b.width > 0 && b.depth > 0 &&
        Math.abs(b.x - pad.x) + b.width / 2 <= width / 2 + 1e-6 &&
        Math.abs(b.z - pad.z) + b.depth / 2 <= depth / 2 + 1e-6))) return;
  const cap = capFor(width, depth);
  function cut(sx: Side, sz: Side, preference: number) {
    let size = cap * preference;
    for (const b of keep) {
      const x = width / 2 - sx * (b.x - pad.x) - b.width / 2;
      const z = depth / 2 - sz * (b.z - pad.z) - b.depth / 2;
      size = Math.min(size, Math.max(0, x + z - fitMargin));
    }
    // Round down: a wire encoding or different page order cannot spend the guard.
    return size < 0.25 ? 0 : Math.floor(size * 100) / 100;
  }
  const [a, b, c, d] = emphasis[use];
  const local = [cut(-1, -1, hand === 1 ? a : d), cut(-1, 1, hand === 1 ? b : c),
    cut(1, 1, hand === 1 ? c : b), cut(1, -1, hand === 1 ? d : a)] as const;
  if (local.reduce((sum, i) => sum + i * i / 2, 0) >= width * depth * minimumExposedShare) return local;
  return undefined;
}

/** @param width - Rectangular reservation span on local X, metres.
 * @param depth - Rectangular reservation span on local Z, metres.
 * @param cuts - Already validated local corner cuts.
 * @returns A clockwise XZ ring with four full-span retained edge portions.
 * Two retained mid-edge portions keep the same certified AABB, but the
 * real ground is left visible in the clipped corners. No green decal. */
export function estateApronRing(width: number, depth: number, cuts: ApronCuts) {
  const w = width / 2, d = depth / 2, [sw, nw, ne, se] = cuts;
  const all: readonly Vertex[] = [[-w, -d + sw], [-w, d - nw], [-w + nw, d], [w - ne, d],
    [w, d - ne], [w, -d + se], [w - se, -d], [-w + sw, -d]];
  return all.filter(([x, z], i) => {
    const prev = all[(i + all.length - 1) % all.length];
    return !prev || x !== prev[0] || z !== prev[1];
  });
}

const names = ["layout", "width", "depth", "rise", "use", "sw", "nw", "ne", "se"];
const finishes = {
  play: { material: "estate-play-aggregate", stock: "asphalt", rgb: [0.43, 0.365, 0.306], roughness: 0.92 },
  bikes: { material: "estate-cycle-aggregate", stock: "asphalt", rgb: [0.34, 0.369, 0.377], roughness: 0.93 },
  rest: { material: "estate-rest-pavers", stock: "paving", rgb: [0.56, 0.515, 0.45], roughness: 0.88 },
} as const;

/** @param r - A pinned child of the admitted residential court.
 * @returns One native support deck with physically missing corners and
 * role-appropriate stock surfaces; invalid/nonmodern recipes fail closed.
 * No route class or drive-only material is emitted. All LODs keep the same
 * contact silhouette and grade, with one material batch and bounded faces. */
export function estateApron(r: ResolveRequest) {
  const { width, depth, rise, use, sw, nw, ne, se } = r.params ?? {};
  if (r.strictEra === "medieval" || r.context?.region !== "russia" ||
      (r.context.era !== undefined && r.context.era !== "modern") ||
      (r.context.landUse !== undefined && r.context.landUse !== "residential" && r.context.landUse !== "mixed") ||
      (use !== "play" && use !== "bikes" && use !== "rest") ||
      typeof width !== "number" || typeof depth !== "number" ||
      !Number.isFinite(width + depth) || width < 2 || width > 12 || depth < 2 || depth > 12 || rise !== 0.23 ||
      typeof sw !== "number" || typeof nw !== "number" || typeof ne !== "number" || typeof se !== "number" ||
      Object.keys(r.params ?? {}).some(key => !names.includes(key))) {
    return rejection(r, "conflict", "Invalid signed estate apron");
  }
  const cuts = [sw, nw, ne, se] as const;
  const clippedArea = cuts.reduce((sum, i) => sum + i * i / 2, 0);
  if (cuts.some(v => !Number.isFinite(v) || v < 0 || (v > 0 && v < 0.25) || v > capFor(width, depth)) ||
      (clippedArea > 0 && clippedArea < width * depth * minimumExposedShare)) {
    return rejection(r, "conflict", "Unproven estate apron silhouette");
  }
  const ring = estateApronRing(width, depth, cuts);
  const pos = [0, rise, 0], normal = [0, 1, 0], triangles: number[] = [];
  for (const [x, z] of ring) {
    pos.push(x, rise, z); normal.push(0, 1, 0);
  }
  // Clockwise in XZ gives the +Y native surface winding. The lower edge
  // faces real existing soil; it does not extend the paved footprint.
  for (let i = 0; i < ring.length; i++) {
    const n = (i + 1) % ring.length, a = ring[i], b = ring[n];
    if (!a || !b) continue;
    triangles.push(0, i + 1, n + 1);
    const e = pos.length / 3, dx = b[0] - a[0], dz = b[1] - a[1], span = Math.hypot(dx, dz);
    pos.push(a[0], rise, a[1], b[0], rise, b[1], a[0], -0.04, a[1], b[0], -0.04, b[1]);
    for (let v = 0; v < 4; v++) normal.push(-dz / span, 0, dx / span);
    triangles.push(e, e + 2, e + 1, e + 1, e + 2, e + 3);
  }
  const part = parseLocalId("signed-estate-apron", "/paving"), f = finishes[use];
  const wet = Math.min(1, Math.max(0, r.context.wetness ?? 0));
  const damp = 1 - 0.14 * wet;
  const mesh: GalleryMesh = {
    part, material: f.material, stock: f.stock,
    color: [f.rgb[0] * damp, f.rgb[1] * damp, f.rgb[2] * damp],
    roughness: f.roughness - 0.13 * wet, metallic: 0,
    positions: new Float32Array(pos), normals: new Float32Array(normal), indices: new Uint16Array(triangles),
    surfaces: [{ part, slot: part, firstIndex: 0, indexCount: triangles.length }],
  };
  return assetResult(r, "base.public-paving",
    { layout: estateApronLayout, width, depth, rise, use, sw, nw, ne, se }, [mesh], 0, { x: 0, y: 0, z: 0 });
}
