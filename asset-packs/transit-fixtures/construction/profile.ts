import { makeBeveledBox, measureBeveledBoxCost } from "@scenurgy/base-pack";
import {
  applyPose,
  rotateVector,
  type GeometryBatch,
  type GalleryGeometryQuality,
  type LocalPose,
  type SurfaceRange,
} from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import { local, type Finish } from "./controls";

export type Detail = 0 | 1 | 2;
/** A factory shape has a proper pose and a full local bounding box. For an
 * arch the origin is on its springline, so the actual shell occupies [0,h]. */
export interface Shape {
  readonly tier: GalleryGeometryQuality;
  /** Asset-local semantic surface. */ readonly id: LocalId;
  /** Local section X,Y and extrusion length Z, metres. */ readonly size: Vec3;
  /** Part frame after yaw. */ readonly pose: LocalPose;
  /** Rounded rectangle, solid round stock, bored sleeve or half tube. */
  readonly section: "plate" | "pin" | "sleeve" | "vault" | "kerb";
  /** Metre fillet on a plate, relative inner radius on hollow stock. */ readonly profile: number;
}
/** @param s - Member. @param l - Selected LOD. @returns Bevel recipe for the
 * public Base kernel. Corners retain full planes; distant facets are squared. */
function plate(s: Shape, l: Detail) {
  // A corner band grows quadratically. Spend the extra samples on actual
  // broad rolled returns, never on a repeated 2 mm lens or a flat blank.
  const steps =
    l !== 0 || (s.tier === "eco" && s.profile < 0.012) || s.profile < 0.008
      ? 1
      : s.tier === "ultra"
        ? 4
        : s.tier === "high"
          ? 3
          : 2;
  return {
    id: s.id,
    slot: s.id,
    size: s.size,
    pose: s.pose,
    radius: l === 2 ? 0 : s.profile,
    steps,
    materialScale: 1,
  };
}
/** @param s - Stock dimensions. @param l - LOD. @returns Section chords.
 * Small end caps can use a hexagonal head at Eco. Short seats and cast
 * badges also need far fewer facets than a canopy on the same fixture. */
function segments(s: Shape, l: Detail) {
  const stud = s.section === "pin" && s.size[2] <= 0.01;
  if (l !== 0) return l === 1 && !stud ? 12 : 8;
  if (stud) return s.tier === "ultra" ? 16 : s.tier === "high" ? 12 : s.tier === "eco" ? 6 : 8;
  if (s.size[0] < 0.095 && s.size[2] < 0.018) {
    if (s.tier === "ultra") return 32;
    if (s.tier === "high") return 28;
  }
  return s.tier === "ultra" ? 48 : s.tier === "high" ? 36 : s.tier === "eco" ? 16 : 24;
}
/** @param s - Analytical stock. @param l - Requested LOD.
 * @returns Exact vertices and triangles before allocating. Each sector has
 * an outer quad and two end faces; a bore needs an inner quad and turns the
 * cap triangles into strips. Two radial ends close an open half-cylinder. */
export function measure(s: Shape, l: Detail) {
  if (s.section === "kerb") return { vertices: 24, triangles: 12 };
  if (s.section === "plate") return measureBeveledBoxCost(plate(s, l));
  const n = segments(s, l),
    solid = s.section === "pin",
    open = s.section === "vault";
  return {
    vertices: (solid ? 10 : 16) * n + (open ? 8 : 0),
    triangles: (solid ? 4 : 8) * n + (open ? 4 : 0),
  };
}
/** @param s - One curved section. @param l - LOD. @returns Closed, outward
 * mesh. The local XY ring advances CCW toward +Y, so tangent × +Z is the
 * exterior normal. Scale the radial normal by inverse radii for ellipses. */
function curved(s: Shape, l: Detail) {
  const [w, h, z] = s.size,
    arch = s.section === "vault",
    solid = s.section === "pin",
    a = w / 2,
    b = arch ? h : h / 2,
    depth = z / 2,
    r = s.profile,
    n = segments(s, l),
    cost = measure(s, l);
  const positions = new Float32Array(3 * cost.vertices),
    normals = new Float32Array(3 * cost.vertices),
    indices = new Uint16Array(3 * cost.triangles);
  let vertex = 0,
    index = 0;
  // Adjacent quads have independent cap normals; this avoids rounding the
  // exposed annular lip or smearing light through the inner wall.
  const at = (i: number, scale: number, d: number): Vec3 => {
    const t = (i / n) * (arch ? Math.PI : 2 * Math.PI);
    return [a * Math.cos(t) * scale, b * Math.sin(t) * scale, d];
  };
  const radial = (i: number, sign: number): Vec3 => {
    const t = (i / n) * (arch ? Math.PI : 2 * Math.PI),
      x = Math.cos(t) / a,
      y = Math.sin(t) / b,
      k = sign / Math.hypot(x, y);
    return [x * k, y * k, 0];
  };
  const face = (points: Vec3[], ns: [Vec3, ...Vec3[]]) => {
    const first = vertex;
    for (const [j, p] of points.entries()) {
      positions.set(applyPose(p, s.pose), vertex * 3);
      normals.set(rotateVector(ns[j] ?? ns[0], s.pose.rotation), vertex * 3);
      vertex++;
    }
    indices.set([first, first + 1, first + 2], index);
    index += 3;
    if (points.length === 4) {
      indices.set([first, first + 2, first + 3], index);
      index += 3;
    }
  };
  for (let i = 0; i < n; i++) {
    const j = i + 1,
      A = at(i, 1, -depth),
      B = at(j, 1, -depth),
      C = at(j, 1, depth),
      D = at(i, 1, depth);
    face([A, B, C, D], [radial(i, 1), radial(j, 1), radial(j, 1), radial(i, 1)]);
    if (solid) {
      face([[0, 0, depth], D, C], [[0, 0, 1]]);
      face([[0, 0, -depth], B, A], [[0, 0, -1]]);
    } else {
      const E = at(i, r, -depth),
        F = at(j, r, -depth),
        G = at(j, r, depth),
        H = at(i, r, depth);
      face([F, E, H, G], [radial(j, -1), radial(i, -1), radial(i, -1), radial(j, -1)]);
      face([D, C, G, H], [[0, 0, 1]]);
      face([B, A, E, F], [[0, 0, -1]]);
      // At each spring, the cut face points down. Both start and end
      // tangents run in opposite directions despite sharing this normal.
      if (arch && i === 0) face([E, A, D, H], [[0, -1, 0]]);
      if (arch && j === n) face([B, F, G, C], [[0, -1, 0]]);
    }
  }
  if (vertex !== cost.vertices || index !== indices.length)
    throw Error("Unexpected transit section count");
  return { positions, normals, indices };
}
/** @param s - Extruded trapezoid: its top span is a positive fraction
 * of the base span, not a bevel on a hidden rectangular block. @returns A
 * hard-edged six-face solid; duplicate vertices keep the crown crisp. */
function kerb(s: Shape) {
  const [w, h, d] = s.size,
    b = w / 2,
    t = b * s.profile,
    y = h / 2,
    z = d / 2;
  const positions = new Float32Array(72),
    normals = new Float32Array(72),
    indices = new Uint16Array(36);
  let vertex = 0,
    index = 0;
  const side = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, n: Vec3) => {
    const i = vertex,
      l = Math.hypot(...n),
      normal = rotateVector([n[0] / l, n[1] / l, n[2] / l], s.pose.rotation);
    for (const p of [a, b, c, d]) {
      positions.set(applyPose(p, s.pose), 3 * vertex);
      normals.set(normal, 3 * vertex++);
    }
    indices.set([i, i + 1, i + 2, i, i + 2, i + 3], index);
    index += 6;
  };
  // Coordinates are CCW looking down +Z at the front footprint. The
  // inclined-face normals are perpendicular to their rise/run vectors.
  const A: Vec3 = [-b, -y, z],
    B: Vec3 = [b, -y, z],
    C: Vec3 = [t, y, z],
    D: Vec3 = [-t, y, z],
    E: Vec3 = [-b, -y, -z],
    F: Vec3 = [b, -y, -z],
    G: Vec3 = [t, y, -z],
    H: Vec3 = [-t, y, -z];
  side(A, B, C, D, [0, 0, 1]);
  side(F, E, H, G, [0, 0, -1]);
  side(E, F, B, A, [0, -1, 0]);
  side(D, C, G, H, [0, 1, 0]);
  side(B, F, G, C, [h, b - t, 0]);
  side(E, A, D, H, [-h, b - t, 0]);
  return { positions, normals, indices };
}
/** @param stock - One substance and appearance. @param pieces - Visible members.
 * @param l - Demand. @param signal - Cancellation lease. @returns One merged
 * draw; each temporary piece is dropped before constructing the next. */
export function batch(
  stock: Finish,
  pieces: readonly Shape[],
  l: Detail,
  signal: AbortSignal,
): GeometryBatch {
  let vertex = 0,
    index = 0;
  for (const s of pieces) {
    const c = measure(s, l);
    vertex += c.vertices;
    index += 3 * c.triangles;
  }
  const positions = new Float32Array(3 * vertex),
    normals = new Float32Array(3 * vertex),
    indices = vertex <= 65536 ? new Uint16Array(index) : new Uint32Array(index),
    surfaces: SurfaceRange[] = [];
  index = vertex = 0;
  for (const s of pieces) {
    signal.throwIfAborted();
    const g =
      s.section === "plate"
        ? makeBeveledBox(plate(s, l))
        : s.section === "kerb"
          ? kerb(s)
          : curved(s, l);
    positions.set(g.positions, vertex * 3);
    normals.set(g.normals, vertex * 3);
    surfaces.push({ slot: s.id, firstIndex: index, indexCount: g.indices.length });
    for (const source of g.indices) indices[index++] = source + vertex;
    vertex += g.positions.length / 3;
  }
  return {
    id: local("stock." + stock),
    positions,
    normals,
    indices,
    surfaces,
    mapping: { kind: "triplanar", metresPerUnit: 1 },
  };
}
