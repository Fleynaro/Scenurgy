import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import type { Skin } from "../../../shared/deck-vehicle/skin";
import type { MttControls } from "./parameters";
import { directory, packed, vertexCount } from "./stock";

export type Kit = Skin<MttControls>;
export type Quality = GalleryGeometryQuality;
export const sides = [
  [-1, "port"],
  [1, "starboard"],
] as const;
const clamp = (a: number) => Math.min(1, Math.max(0, a));
/** A piecewise linear influence with a single fully weighted station.
 * @param t - Reference ordinate, metres. @param a - Start. @param b - Crest.
 * @param c - End. @returns Zero outside the editable strip. */
function tent(t: number, a: number, b: number, c: number) {
  return clamp(Math.min((t - a) / (b - a), (c - t) / (c - b)));
}

/** @param p - Edited nominal dimensions. @param xyz - Source point (nominal metres).
 * @param lid - The independently hinged front dome; never pull the fixed surround with it.
 * @returns New drawing coordinates, before the global deck pose and beam/height/length stretch.
 * Influence fields are continuous at all the *welded* seams. No test depends on a preset. */
export function shape(p: MttControls, [x, y, z]: Vec3, lid = false): Vec3 {
  if (lid) {
    // Base plane z + .562 y = 14.92. Scale the shell relief about it,
    // retaining the source's mildly asymmetrical lip and unaltered top hinge.
    const relief = Math.max(0, z + 0.562 * y - 14.93);
    return [
      (x * p.lidWidth) / 4.02,
      y + p.standHeight,
      z + relief * ((p.lidBevel - 0.18) * 1.1 + (p.lidRound - 0.66) * (0.72 - relief)),
    ];
  }
  const crest = clamp((y - 7.98) / 1.1);
  const skirt = clamp((2.8 - z) / 4.8) * clamp((7.85 - y) / 2.65);
  const pod =
    clamp((z - 8.2) / 4.65) * clamp((3.52 - y) / 1.42) * clamp((Math.abs(x) - 1.25) / 0.96);
  const spine = clamp((y - 6.23) / 1.65) * clamp((-z - 3.7) / 1.3);
  // Toe and roof extrema stay fixed; push the facets between them.
  const flare = skirt * tent(Math.abs(x), 2.55, 5.3, 7.2);
  const shoulder = p.cheekGap - 3.14 + (Math.abs(x) - 3.32) * (p.cheekRadius / 1.18 - 1);
  const width =
    x *
      (1 + crest * (p.crestWidth / 5.46 - 1 + (p.crestRound - 0.8) * clamp((y - 9) / 1.5) * 0.53)) +
    Math.sign(x) * (flare * (p.skirtSplay - 0.81) * 1.08 + pod * shoulder);
  const height =
    y +
    p.standHeight +
    clamp((y - 8.27) / 2.24) * (p.crestHeight - 2.24) +
    spine * (p.spineRise - 1.04) +
    skirt * tent(y, 0.7, 5.02, 7.6) * (p.skirtRise - 4.17) +
    pod * clamp((y - 0.21) / 1.86) * (p.cheekHeight - 4.64) * 0.46;
  // Move opposite ends of the crest independently. Keep the sloping stern
  // registered to its bottom edge rather than scaling about the model centre.
  const towardsBow = clamp((z + 1.7) / 11.3);
  const run =
    z +
    crest *
      ((1 - towardsBow) * (p.crestAft - 1.91 - p.crestTail + 4.4) * 0.42 +
        towardsBow * (p.crestFore - 10.8) * 0.78) +
    tent(z, -17.97, -13.6, -7.8) * (p.sternRake - 0.29) * 3.4 +
    tent(z, -5.35, 2.51, 8.3) * clamp((6.4 - y) / 3) * (p.skirtEnd - 0.48);
  return [width, height, run];
}

interface SourceFace {
  readonly key: string;
  readonly type: string;
  readonly paint: Paint;
  readonly level: number;
  readonly ids: readonly [number, number, number];
}
interface Triangle {
  readonly a: Vec3;
  readonly b: Vec3;
  readonly c: Vec3;
  readonly normal: Vec3;
  readonly original: Vec3;
  readonly source: SourceFace;
}
const nominal: Vec3[] = [],
  sourceNormals: Vec3[] = [],
  sourceFaces: SourceFace[] = [];
/** Decode once on the first requested occurrence, never in catalogue discovery.
 * Buffers returned by the public builder own their data; worker transfer cannot
 * detach the source or alias another instance's vertex arrays. */
function decode() {
  if (nominal.length) return;
  const raw = atob(packed);
  if (raw.length !== vertexCount * 24 + directory.reduce((n, row) => n + row[4] * 6, 0))
    throw Error("Truncated MTT stock");
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0)),
    data = new DataView(bytes.buffer);
  const v = (o: number): Vec3 => [
    data.getFloat32(o, true),
    data.getFloat32(o + 4, true),
    data.getFloat32(o + 8, true),
  ];
  let offset = 0;
  for (let j = 0; j < vertexCount; j++, offset += 24) {
    nominal.push(v(offset));
    sourceNormals.push(v(offset + 12));
  }
  for (const [key, type, paint, level, size] of directory)
    for (let j = 0; j < size; j++, offset += 6) {
      const ids = [
        data.getUint16(offset, true),
        data.getUint16(offset + 2, true),
        data.getUint16(offset + 4, true),
      ] as const;
      if (ids.some((id) => id >= vertexCount)) throw Error("Invalid MTT corner");
      sourceFaces.push({ key, type, paint, level, ids });
    }
}

/** @param list - Read-only vertex inventory. @param i - Validated index.
 * @returns An owned point, or a hard failure on inconsistent input. */
function get(list: readonly Vec3[], i: number) {
  const v = list[i];
  if (!v) throw Error("Missing MTT stock position");
  return v;
}
/** Normalized geometric face vector, preserving the source's counterclockwise winding. */
function faceNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const [u, v, w] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [j, k, l] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const x = v * l - w * k,
    y = w * j - u * l,
    z = u * k - v * j,
    r = Math.hypot(x, y, z);
  if (!(r > 1e-11)) throw Error("Collapsed MTT facet");
  return [x / r, y / r, z / r];
}

/** @param p - One checked recipe. @returns A render-independent contact survey and
 * per-surface triangles in the local deck frame. Grouping by material happens
 * later: semantic part boundaries survive even inside one batched draw. */
export function survey(p: MttControls) {
  decode();
  const points = nominal.map((v) => shape(p, v));
  const faces: Triangle[] = [];
  for (const source of sourceFaces) {
    const [a, b, c] = source.ids.map((i) =>
      source.key === "nose.lid" ? shape(p, get(nominal, i), true) : get(points, i),
    );
    if (!a || !b || !c) throw Error("Invalid MTT source triangle");
    const [i, j, k] = source.ids;
    const original = faceNormal(get(nominal, i), get(nominal, j), get(nominal, k));
    faces.push({ a, b, c, normal: faceNormal(a, b, c), original, source });
  }
  return {
    faces,
    point: (id: number, lid = false) => shape(p, get(nominal, id), lid),
  };
}
export type Survey = ReturnType<typeof survey>;

/** @param a - Drawing vector. @param b - Drawing vector.
 * @returns Unnormalized right-handed vector perpendicular to both inputs. */
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** @param a - First direction. @param b - Second direction.
 * @returns Cosine of the included angle when both vectors have unit length. */
function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** @param p - Current drawing. @param original - Surveyed facet direction.
 * @param normal - Current local facet direction. @returns Corner normal fitter.
 * Rotating a *split* normal by the short arc between old and new faces
 * preserves both smooth cheeks and sharp shoulders under nonuniform edits.
 * Rodrigues without a normalized cross product is well conditioned at zero.
 * At antipodes the axis is ambiguous; fall back to the new face itself. */
function fitNormals(p: MttControls, original: Vec3, normal: Vec3) {
  const k = cross(original, normal),
    den = 1 + dot(original, normal);
  // Normals will be stretched by inverse transpose in fabricate(). A checked
  // local hemisphere is not sufficient if the three scale factors differ.
  const stretch = ([x, y, z]: Vec3): Vec3 => [
    (14.4 * x) / p.beam,
    y / p.riseRatio,
    (35.94 * z) / p.length,
  ];
  const face = stretch(normal);
  const threshold = 0.12 * Math.hypot(...face);
  return (n: Vec3): Vec3 => {
    if (den < 1e-6) return normal;
    const t = cross(k, n),
      u = cross(k, t);
    const rotated: Vec3 = [
      n[0] + t[0] + u[0] / den,
      n[1] + t[1] + u[1] / den,
      n[2] + t[2] + u[2] / den,
    ];
    const check = stretch(rotated);
    // Reject a grazing normal only at this corner. Keep a small angular
    // margin for conversion into the final Float32 occurrence frame.
    return dot(face, check) > threshold * Math.hypot(...check) ? rotated : normal;
  };
}

/** @param m - Active pass. @param ref - Source transformed once per build.
 * The static contact uses the entire closed survey at every LOD. Minor
 * removable details do not affect the parked object's support footprint. */
export function emit(m: Kit, ref: Survey) {
  const trace = m.contact.length === 0;
  for (const [id, role] of [
    ["hull", "shell"],
    ["port", "shield"],
    ["starboard", "shield"],
  ] as const)
    m.partId(id, role);
  for (const {
    a,
    b,
    c,
    normal,
    original,
    source: { key, type, paint, level, ids },
  } of ref.faces) {
    if (trace) m.contact.push(...a, ...b, ...c);
    if (level < m.lod) continue;
    m.partId(key, type);
    const fit = fitNormals(m.p, original, normal);
    const normalAt = (v: Vec3): Vec3 =>
      fit(get(sourceNormals, v === a ? ids[0] : v === b ? ids[1] : ids[2]));
    m.face(paint, normal, a, b, c, undefined, normalAt);
  }
}

/** Projector tuple: drawing-plane U,V then the corresponding warped vertex.
 * Keeping the projection in the *source* chart makes details move with the exact
 * supporting facets rather than with a guessed, scaled shoulder box. */
type StampPoint = readonly [number, number, Vec3];
type UV = readonly [number, number];
type Axis = 0 | 1 | 2;

/** @param a - First endpoint on a projected facet. @param b - Second.
 * @param t - Edge parameter at the crossing. @returns Both chart and body point. */
function lerp(a: StampPoint, b: StampPoint, t: number): StampPoint {
  const component = (i: Axis) => a[2][i] + t * (b[2][i] - a[2][i]);
  return [
    a[0] + t * (b[0] - a[0]),
    a[1] + t * (b[1] - a[1]),
    [component(0), component(1), component(2)],
  ];
}
/** Intersect a projected triangle with one axis-aligned trim edge. */
function clip(points: StampPoint[], axis: 0 | 1, edge: number, sign: number) {
  let a = points.at(-1);
  if (!a) return [];
  const out: StampPoint[] = [];
  for (const b of points) {
    const u = (a[axis] - edge) * sign,
      v = (b[axis] - edge) * sign;
    if (u < 0 !== v < 0) out.push(lerp(a, b, u / (u - v)));
    if (v >= 0) out.push(b);
    a = b;
  }
  return out;
}

/** @param ref - Deformed transport. @param axis - Projection direction.
 * @param sign - Outward sign. @param accept - Structural surface filter.
 * @returns A clipped plate writer in the source chart. U/V = Z/Y for sides,
 * X/Z on the roof, X/Y on the face. Filter roles, not rendered colours. */
export function chart(ref: Survey, axis: Axis, sign: number, accept: (name: string) => boolean) {
  const uAxis = axis === 0 ? 2 : 0,
    vAxis = axis === 1 ? 2 : 1;
  const bank: {
    tri: StampPoint[];
    normal: Vec3;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
  }[] = [];
  for (const { a, b, c, normal, original, source } of ref.faces) {
    if (!accept(source.key)) continue;
    const point = (i: number, q: Vec3): StampPoint => {
      const v = get(nominal, i);
      return [v[uAxis], v[vAxis], q];
    };
    const [i, j, k] = source.ids;
    const dir = original;
    if (dir[axis] * sign < 0.12) continue;
    const tri = [point(i, a), point(j, b), point(k, c)];
    const us = tri.map((t) => t[0]),
      vs = tri.map((t) => t[1]);
    bank.push({
      tri,
      normal,
      x0: Math.min(...us),
      x1: Math.max(...us),
      y0: Math.min(...vs),
      y1: Math.max(...vs),
    });
  }
  /** @param m - Current writer. @param paint - Physical coating.
   * @param at - Plate centre. @param size - Width and height.
   * @param depth - Outward thickness measured along projection axis, metres. */
  return (m: Kit, paint: Paint, [u, v]: UV, [w, h]: UV, depth = 0.014) => {
    const left = u - w / 2,
      right = u + w / 2,
      low = v - h / 2,
      high = v + h / 2;
    for (const { tri, normal, x0, x1, y0, y1 } of bank) {
      if (x1 <= left || x0 >= right || y1 <= low || y0 >= high) continue;
      const poly = clip(clip(clip(clip(tri, 0, left, 1), 0, right, -1), 1, low, 1), 1, high, -1);
      const surface = poly.map(([, , q]): Vec3 => {
        const p: [number, number, number] = [...q];
        p[axis] += sign * depth;
        return p;
      });
      const a = surface[0];
      if (!a) continue;
      for (let j = 2; j < surface.length; j++) {
        const b = surface[j - 1],
          c = surface[j];
        if (!b || !c) continue;
        // Near-tangent slivers smaller than 1 mm² are below float precision
        // at the largest admitted deck translation. Never emit zero-area faces.
        const area =
          (b[uAxis] - a[uAxis]) * (c[vAxis] - a[vAxis]) -
          (b[vAxis] - a[vAxis]) * (c[uAxis] - a[uAxis]);
        if (Math.abs(area) > 2e-6) m.face(paint, normal, a, b, c);
      }
    }
  };
}
