import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { place, rotate } from "./layout";
import type { Unit } from "./layout";
import type { ProviderBudget } from "@scenurgy/asset-sdk";
import type { TruckParameters } from "./parameters";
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
  private current?: Truck;
  /** @param id - Local surface role, prior to per-unit paint substitution.
   * @returns A resolved appearance. The painted skin changes owners across units. */
  private paint(id: Paint): Paint {
    return this.current?.finish(id) ?? id;
  }
  /** @param level - Only the requested level, with zero nearest. */
  constructor(readonly level: number) {}
  /** @param units - Motor vehicle followed by articulated modules.
   * @param signal - Job cancellation checked at part boundaries.
   * @param budget - Upper bounds for the sum of all draws. The dry pass
   * counts corners and predicts index width before allocating any buffers.
   * @returns One merged draw per active finish, or undefined on exhaustion. */
  render(
    units: readonly Truck[],
    signal?: AbortSignal,
    budget?: ProviderBudget,
  ): GeometryBatch[] | undefined {
    for (let pass = 0; pass < 2; pass++) {
      for (const truck of units) {
        this.current = truck;
        for (const part of truck.parts) {
          if (part.last < this.level) continue;
          signal?.throwIfAborted();
          this.owner = truck.d.id + "." + part.id;
          part.draw(this);
        }
      }
      if (pass === 0) {
        let bytes = 0,
          triangles = 0;
        for (const stream of this.streams.values()) {
          bytes += stream.vertices * 24 + stream.indices * (stream.vertices > 65535 ? 4 : 2);
          triangles += stream.indices / 3;
        }
        if (budget && (bytes > budget.bytes || triangles > budget.triangles)) return undefined;
        for (const stream of this.streams.values()) stream.allocate();
      }
    }
    return Array.from(this.streams.values(), (s) => s.close());
  }
  /** @param paint - Surface role. @param a - Stock start, metres. @param b - Stock end.
   * @param width - Full transverse thickness. @param height - Full perpendicular thickness.
   * Keep a horizontal transverse edge, even on inclined beams. Vertical
   * posts lose that degree of freedom so their first side follows +X. */
  beam(paint: Paint, a: V, b: V, width: number, height: number) {
    const w = unit(sub(b, a)),
      u: V = Math.hypot(w[0], w[2]) < 1e-8 ? [1, 0, 0] : unit([w[2], 0, -w[0]]),
      v = cross(w, u);
    const corner = (at: V, x: number, y: number): V => [
      at[0] + (u[0] * x * width) / 2 + (v[0] * y * height) / 2,
      at[1] + (u[1] * x * width) / 2 + (v[1] * y * height) / 2,
      at[2] + (u[2] * x * width) / 2 + (v[2] * y * height) / 2,
    ];
    for (const sign of [-1, 1]) {
      const end = sign < 0 ? a : b;
      this.face(
        paint,
        unit(w, sign),
        corner(end, -1, -1),
        corner(end, 1, -1),
        corner(end, 1, 1),
        corner(end, -1, 1),
      );
      this.face(
        paint,
        unit(u, sign),
        corner(a, sign, -1),
        corner(a, sign, 1),
        corner(b, sign, 1),
        corner(b, sign, -1),
      );
      this.face(
        paint,
        unit(v, sign),
        corner(a, -1, sign),
        corner(a, 1, sign),
        corner(b, 1, sign),
        corner(b, -1, sign),
      );
    }
  }
  /** @param paint - Surface role. @param outward - Any vector in the exterior half space.
   * @param a - First corner. @param b - Next corner. @param c - Third corner.
   * @param d - Fourth corner when the facet is a quad. @param smooth - Optional
   * analytic normal on the continuous parent, in the same frame as its vertices.
   * The area-weighted diagonal normal belongs to both triangles. Reflecting X
   * reverses the winding, so decide the index order from the requested outside. */
  face(paint: Paint, outward: V, a: V, b: V, c: V, d?: V, smooth?: (point: V) => V) {
    paint = this.paint(paint);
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
    const truck = this.current;
    if (!truck) throw Error("Missing unit frame");
    const normal = cross(sub(b, d ?? a), sub(c, a));
    const forward = dot(normal, outward) >= 0;
    const flat = unit(normal, forward ? 1 : -1);
    for (let i = first; i < s.vertices; i++) {
      const v = i === first ? a : i === first + 1 ? b : i === first + 2 ? c : (d ?? a);
      // The rigid transform has determinant +1. Normals use its rotation
      // only. Reusing this transform for the pin also avoids float drift.
      const [x, y, z] = place(truck.d, v),
        k = truck.p.scale;
      positions.set([x * k, y * k, z * k], i * 3);
      normals.set(rotate(truck.d.yaw, smooth ? unit(smooth(v)) : flat), i * 3);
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
   * @param size - Full extents. Enumerate the three opposite pairs cyclically. */
  box(paint: Paint, center: V, size: V) {
    for (const axis of [0, 1, 2] as const)
      for (const sign of [-1, 1]) {
        const point = (u: number, v: number): V => {
          const p = [...center] as [number, number, number];
          const i = ((axis + 1) % 3) as 0 | 1 | 2,
            j = ((axis + 2) % 3) as 0 | 1 | 2;
          p[axis] += (sign * size[axis]) / 2;
          p[i] += (u * size[i]) / 2;
          p[j] += (v * size[j]) / 2;
          return p;
        };
        const n: [number, number, number] = [0, 0, 0];
        n[axis] = sign;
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
export class Truck {
  readonly parts: Part[] = [];

  /** @param p - Canonical dimensions, finish and equipment. @param d - Resolved unit frame. @param seed - Deterministic plate serial. */
  constructor(
    readonly p: TruckParameters,
    readonly d: Unit,
    readonly seed = 75,
  ) {}
  /** @param paint - Requested module finish. @returns Independent trailer
   * livery without fragmenting the shared draws for steel and rubber. */
  finish(paint: Paint): Paint {
    return this.d.index > 0 && paint === "body"
      ? this.d.index === 1
        ? "trailer"
        : "second"
      : paint;
  }
  /** @param id - Stable path. @param type - Catalog type. @param paint - Sole finish.
   * @param at - Centre in unit space. @param size - Full dimensions.
   * @param last - Last representation that contains the part. */
  box(id: string, type: string, paint: Paint, at: V, size: V, last = 2) {
    this.add(
      id,
      type,
      at,
      [paint],
      (m) => {
        m.box(paint, at, size);
      },
      last,
    );
  }
  /** @param id - Stable hierarchical address. @param type - Registered type.
   * @param at - Absolute asset datum, converted to parent space by construction.
   * @param paints - Possible finishes on this instance. @param draw - Fabricator.
   * @param last - Last level with real surfaces. A group uses minus one. */
  add(id: string, type: string, at: V, paints: readonly Paint[], draw: (m: Pen) => void, last = 2) {
    this.parts.push({ id, type, at, paints, draw, last });
  }
}
