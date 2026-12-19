import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { finishes as invisibleHandFinishes } from "../../../spacecraft/ships/invisible-hand/materials";
import { metricChart } from "../../shared/metric-uv";
import { grievousAftPortal } from "./reference-frame";
import { grievousSurface } from "./structure-surfaces";

/** One fitted cladding envelope in the surveyed Levels frame; +Z is the bow. */
type Lod = 0 | 1 | 2;
type Side = -1 | 1;
/** Cross-section point, measured from the surveyed centre line and passage floor, in metres. */
type Cross = readonly [halfWidth: number, height: number];
/** A station and its ordered crown-to-keel half profile. */
type Station = readonly [z: number, points: readonly Cross[]];
/** Four connected patch corners: across the strip U, and along its length V. */
type Quad = readonly [Vec3, Vec3, Vec3, Vec3];
/** Local backing coordinates and relief above that backing, in metres. */
type LiftedUV = readonly [u: number, v: number, lift: number];
type Finish = "alloy" | "bulkhead" | "frame" | "graphite" | "panels" | "service" | "amber";
type Batch = {
  positions: number[];
  normals: number[];
  indices: number[];
  surfaces: NonNullable<GalleryMesh["surfaces"]>[number][];
};
type Envelope = Map<Finish, Batch>;

/**
 * Leading edge of the aft return is exactly the trailing edge of the surveyed
 * visor. The first three cross-section points also anchor the crown. The middle
 * ridge covers the end faces of the aft service wings; the lower ridge tucks
 * inward to a narrow shoulder instead of surrounding the bridge with a box.
 * No part of this return is ahead of the aft glazing edge.
 */
const returns: readonly Station[] = [
  [-6.1875, [[0, 4.12], [5.24, 4.08], [6.00, 4.02], [9.07, 3.14], [12.87, 2.10], [11.77, -0.15], [9.10, -1.30], [8.14, -1.91], [0, -2.04]]],
  [-7.1875, [[0, 4.11], [4.90, 4.075], [5.83, 3.99], [9.25, 3.10], [12.89, 2.11], [11.67, -0.18], [9.17, -1.40], [8.02, -1.97], [0, -2.05]]],
  [-8.4375, [[0, 3.83], [4.00, 3.815], [4.98, 3.72], [7.28, 2.95], [9.70, 1.77], [8.83, 0.07], [7.35, -0.92], [6.61, -1.63], [0, -1.70]]],
  [-9.625, [[0, 3.24], [3.10, 3.23], [3.65, 3.18], [4.80, 2.67], [6.00, 1.52], [5.25, 0.04], [4.51, -0.47], [4.10, -1.03], [0, -1.08]]],
  [-10.53125, [[0, 3.04], [2.67, 3.03], [3.17, 2.98], [3.64, 2.52], [4.10, 1.47], [3.75, 0.06], [3.42, -0.22], [3.16, -0.51], [0, -0.52]]],
];

/**
 * The roof only occupies the opaque roof-crown outline; the slanted side and
 * forward glazing sit outside this plan. Keep the 6-to-2 metre angled edge,
 * including its corner at z=-0.5625, rather than extruding a rectangle.
 */
const crown: readonly Station[] = [
  [-6.1875, [[0, 4.12], [5.24, 4.08], [6.00, 4.02]]],
  [-3.375, [[0, 4.12], [5.24, 4.08], [6.00, 4.02]]],
  [-0.5625, [[0, 4.12], [5.24, 4.08], [6.00, 4.02]]],
  [1.4375, [[0, 4.105], [3.49, 4.075], [4.00, 4.015]]],
  [3.4375, [[0, 4.09], [1.73, 4.065], [2.00, 4.005]]],
];

/**
 * Shoulder breaks follow the actual lower glazing sill, whose straight aft
 * run turns forward at z≈0.4375. The top strip lies outside the footwell and
 * just under y=-1.25. At the pointed fore ends it drops below the little
 * central vertical panes (y=-1.50); the underside is never a second deck.
 */
const lower: readonly Station[] = [
  [-6.1875, [[9.10, -1.30], [8.14, -1.91], [0, -2.04]]],
  [-2.4375, [[9.10, -1.30], [8.14, -1.91], [0, -2.04]]],
  [0.4375, [[9.10, -1.30], [8.14, -1.91], [0, -2.04]]],
  [0.8125, [[8.74, -1.30], [7.80, -1.90], [0, -2.03]]],
  [3.4375, [[6.10, -1.30], [5.26, -1.84], [0, -1.99]]],
  [6.0625, [[3.48, -1.33], [2.79, -1.78], [0, -1.95]]],
  [6.4375, [[3.09, -1.52], [2.55, -1.79], [0, -1.91]]],
];

/**
 * Clear aperture through the rear collar, profile from the header centre to
 * the threshold centre. It accommodates the surveyed leaves at ±2.3125 m
 * and 2.375 m high, and the mating floor stays at y=0. Slightly widening the
 * jamb above the floor keeps the faceted bevel out of the walkable prism.
 */
const mouth: readonly Cross[] = grievousAftPortal.half;

/**
 * Select the single surveyed window envelope for an outside-only build.
 * @param owner - Source shell owner, before the "grievous.structure." prefix.
 * @returns True for panes, aperture stock and mullions shared with the detailed
 * room. The cladding builder never creates a second pane or a solid window cap.
 */
export function isGrievousBridgeExteriorSurveyOwner(owner: string): boolean {
  return (
    owner.startsWith("glass.") ||
    owner.startsWith("visor.frame.") ||
    owner.startsWith("visor.mullion.")
  );
}

/** Subtract two room vectors. @param a - End. @param b - Start. @returns a-b. */
function minus(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
/** @param a - First tangent. @param b - Second tangent. @returns Oriented cross product. */
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
/** @param a - First vector. @param b - Second vector. @returns Dot product. */
function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
/** @param p - Surface point. @param d - Direction. @param metres - Signed offset. */
function offset(p: Vec3, d: Vec3, metres: number): Vec3 {
  return [p[0] + d[0] * metres, p[1] + d[1] * metres, p[2] + d[2] * metres];
}
/** @param a - Beginning. @param b - End. @param t - Fraction. @returns Point on the edge. */
function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
/**
 * Choose the outward orientation even when mirroring the half-profile.
 * @param a - First corner. @param b - Second corner. @param c - Third corner.
 * @param hint - An approximate outward direction for this anatomical face.
 * @returns Unit normal, or undefined for a collapsed polygon corner.
 */
function normal(a: Vec3, b: Vec3, c: Vec3, hint: Vec3): Vec3 | undefined {
  const d = cross(minus(b, a), minus(c, a));
  const l = Math.hypot(...d);
  if (l < 1e-8) return undefined;
  const s = dot(d, hint) >= 0 ? 1 / l : -1 / l;
  return [d[0] * s, d[1] * s, d[2] * s];
}
/**
 * Store one construction patch with a stable owner through its material batch.
 * Roof seams can share a material without turning into separately drawn objects.
 * @param out - Owned index and vertex arrays for the finish.
 * @param owner - Physical stock identity, stable between detail tiers.
 * @param finish - Material family, used for the owner's surface slot.
 * @param q - Face boundary; convex patches use two non-overlapping triangles.
 * @param hint - Approximate exterior normal for the mirrored patch.
 */
function append(out: Batch, owner: string, finish: Finish, q: Quad, hint: Vec3): void {
  const firstIndex = out.indices.length;
  for (const [a, b, c] of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] as const) {
    const n = normal(a, b, c, hint);
    if (!n) continue;
    const p0 = out.positions.length / 3;
    out.positions.push(...a, ...b, ...c);
    out.normals.push(...n, ...n, ...n);
    if (dot(cross(minus(b, a), minus(c, a)), n) > 0) out.indices.push(p0, p0 + 1, p0 + 2);
    else out.indices.push(p0, p0 + 2, p0 + 1);
  }
  const indexCount = out.indices.length - firstIndex;
  if (!indexCount) return;
  const part = "grievous.exterior." + owner;
  // Same-slot triangles for adjacent strips remain contiguous where possible.
  const prev = out.surfaces.at(-1);
  if (prev?.part === part && prev.firstIndex + prev.indexCount === firstIndex) {
    out.surfaces[out.surfaces.length - 1] = { ...prev, indexCount: prev.indexCount + indexCount };
  } else {
    out.surfaces.push({ part, slot: parseLocalId(part + "." + finish, ""), firstIndex, indexCount });
  }
}

/**
 * Create a material batch on demand and append an oriented face.
 * @param out - This build's batches. @param owner - Physical region identity.
 * @param finish - One reused live-lit PBR swatch. @param q - Face boundary.
 * @param hint - Approximate exterior normal.
 */
function face(out: Envelope, owner: string, finish: Finish, q: Quad, hint: Vec3): void {
  let batch = out.get(finish);
  if (!batch) {
    batch = { positions: [], normals: [], indices: [], surfaces: [] };
    out.set(finish, batch);
  }
  append(batch, owner, finish, q, hint);
}
/** @param row - Profile and axial station. @param side - Handed half. @param i - Profile point. */
function point(row: Station, side: Side, i: number): Vec3 {
  const p = row[1][i];
  if (!p) throw RangeError("Incomplete Grievous exterior profile at " + row[0]);
  return [side * p[0], p[1], row[0]];
}
/**
 * Connect corresponding edges on two cross sections.
 * @param a - First ring. @param b - Next ring. @param side - Handed half.
 * @param i - First endpoint of the profile edge. @returns Four patch corners.
 */
function strip(a: Station, b: Station, side: Side, i: number): Quad {
  return [
    point(a, side, i),
    point(a, side, i + 1),
    point(b, side, i + 1),
    point(b, side, i),
  ];
}
/**
 * Evaluate a point on the already triangulated backing plate. Using its same
 * diagonal avoids floating trim when a taper makes the four points nonplanar.
 * @param q - Backing patch. @param u - Fraction across. @param v - Axial fraction.
 * @returns Barycentrically interpolated point on one backing triangle.
 */
function at(q: Quad, u: number, v: number): Vec3 {
  return v <= u
    ? lerp(q[0], lerp(q[1], q[2], v / (u || 1)), u)
    : [
        q[0][0] * (1 - v) + q[2][0] * u + q[3][0] * (v - u),
        q[0][1] * (1 - v) + q[2][1] * u + q[3][1] * (v - u),
        q[0][2] * (1 - v) + q[2][2] * u + q[3][2] * (v - u),
      ];
}

/**
 * Add a relief face on the backing's exact triangulation. A taper can make
 * its paired triangles noncoplanar; clipping to their shared diagonal keeps
 * the top and bevel from bridging through the stock.
 * @param out - Material batches. @param owner - Physical plate identity.
 * @param finish - Plate material. @param q - Backing patch.
 * @param outline - Ordered relief boundary on the backing.
 * @param up - Common lift direction. @param hint - Approximate exterior normal.
 */
function relief(
  out: Envelope, owner: string, finish: Finish, q: Quad,
  outline: readonly LiftedUV[], up: Vec3, hint: Vec3,
): void {
  for (const sign of [-1, 1]) {
    const clipped: LiftedUV[] = [];
    let a = outline.at(-1);
    if (!a) continue;
    for (const b of outline) {
      const da = sign * (a[0] - a[1]);
      const db = sign * (b[0] - b[1]);
      if ((da >= 0) !== (db >= 0)) {
        const f = da / (da - db);
        clipped.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
      }
      if (db >= 0) clipped.push(b);
      a = b;
    }
    const p = clipped.map(([u, v, lift]) => offset(at(q, u, v), up, lift));
    const first = p[0];
    if (!first) continue;
    for (let i = 1; i + 1 < p.length; i++) {
      const b = p[i];
      const c = p[i + 1];
      if (b && c) face(out, owner, finish, [first, b, c, c], hint);
    }
  }
}

/**
 * Give a structural panel an inset seam and a tiny bevel above the sealed
 * stock. Triangulate the two halves on the backing diagonal: a raised plate
 * spanning a change in taper must not cut through the underlying metal.
 * @param out - Target batches. @param owner - Individual service/armour panel.
 * @param q - Patch on the sealed envelope. @param hint - Approximate outward direction.
 * @param finish - Top plate finish. @param u0 - First transverse boundary.
 * @param u1 - Last transverse boundary. @param v0 - First axial boundary.
 * @param v1 - Last axial boundary. @param lift - Proud height, metres.
 */
function inset(
  out: Envelope, owner: string, q: Quad, hint: Vec3, finish: Finish,
  u0: number, u1: number, v0: number, v1: number, lift: number,
): void {
  // The maximum departure of the fitted plate from its backing is only a
  // few centimetres; a single lift vector also joins exactly at its bevels.
  const n = normal(q[0], q[1], q[2], hint);
  if (!n) return;
  const du = Math.min(0.020, (u1 - u0) * 0.09);
  const dv = Math.min(0.016, (v1 - v0) * 0.09);
  const span = (a: number, b: number, c: number, d: number, h: number): readonly [LiftedUV, LiftedUV, LiftedUV, LiftedUV] => [
    [a, c, h], [b, c, h], [b, d, h], [a, d, h],
  ];
  const rim = span(u0, u1, v0, v1, 0.004);
  const top = span(u0 + du, u1 - du, v0 + dv, v1 - dv, lift);
  relief(out, owner, finish, q, top, n, hint);
  const centre = at(q, (u0 + u1) / 2, (v0 + v1) / 2);
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]] as const) {
    const r = rim[i], s = rim[j];
    const outward = minus(at(q, (r[0] + s[0]) / 2, (r[1] + s[1]) / 2), centre);
    relief(out, owner, finish, q, [r, s, top[j], top[i]], n, offset(outward, n, 0.28));
  }
}

/**
 * Panelize a strip without opening holes in its impact-resistant stock.
 * @param out - Material batches. @param lod - Distance tier.
 * @param owner - Stock region stem. @param q - Outer stock surface.
 * @param hint - Approximate outward normal. @param metal - Stock material.
 * @param skin - Broad sheet finish; undefined for undecorated structure.
 * @param split - Whether a close view benefits from a transverse service seam.
 */
function plated(
  out: Envelope, lod: Lod, owner: string, q: Quad, hint: Vec3,
  metal: Finish, skin?: Finish, split = false,
): void {
  face(out, owner + ".stock", metal, q, hint);
  if (lod === 2 || !skin) return;
  // Manufacturing gap, about 3.5 cm, independent of the width of the strip.
  const u = Math.min(0.13, 0.035 / Math.max(0.25, Math.hypot(...minus(q[1], q[0]))));
  const v = Math.min(0.13, 0.035 / Math.max(0.25, Math.hypot(...minus(q[3], q[0]))));
  const lift = split ? 0.027 : 0.020;
  // Keep the main panel address at both close tiers; fine slits and bolts
  // are separately addressed instead of splitting or renumbering its owner.
  inset(out, owner + ".plate", q, hint, skin, u, 1 - u, v, 1 - v, lift);
  if (lod === 0 && split) {
    // An elliptical hatch is not needed here: two narrow inspection strips
    // are folded into each cold-rolled panel beside its raised axial rim.
    for (const [i, x] of [[0, 0.14], [1, 0.80]] as const)
      inset(out, owner + ".seam." + i, q, hint, "frame", x, x + 0.065, 0.19, 0.81, lift + 0.013);
  }
}

/**
 * Dress one opaque service-wing flank, strictly aft of the last visor pane.
 * @param out - Material batches. @param owner - Stable side/bay stem.
 * @param q - Main flank strip. @param hint - Approximate outward normal.
 * @param lod - Distance tier, controlling the grille's visible resolution.
 */
function vents(out: Envelope, owner: string, q: Quad, hint: Vec3, lod: Lod): void {
  if (lod === 2) return;
  inset(out, owner + ".recess", q, hint, "graphite", 0.19, 0.71, 0.22, 0.79, 0.043);
  // Mid retains every other occurrence at the exact same pitch/ID.
  const slots = 8;
  for (let i = 0; i < slots; i += lod === 0 ? 1 : 2) {
    const u = 0.24 + (i + 0.18) * 0.40 / slots;
    inset(out, owner + ".louver." + i, q, hint, "service", u, u + 0.20 / slots, 0.29, 0.71, 0.057);
  }
}

/**
 * Add the continuous low shoulder and its forward underside cap. These patches
 * lie outside the lower deck's usable envelope, and terminate below its
 * central forward pane rather than extending a fake floor through it.
 * @param out - This build's material batches. @param lod - Distance tier.
 * @param side - Handed half. @param label - Stable side address.
 */
function buildSkirt(out: Envelope, lod: Lod, side: Side, label: string): void {
  for (const [i, a] of lower.entries()) {
    const b = lower[i + 1];
    if (!b) break;
    plated(out, lod, "shoulder." + label + ".bay." + i, strip(a, b, side, 0), [side, -0.45, 0], "bulkhead", "panels", i < 4);
    face(out, "keel." + label, "graphite", strip(a, b, side, 1), [0, -1, 0]);
  }
  const tip = lower.at(-1);
  if (tip) {
    const [rim, heel, centre] = [point(tip, side, 0), point(tip, side, 1), point(tip, side, 2)];
    face(out, "shoulder.forward." + label, "graphite", [rim, [0, rim[1], rim[2]], centre, heel], [0, 0, 1]);
  }
}

/**
 * Cover the opaque central brow with tessellated crown plates. Narrow edge
 * returns retain the old sloped side-window profile and close the plate itself.
 * @param out - Material batches. @param lod - Distance tier.
 * @param side - Handed half. @param label - Stable side address.
 */
function buildCrown(out: Envelope, lod: Lod, side: Side, label: string): void {
  for (const [i, a] of crown.entries()) {
    const b = crown[i + 1];
    if (!b) break;
    plated(out, lod, "roof." + label + ".bay." + i, strip(a, b, side, 0), [0, 1, 0], "bulkhead", i === 2 ? "panels" : "alloy", i < 3);
    face(out, "roof.edge." + label, "alloy", strip(a, b, side, 1), [0, 1, 0]);
    const ae = point(a, side, 2);
    const be = point(b, side, 2);
    const drop = [0, -1, 0] as const;
    face(out, "roof.rim." + label, "frame", [ae, be, offset(be, drop, 0.15), offset(ae, drop, 0.15)], [side, 0, 0]);
  }
  const bow = crown.at(-1);
  if (bow) {
    const a = point(bow, side, 0);
    const b = point(bow, side, 2);
    face(out, "roof.brow." + label, "frame", [a, b, [b[0], 3.82, b[2]], [a[0], 3.82, a[2]]], [0, 0, 1]);
  }
}

/**
 * Wrap the after service decks with a sequence of tapered body sections,
 * then close the stock around (not across) the real rear passage.
 * @param out - Material batches. @param lod - Distance tier.
 * @param side - Handed half. @param label - Stable side address.
 */
function buildReturn(out: Envelope, lod: Lod, side: Side, label: string): void {
  for (const [i, a] of returns.entries()) {
    const b = returns[i + 1];
    if (!b) break;
    for (let j = 0; j + 1 < a[1].length; j++) {
      const q = strip(a, b, side, j);
      const owner = "return." + label + ".bay." + i + ".band." + j;
      const hint: Vec3 = j <= 1 ? [0, 1, 0] : j <= 3 ? [side, 0.8, 0] : j <= 6 ? [side, -0.50, 0] : [0, -1, 0];
      if (j === 1 || j === 5 || j === 6 || j === 7) {
        face(out, owner, j === 1 ? "alloy" : "graphite", q, hint);
      } else {
        const finish: Finish = j === 0 ? "alloy" : j === 2 ? "panels" : j === 3 ? "bulkhead" : "frame";
        plated(out, lod, owner, q, hint, j === 4 ? "bulkhead" : "frame", finish, j === 2);
        // Long, low packs on the broad aft wings, never over the windows.
        if (j === 4 && (i === 1 || i === 2)) vents(out, owner + ".vent", q, hint, lod);
      }
    }
  }
  const aft = returns.at(-1);
  if (!aft) return;
  const rim: Station = [grievousAftPortal.station, mouth];
  const inner: Station = [-10.044, mouth];
  for (let i = 0; i + 1 < mouth.length; i++) {
    const owner = "portal." + label + ".rim." + i;
    const hint: Vec3 = i <= 2 ? [0, -1, 0] : i <= 4 ? [-side, 0, 0] : [0, 1, 0];
    face(out, owner, i === 0 || i === 7 ? "graphite" : "bulkhead", strip(aft, rim, side, i), [0, 0, -1]);
    face(out, owner + ".liner", "frame", strip(rim, inner, side, i), hint);
  }
}

/** The compact weatherproof communications rack sits entirely on the opaque
 * aft crown. Widths are half spans in room metres; the cabin's visor remains
 * well ahead/below it. Successive rises are the heel, wall, overhanging rail
 * and its chamfer, not stacked, independent props. */
type RoofSection = Readonly<{
  half: number;
  aft: number;
  fore: number;
  y: number;
  cut: number;
}>;
const roofRack: readonly RoofSection[] = [
  { half: 4.77, aft: -6.68, fore: -2.58, y: 4.071, cut: 0.42 },
  { half: 5.12, aft: -6.77, fore: -2.39, y: 4.275, cut: 0.42 },
  { half: 5.01, aft: -6.62, fore: -2.52, y: 4.735, cut: 0.35 },
  { half: 5.29, aft: -6.86, fore: -2.27, y: 4.812, cut: 0.46 },
  { half: 5.20, aft: -6.78, fore: -2.34, y: 4.908, cut: 0.42 },
];
const roofMasts = [
  { part: "port", x: -4.11, z: -5.84, height: 0.83, lean: -0.13 },
  { part: "centre", x: -1.84, z: -5.64, height: 1.12, lean: -0.12 },
  { part: "starboard", x: 2.67, z: -5.78, height: 0.67, lean: 0.085 },
] as const;

/**
 * Extract an octagonal cladding ring from one transverse hull section.
 * @param s - Roof stock at a known height above the clear top deck.
 * @returns Corners, starting at the port-to-starboard bow face.
 */
function roofRing(s: RoofSection): readonly Vec3[] {
  const { half: x, y, aft: a, fore: f, cut: c } = s;
  return [
    [-x + c, y, f], [x - c, y, f], [x, y, f - c], [x, y, a + c],
    [x - c, y, a], [-x + c, y, a], [-x, y, a + c], [-x, y, f - c],
  ];
}

/**
 * Cut a set of actual recessed inspection bays in the rack face. The scantling
 * bands border real voids, closed with inset backing and chamfered reveal
 * faces. Near retains the vertical rib pairs; mid exposes the same openings.
 * @param out - Exterior material batches. @param q - Survey-backed forward skin.
 * @param lod - Active tier; Far uses the sealed projected outline.
 */
function equipmentBays(out: Envelope, q: Quad, lod: Lod): void {
  const forward = [0, 0, 1] as const;
  const region = (u0: number, u1: number, v0: number, v1: number): Quad => [
    at(q, u0, v0), at(q, u1, v0), at(q, u1, v1), at(q, u0, v1),
  ];
  const stock = "roof-equipment.forward";
  if (lod === 2) {
    face(out, stock, "graphite", q, forward);
    const [a, b, c, d] = region(0.487, 0.511, 0.34, 0.66);
    // Keep the installed beacon and the same centre at distance. Only its
    // protective bezel and bevel simplify to the flat lens.
    const lift = (p: Vec3) => offset(p, forward, 0.049);
    face(out, stock + ".beacon.lens", "amber", [lift(a), lift(b), lift(c), lift(d)], forward);
    return;
  }
  const openings = [
    [0.038, 0.145], [0.164, 0.25], [0.274, 0.367], [0.393, 0.472],
    [0.528, 0.612], [0.638, 0.727], [0.751, 0.836], [0.857, 0.963],
  ] as const;
  const low = 0.15, high = 0.86;
  face(out, stock + ".heel", "frame", region(0, 1, 0, low), forward);
  face(out, stock, "graphite", region(0, 1, high, 1), forward);
  let u = 0;
  for (const [i, [a, b]] of openings.entries()) {
    face(out, stock + ".pier." + i, "graphite", region(u, a, low, high), forward);
    u = b;
    const owner = stock + ".bay." + i;
    const lip = region(a, b, low, high);
    const lowered = region(a + 0.006, b - 0.006, low + 0.085, high - 0.065);
    const sink = (p: Vec3) => offset(p, forward, -0.135);
    const sunk: Quad = [sink(lowered[0]), sink(lowered[1]), sink(lowered[2]), sink(lowered[3])];
    face(out, owner + ".back", "graphite", sunk, forward);
    for (const [j, k] of [[0, 1], [1, 2], [2, 3], [3, 0]] as const) {
      const wall = [lip[j], lip[k], sunk[k], sunk[j]] as const;
      const reveal = minus(lerp(sunk[0], sunk[2], 0.5), lerp(lip[j], lip[k], 0.5));
      face(out, owner + ".reveal", j === 0 || j === 2 ? "bulkhead" : "frame", wall, reveal);
    }
    const ribs = lod === 0 && i % 3 !== 1 ? [0.24, 0.67] : [0.4];
    for (const [j, x] of ribs.entries()) {
      // The visible ribs belong to the bay's backing, not the top casing.
      inset(out, owner + ".rib." + j, sunk, forward, "frame",
        x, x + 0.075, 0.11, 0.89, 0.045);
    }
  }
  face(out, stock + ".pier.end", "graphite", region(u, 1, low, high), forward);
  // A small powered lens in the middle structural pier, not a painted white
  // patch or a halo stored in the ship's texture.
  inset(out, stock + ".beacon.body", q, forward, "frame",
    0.483, 0.515, 0.29, 0.71, 0.039);
  inset(out, stock + ".beacon.lens", q, forward, "amber",
    0.487, 0.511, 0.34, 0.66, 0.049);
}

/**
 * Loft a slender tapered aerial from circular section rings.  Far still
 * keeps all three mast silhouettes (triangular trunks), while smaller
 * metal collars survive only at inspection distances.
 * @param out - Exterior material batches. @param lod - Active tier.
 * @param mast - One immutable signed roof station. @param y - Cap elevation.
 */
function equipmentMast(out: Envelope, lod: Lod, mast: typeof roofMasts[number], y: number): void {
  const n = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const id = "roof-equipment.mast." + mast.part;
  const start = lod === 2 ? 0 : 0.115;
  const pointAt = (i: number, h: number, radius: number): Vec3 => {
    const theta = 2 * Math.PI * i / n;
    return [
      mast.x + (h / mast.height) * mast.lean + Math.cos(theta) * radius,
      y + h,
      mast.z + Math.sin(theta) * radius,
    ];
  };
  for (let i = 0; i < n; i++) {
    const theta = 2 * Math.PI * (i + 0.5) / n;
    const outward: Vec3 = [Math.cos(theta), 0, Math.sin(theta)];
    if (lod < 2) {
      face(out, id + ".mount", "frame", [
        pointAt(i, -0.012, 0.16), pointAt(i + 1, -0.012, 0.16),
        pointAt(i + 1, start, 0.095), pointAt(i, start, 0.095),
      ], outward);
      const next = pointAt(i + 1, start, 0.059);
      face(out, id + ".mount", "alloy", [
        pointAt(i, start, 0.095), pointAt(i + 1, start, 0.095),
        next, pointAt(i, start, 0.059),
      ], [0, 1, 0]);
    }
    face(out, id + ".antenna", "frame", [
      pointAt(i, start, 0.059), pointAt(i + 1, start, 0.059),
      pointAt(i + 1, mast.height, 0.024), pointAt(i, mast.height, 0.024),
    ], outward);
  }
  const first = pointAt(0, mast.height, 0.024);
  for (let i = 1; i + 1 < n; i++) {
    const last = pointAt(i + 1, mast.height, 0.024);
    face(out, id + ".antenna", "alloy", [first, pointAt(i, mast.height, 0.024), last, last], [0, 1, 0]);
  }
}

/**
 * Position the low aft technical rack on the already assembled opaque crown.
 * This is one chamfered structural run with recessed access panels; switching
 * the room or LOD can neither shift its datum nor create a second roof.
 * @param out - Exterior material batches. @param lod - Active tier.
 */
function buildRoofEquipment(out: Envelope, lod: Lod): void {
  const axes: readonly Vec3[] = [
    [0, 0, 1], [1, 0, 1], [1, 0, 0], [1, 0, -1],
    [0, 0, -1], [-1, 0, -1], [-1, 0, 0], [-1, 0, 1],
  ];
  for (const [i, s] of roofRack.entries()) {
    const next = roofRack[i + 1];
    if (!next) break;
    const a = roofRing(s), b = roofRing(next);
    for (const [j, n] of axes.entries()) {
      const k = (j + 1) % axes.length;
      const a0 = a[j], a1 = a[k], b0 = b[j], b1 = b[k];
      if (!a0 || !a1 || !b0 || !b1) throw Error("Incomplete Grievous roof rack section");
      const q = [a0, a1, b1, b0] as const;
      if (i === 1 && j === 0) equipmentBays(out, q, lod);
      else {
        const part = i === 0 ? "shoe" : i === 1 ? "body" : i === 2 ? "overhang" : "roof-edge";
        const finish: Finish = i === 1 ? "graphite" : i === 3 ? "alloy" : "frame";
        face(out, "roof-equipment." + part + "." + j, finish, q, n);
      }
    }
  }
  const roof = roofRack.at(-1);
  if (!roof) return;
  const cap = roofRing(roof), first = cap[0];
  if (!first) return;
  for (let i = 1; i + 1 < cap.length; i++) {
    const a = cap[i], b = cap[i + 1];
    if (a && b) face(out, "roof-equipment.roof", "graphite", [first, a, b, b], [0, 1, 0]);
  }
  for (const mast of roofMasts) equipmentMast(out, lod, mast, roof.y);
  if (lod < 2) {
    const cover = (x0: number, x1: number, z0: number, z1: number): Quad => [
      [x0, roof.y, z0], [x1, roof.y, z0], [x1, roof.y, z1], [x0, roof.y, z1],
    ];
    // These are access and ventilation covers let into the crown, not a pile
    // of rooftop cargo. Their foreshortened leaves stay within the wide lip.
    for (const [label, x0, x1, z0, z1, lift] of [
      ["port-filter", -3.76, -2.20, -5.51, -3.02, 0.098],
      ["range-hood", -1.22, 1.03, -5.82, -3.14, 0.174],
      ["starboard-filter", 1.92, 3.93, -5.39, -3.07, 0.088],
    ] as const) {
      const q = cover(x0, x1, z0, z1);
      const up = [0, 1, 0] as const;
      const owner = "roof-equipment.deck." + label;
      inset(out, owner, q, up, "bulkhead", 0.025, 0.975, 0.035, 0.965, lift);
      if (lod === 0)
        for (let i = 0; i < 5; i++) {
          const v = 0.19 + i * 0.123;
          inset(out, owner + ".rib." + i, q, up, "frame",
            0.15, 0.85, v, v + 0.036, lift + 0.019);
        }
    }
  }
}



/** Stable roles from the adjoining hull's actual weather stock, not colors
 * picked from a lit frame. Same livery-independent plating as the prow. */
type Metal = Exclude<Finish, "amber">;
type HullStock = "shell" | "dusk" | "ash" | "slate" | "steel" | "trench";
const hullFinish = invisibleHandFinishes(0);
const ordinaryStock: Readonly<Record<Metal, HullStock>> = {
  alloy: "shell",
  panels: "dusk",
  bulkhead: "ash",
  frame: "slate",
  graphite: "steel",
  service: "slate",
};

const coatingPeriod = {
  alloy: 1.65,
  panels: 1.45,
  service: 0.70,
} as const;

/** @param role - An existing Invisible Hand stock. @returns Its authored paint swatch. */
function shipStock(role: HullStock) {
  const sample = hullFinish["star-wars:ih-" + role];
  if (!sample) throw RangeError("Missing Invisible Hand hull stock: " + role);
  return sample;
}

/** @param role - An existing ship finish. @returns Unlit sRGB channels in [0,1]. */
function shipPigment(role: HullStock): Vec3 {
  const { rgb } = shipStock(role);
  return [((rgb >>> 16) & 255) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255];
}

/** Select color by fabrication role, not by whether the triangle faces the
 * key light. Recess backs are darker stock, trim is neither chrome nor lime.
 * @param finish - Material batch of exterior cladding.
 * @param owner - Full physical part address on that batch.
 * @returns Neighboring ship swatch, or undefined for the unchanged rear coupling. */
function outerStock(finish: Metal, owner: string): HullStock | undefined {
  const p = owner.slice("grievous.exterior.".length);
  if (p.startsWith("portal.")) return undefined;
  if (p.startsWith("roof-equipment.")) {
    if (p.endsWith(".back")) return "trench";
    if (p.includes(".lip.") || p.includes(".chamfer.") || p.endsWith(".mount")) return "ash";
    if (p.startsWith("roof-equipment.deck.")) return p.includes(".rib.") ? "slate" : "ash";
    return finish === "graphite" ? "steel" : "slate";
  }
  if (p.endsWith(".recess") || p.startsWith("keel.")) return "trench";
  return ordinaryStock[finish];
}

/** Small periodic coating-stock sample, never a lighting or obstruction map.
 * The five operations are isolated workshop abrasions: centre in tile units,
 * full drag length, lateral radius and lean. At 1.45 m/tile they represent
 * roughly 926 cm marks with a sub-cm feather. Small jitter is pigment only.
 * @param size - Power-of-two texture edge, fewer texels at the medium tier.
 * @returns Opaque, grayscale sRGB albedo modulation. */
function abrasion(size: number): Uint8Array {
  const marks = [
    [0.12, 0.22, 0.102, 0.0040, 0.13],
    [0.44, 0.81, 0.180, 0.0049, -0.084],
    [0.70, 0.42, 0.111, 0.0058, 0.42],
    [0.89, 0.66, 0.076, 0.0040, 0.22],
    [0.58, 0.12, 0.069, 0.0042, -0.38],
  ] as const;
  const rgba = new Uint8Array(size * size * 4);
  const wrap = (delta: number) => delta - Math.round(delta);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      const hash = Math.imul(x + 197, 374761393) ^ Math.imul(y + 83, 668265263);
      // Low-amplitude batch variation is periodic so a viewport cannot see a
      // square boundary in the lacquer. The actual seams are real geometry.
      const cloud = Math.cos(2 * Math.PI * (u + 2 * v)) * Math.cos(2 * Math.PI * (2 * u - v));
      let color = 0.971 + 0.010 * cloud + (((hash >>> 12) & 15) - 7.5) / 2350;
      for (const [a, b, span, width, slope] of marks) {
        const ax = wrap(u - a), tr = wrap(v - b) - ax * slope;
        const tail = Math.max(0, 1 - (2 * Math.abs(ax)) / span);
        const feather = width + 0.26 / size;
        // A broad faint rubbed patch surrounds a sharper exposed line.
        const haze = Math.max(0, 1 - Math.abs(tr) / (5 * feather));
        const score = Math.max(0, 1 - Math.abs(tr) / feather);
        color += tail * (0.046 * score - 0.012 * haze);
      }
      const tone = Math.max(0, Math.min(255, Math.round(255 * color)));
      const i = 4 * (y * size + x);
      rgba[i] = rgba[i + 1] = rgba[i + 2] = tone;
      rgba[i + 3] = 255;
    }
  return rgba;
}

/** Preserve the unmodified aft collar in its shared stock draws. The normal
 * fixture's linear material color is multiplied by linear vertex color;
 * channelwise maxima above every desired sRGB tint keep all multipliers
 * inside [0,1]. Each indexed triangle owns its own corners.
 * @param finish - Existing material identity; the amber lens is untouched.
 * @param lod - Preview distance tier; the Far atlas is omitted entirely.
 * @param batch - Exact physical owner ranges and unsigned triangle indices.
 * @param positions - Existing positions in the bridge metre frame.
 * @param normals - Existing normals for the dominant material projection.
 * @param coating - Shared abrasion pixels, omitted on the Far mesh.
 * @returns Exterior optics only, with no change to position, normal, or owner. */
function exteriorFinish(
  finish: Finish, lod: Lod, batch: Batch, positions: Float32Array, normals: Float32Array,
  coating: Pick<NonNullable<GalleryMesh["surfaceMap"]>, "width" | "height" | "rgba"> | undefined,
) {
  const takesCoating = finish === "alloy" || finish === "panels" || finish === "service";
  // Skip generation of the old repeated pixels when this stock takes a coat.
  const original = grievousSurface(finish, takesCoating ? 2 : lod, positions, normals);
  if (finish === "amber") return original;
  const base = [...original.color] as [number, number, number];
  const ranges = batch.surfaces.map((surface) => {
    const role = outerStock(finish, surface.part);
    const color = role ? shipPigment(role) : original.color;
    for (const c of [0, 1, 2] as const) base[c] = Math.max(base[c], color[c]);
    return [surface, color] as const;
  });
  const colors = new Float32Array((positions.length * 4) / 3);
  for (const [range, color] of ranges) {
    // Match Gallery's Color3.toLinearSpace (transfers with exponent 2.2);
    // this reconstructs the original collar tint exactly under the old map.
    const multiplier = [
      ...color.map((x, c) => Math.pow(x / (base[c] ?? 1), 2.2)),
      1,
    ];
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
      const vertex = batch.indices[i];
      if (vertex !== undefined) colors.set(multiplier, 4 * vertex);
    }
  }
  // Protected collar surfaces use graphite/bulkhead/frame only, so their
  // roughness, metallic, UV, stock grain and RGB remain as they were.
  if (!takesCoating)
    return { ...original, color: base, colors };
  const { metallic, roughness } = shipStock(ordinaryStock[finish]);
  return {
    ...original, color: base, colors,
    ...(metallic === undefined ? {} : { metallic }),
    ...(roughness === undefined ? {} : { roughness }),
    ...(coating && {
      surfaceMap: {
        ...coating,
        uv: metricChart(positions, normals, coatingPeriod[finish]),
        repeatV: true as const, grain: 0.21,
      },
    }),
  };
}

/**
 * The one new weather/cladding layer used by the detailed room and its
 * lightweight exterior. It owns solid metal only; consumers add the exact
 * surveyed frame and glass once. The existing deck floor and hatch systems
 * are untouched. No source pixels, unbound bits, or imported models are used.
 * @param lod - 0 close plate bevels and louvers; 1 simplified plating; 2 sealed
 * stock, equipment silhouette and aperture. All builds share the same fitted profile.
 * @returns Compact, indexed material batches with pickable physical owners.
 */
export function buildGrievousBridgeExterior(lod: Lod): readonly GalleryMesh[] {
  if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Invalid Grievous bridge exterior LOD");
  const out: Envelope = new Map();
  for (const [side, label] of [[-1, "port"], [1, "starboard"]] as const) {
    buildCrown(out, lod, side, label);
    buildSkirt(out, lod, side, label);
    buildReturn(out, lod, side, label);
  }
  buildRoofEquipment(out, lod);
  const size = lod === 0 ? 128 : 64;
  // All painted stocks share the same small pixel tape; only the physical
  // repeat changes. No duplicate provider buffers or Babylon textures.
  const coating = lod < 2 ? { width: size, height: size, rgba: abrasion(size) } : undefined;
  return [...out].map(([finish, batch]) => {
    const positions = Float32Array.from(batch.positions);
    const normals = Float32Array.from(batch.normals);
    return {
      part: "grievous.exterior." + finish,
      material: "star-wars:grievous." + finish,
      ...exteriorFinish(finish, lod, batch, positions, normals, coating),
      positions,
      normals,
      indices: Uint16Array.from(batch.indices),
      surfaces: batch.surfaces,
    };
  });
}
