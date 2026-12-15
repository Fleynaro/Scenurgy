import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { layout, type CoachSurvey } from "./layout";
import type { CarParameters } from "./parameters";
import type { Paint } from "./materials";
export type { Paint } from "./materials";
/** One three-dimensional point or direction. Positions are absolute asset metres. */
export type V = Vec3;
/** @param a - First vector. @param b - Second vector. @returns a minus b. */
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param a - First vector. @param b - Second vector. @returns Their right-handed normal. */
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** @param a - Direction. @param b - Axis. @returns Signed projection for a unit axis. */
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param a - Nonzero normal. @param k - Desired length with sign. @returns Normalised direction. */
const unit = (a: V, k = 1): V => {
  const f = k / Math.hypot(...a);
  return [a[0] * f, a[1] * f, a[2] * f];
};
/** @param owner - Stable local component key. @param paint - Component material.
 * @returns The same slot key for the inventory and every representation. */
export const slot = (owner: string, paint: Paint) => parseLocalId(owner + "." + paint, "");

/** Only the counters are live during sizing. Each material has its own cursor
 * because the assembly visits several finishes before the next part starts. */
class Stream {
  /** Offset measured in vertices. */ vertices = 0;
  /** Offset measured in indices. */ indices = 0;
  /** Ordered and non-overlapping runs, allocated in the second pass only. */
  readonly ranges: SurfaceRange[] = [];
  /** Most recently written component. */ last = "";
  /** Address of the first index in the open component. */ start = 0;
  /** Transferable buffers become visible after the dry run. */ batch?: GeometryBatch;
  /** @param paint - Single draw's stable material ID. */
  constructor(readonly paint: Paint) {}
  /** Allocate exactly the measured capacity. Each patch owns its hard edges.
   * Local indices let a heavily detailed alloy wheel share a 16-bit buffer. */
  allocate() {
    this.batch = {
      id: parseLocalId(this.paint, ""),
      positions: new Float32Array(3 * this.vertices),
      normals: new Float32Array(3 * this.vertices),
      indices:
        this.vertices > 65535 ? new Uint32Array(this.indices) : new Uint16Array(this.indices),
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: this.ranges,
    };
    this.vertices = this.indices = 0;
  }
  /** @param owner - Incoming part, empty at final flush. Close once per
   * component, so its repeated strips in this finish share a single range. */
  select(owner: string) {
    if (this.last === owner) return;
    if (this.last)
      this.ranges.push({
        slot: slot(this.last, this.paint),
        firstIndex: this.start,
        indexCount: this.indices - this.start,
      });
    this.start = this.indices;
    this.last = owner;
  }
  /** @returns The complete draw. Mismatched passes must fail before transfer. */
  close(): GeometryBatch {
    this.select("");
    if (
      !this.batch ||
      this.indices !== this.batch.indices.length ||
      this.vertices * 3 !== this.batch.positions.length
    )
      throw Error("Inconsistent panel sizing");
    return this.batch;
  }
}

/** Geometry-only stage. The same drawing callback runs once to count and once
 * to emit. No tessellation runs when asking only for construction metadata. */
export class Pen {
  private readonly streams = new Map<Paint, Stream>();
  private owner = "";
  /** @param level - Only the requested level, with zero nearest.
   * @param geometryQuality - Author-selected sampling profile inside that level. */
  constructor(
    readonly level: number,
    readonly geometryQuality: GalleryGeometryQuality = "standard",
  ) {}
  /** @param parts - Complete semantic inventory. @param signal - Worker cancellation.
   * @returns Owned geometry using just the requested tessellation and parts. */
  render(parts: readonly Part[], signal?: AbortSignal): GeometryBatch[] {
    for (let pass = 0; pass < 2; pass++) {
      for (const part of parts) {
        if (part.last < this.level) continue;
        signal?.throwIfAborted();
        this.owner = part.id;
        part.draw(this);
      }
      if (pass === 0) for (const b of this.streams.values()) b.allocate();
    }
    return Array.from(this.streams.values(), (s) => s.close());
  }
  /** Submit an indexed panel without flattening it into three new corners per
   * triangle. Ranges are still local to a single owner: never weld hinges,
   * neighbouring stampings, hard edges or separate material slots together.
   * @param paint - Registered surface finish.
   * @param points - Asset-space positions for this patch only.
   * @param normals - One outward direction per corner; length is arbitrary.
   * @param faces - Wound triples indexing the two parallel input arrays. */
  indexed(paint: Paint, points: readonly V[], normals: readonly V[], faces: readonly number[]) {
    if (points.length !== normals.length || faces.length % 3 !== 0)
      throw RangeError("Invalid indexed panel");
    if (!faces.length) return;
    let stream = this.streams.get(paint);
    if (!stream) {
      stream = new Stream(paint);
      this.streams.set(paint, stream);
    }
    const base = stream.vertices;
    const start = stream.indices;
    if (stream.batch) stream.select(this.owner);
    stream.vertices += points.length;
    stream.indices += faces.length;
    if (!stream.batch) return;
    const out = stream.batch;
    for (let j = 0; j < points.length; j++) {
      const k = (base + j) * 3;
      const point = points[j],
        normal = normals[j];
      if (!point || !normal || (normal[0] === 0 && normal[1] === 0 && normal[2] === 0))
        throw RangeError("Invalid indexed panel corner");
      out.positions.set(point, k);
      out.normals.set(unit(normal), k);
    }
    for (let j = 0; j < faces.length; j++) {
      const i = faces[j];
      if (i === undefined || !Number.isInteger(i) || i < 0 || i >= points.length)
        throw RangeError("Invalid panel triangle");
      out.indices[start + j] = base + i;
    }
  }
  /** @param paint - Surface role. @param outward - Any vector in the exterior half space.
   * @param a - First corner. @param b - Next corner. @param c - Third corner.
   * @param d - Fourth corner when the facet is a quad. @param smooth - Optional
   * analytic normal on the continuous parent, in the same frame as its vertices.
   * The area-weighted diagonal normal belongs to both triangles. Reflecting X
   * reverses the winding, so decide the index order from the requested outside. */
  face(paint: Paint, outward: V, a: V, b: V, c: V, d?: V, smooth?: (point: V) => V) {
    let s = this.streams.get(paint);
    if (!s) {
      s = new Stream(paint);
      this.streams.set(paint, s);
    }
    const off = s.indices,
      first = s.vertices;
    if (s.batch) s.select(this.owner);
    s.vertices += d ? 4 : 3;
    s.indices += d ? 6 : 3;
    if (!s.batch) return;
    const { positions, normals, indices } = s.batch;
    const normal = cross(sub(b, d ?? a), sub(c, a));
    const forward = dot(normal, outward) >= 0;
    const flat = unit(normal, forward ? 1 : -1);
    for (let i = first; i < s.vertices; i++) {
      const v = i === first ? a : i === first + 1 ? b : i === first + 2 ? c : (d ?? a);
      positions.set(v, i * 3);
      normals.set(smooth ? unit(smooth(v)) : flat, i * 3);
    }
    indices[off] = first;
    indices[off + 1] = first + (forward ? 1 : 2);
    indices[off + 2] = first + (forward ? 2 : 1);
    if (d) {
      indices[off + 3] = first;
      indices[off + 4] = first + (forward ? 2 : 3);
      indices[off + 5] = first + (forward ? 3 : 2);
    }
  }
  /** @param paint - Uniform finish. @param center - Centre of a small insert.
   * @param size - Full extents. Enumerate the three opposite pairs cyclically.
   * @param zPerY - Optional longitudinal shear for trim seated on a raked panel. */
  box(paint: Paint, center: V, size: V, zPerY = 0) {
    for (const axis of [0, 1, 2] as const)
      for (const sign of [-1, 1]) {
        const point = (u: number, v: number): V => {
          const p = [...center] as [number, number, number];
          const i = ((axis + 1) % 3) as 0 | 1 | 2,
            j = ((axis + 2) % 3) as 0 | 1 | 2;
          p[axis] += (sign * size[axis]) / 2;
          p[i] += (u * size[i]) / 2;
          p[j] += (v * size[j]) / 2;
          if (zPerY) p[2] += zPerY * (p[1] - center[1]);
          return p;
        };
        const n: [number, number, number] = [0, 0, 0];
        n[axis] = sign;
        if (axis === 2 && zPerY) n[1] = -sign * zPerY;
        this.face(paint, n, point(-1, -1), point(1, -1), point(1, 1), point(-1, 1));
      }
  }
  /** @param paint - Material. @param a - First end. @param b - Second end.
   * @param radius - Metres. @param sides - Number of radial samples. @param cap - Close both ends.
   * Cross with the least parallel of the vertical and transverse axes. Adjacent
   * circular sections use the same basis so even vertical rods cannot twist. */
  rod(paint: Paint, a: V, b: V, radius: number, sides = 8, cap = true) {
    const axis = unit(sub(b, a)),
      u = unit(cross(axis, Math.abs(axis[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0])),
      v = cross(axis, u);
    function point(at: V, i: number): V {
      const t = (i * 2 * Math.PI) / sides,
        dx = radius * Math.cos(t),
        dy = radius * Math.sin(t);
      return [
        at[0] + u[0] * dx + v[0] * dy,
        at[1] + u[1] * dx + v[1] * dy,
        at[2] + u[2] * dx + v[2] * dy,
      ];
    }
    let l = point(a, 0),
      r = point(b, 0);
    for (let i = 1; i <= sides; i++) {
      const p = point(a, i),
        q = point(b, i);
      this.face(paint, sub(p, a), l, r, q, p);
      if (cap) {
        this.face(paint, sub(a, b), a, l, p);
        this.face(paint, axis, b, r, q);
      }
      l = p;
      r = q;
    }
  }
}

/** Part declarations carry fabrication closures only inside the worker. The
 * durable recipe contains their identities, material slots and poses. */
export interface Part {
  readonly id: string;
  readonly type: string;
  readonly at: V;
  readonly paints: readonly Paint[];
  readonly draw: (m: Pen) => void;
  readonly last: number;
}
/** Short-lived assembly plan shared by geometry and the logical inventory. */
export class Car {
  readonly parts: Part[] = [];
  readonly d: ReturnType<typeof layout>;
  /** @param p - Canonical dimensions, finish and equipment. @param seed - Deterministic plate serial.
   * @param previewOptics - Fit live wheel wells, independent rear lenses and a reduced
   * Far matrix light. Signed recipes retain the exact stock geometry. */
  constructor(
    readonly p: CarParameters,
    readonly seed = 75,
    readonly previewOptics = false,
    survey?: CoachSurvey,
  ) {
    this.d = layout(p, previewOptics, survey);
  }
  /** @param sign - Signed outboard direction in the asset frame.
   * @returns The same physical side for parts, hinges, impacts and IK. */
  isLeft(sign: number): boolean {
    return sign === (this.d.survey?.leftX ?? -1);
  }
  /** @param id - Stable hierarchical address. @param type - Registered type.
   * @param at - Absolute asset datum, converted to parent space by construction.
   * @param paints - Possible finishes on this instance. @param draw - Fabricator.
   * @param last - Last level with real surfaces. A group uses minus one. */
  add(id: string, type: string, at: V, paints: readonly Paint[], draw: (m: Pen) => void, last = 2) {
    this.parts.push({ id, type, at, paints, draw, last });
  }
}
