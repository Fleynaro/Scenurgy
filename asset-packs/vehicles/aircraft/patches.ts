import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import type { ProviderBudget } from "@scenurgy/asset-sdk";
import type { Paint } from "./surface";
export type { Paint } from "./surface";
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

  /** @param level - Near (0), medium (1) or distant (2).
   * @param geometryQuality - Author-selected sampling profile inside that level. */
  constructor(
    readonly level: number,
    readonly geometryQuality: GalleryGeometryQuality = "standard",
  ) {}
  /** @param parts - Ordered components. @param signal - Host abort fence.
   * @param budget - Host lease. @returns Exactly sized buffers or no buffers
   * if the dry pass proves the lease insufficient. Only one LOD is sampled. */
  render(
    parts: readonly Part[],
    signal?: AbortSignal,
    budget?: ProviderBudget,
  ): GeometryBatch[] | undefined {
    for (let pass = 0; pass < 2; pass++) {
      for (const part of parts) {
        if (part.last < this.level) continue;
        signal?.throwIfAborted();
        this.owner = part.id;
        part.draw(this);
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
    const { positions, normals } = s.batch;
    const normal = cross(sub(b, d ?? a), sub(c, a));
    const forward = dot(normal, outward) >= 0;
    const flat = unit(normal, forward ? 1 : -1);
    for (let i = first; i < s.vertices; i++) {
      const v = i === first ? a : i === first + 1 ? b : i === first + 2 ? c : (d ?? a);
      positions.set(v, i * 3);
      normals.set(smooth ? unit(smooth(v)) : flat, i * 3);
    }

    this.triangle(s.batch, off, first, first + 1, first + 2);
    if (d) this.triangle(s.batch, off + 3, first, first + 2, first + 3);
  }
  /** @param batch - Allocated stream. @param offset - First output index.
   * @param a - First vertex. @param b - Second vertex. @param c - Third vertex.
   * Reflection of a half-wing reverses its local parameterization. Choose
   * winding per triangle against the sum of the intended corner normals,
   * i.e. three times the unnormalized interpolated normal at the centroid.
   * Use the actual transport precision here, including at thin trailing edges. */
  private triangle(batch: GeometryBatch, offset: number, a: number, b: number, c: number) {
    const { positions, normals, indices } = batch;
    const i = 3 * a,
      j = 3 * b,
      k = 3 * c;
    const ux = Number(positions[j]) - Number(positions[i]),
      uy = Number(positions[j + 1]) - Number(positions[i + 1]),
      uz = Number(positions[j + 2]) - Number(positions[i + 2]);
    const vx = Number(positions[k]) - Number(positions[i]),
      vy = Number(positions[k + 1]) - Number(positions[i + 1]),
      vz = Number(positions[k + 2]) - Number(positions[i + 2]);
    const alignment =
      (uy * vz - uz * vy) * (Number(normals[i]) + Number(normals[j]) + Number(normals[k])) +
      (uz * vx - ux * vz) *
        (Number(normals[i + 1]) + Number(normals[j + 1]) + Number(normals[k + 1])) +
      (ux * vy - uy * vx) *
        (Number(normals[i + 2]) + Number(normals[j + 2]) + Number(normals[k + 2]));
    if (!Number.isFinite(alignment) || alignment === 0)
      throw Error(
        "Singular aircraft surface: " + this.owner + " / " + batch.id + " at " + String(offset),
      );
    indices[offset] = a;
    indices[offset + 1] = alignment > 0 ? b : c;
    indices[offset + 2] = alignment > 0 ? c : b;
  }
  /** @param paint - Common finish of this patch. @param nu - Strips along u.
   * @param nv - Strips along v. @param pos - Position over the closed unit square.
   * @param out - Exterior half-space hint, independent of mirror sign.
   * @param smooth - False for folded stock with a crease at every strip.
   * Share the (nu+1)(nv+1) corners inside a smooth patch rather than
   * writing four vertices per cell. At a true crease callers begin a new
   * patch, so an inlet lip cannot inadvertently round over into the fan. */
  grid(
    paint: Paint,
    nu: number,
    nv: number,
    pos: (u: number, v: number) => V,
    out: (u: number, v: number) => V,
    smooth = true,
  ) {
    if (!smooth) {
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          this.face(
            paint,
            out((i + 0.5) / nu, (j + 0.5) / nv),
            pos(i / nu, j / nv),
            pos((i + 1) / nu, j / nv),
            pos((i + 1) / nu, (j + 1) / nv),
            pos(i / nu, (j + 1) / nv),
          );
        }
      return;
    }
    let stream = this.streams.get(paint);
    if (!stream) {
      stream = new Stream(paint);
      this.streams.set(paint, stream);
    }
    const first = stream.vertices,
      stride = nv + 1,
      b = stream.batch;
    let cursor = stream.indices;
    if (b) stream.select(this.owner);
    stream.vertices += (nu + 1) * stride;
    stream.indices += nu * nv * 6;
    if (!b) return;
    // Differentiate before quantization. A small fraction of a cell gives
    // the same tangent on opposite sides of a seam regardless of LOD. Clamp
    // each end independently so a square root at the leading edge stays real.
    const du = 0.001 / nu,
      dv = 0.001 / nv;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const u = i / nu,
          v = j / nv,
          index = first + i * stride + j;
        const tu = sub(pos(Math.min(1, u + du), v), pos(Math.max(0, u - du), v));
        const tv = sub(pos(u, Math.min(1, v + dv)), pos(u, Math.max(0, v - dv)));
        const n = cross(tu, tv),
          hint = out(u, v);
        b.positions.set(pos(u, v), 3 * index);
        // A vanishing differential at an eased endpoint may still bound a
        // nondegenerate cell. In that case the supplied exterior is its limit.
        b.normals.set(
          dot(n, n) < 1e-36 ? unit(hint) : unit(n, dot(n, hint) < 0 ? -1 : 1),
          3 * index,
        );
        if (i && j) {
          const start = index - stride - 1;
          this.triangle(b, cursor, start, index - 1, index);
          this.triangle(b, cursor + 3, start, index, start + 1);
          cursor += 6;
        }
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
      // Project away the axial coordinate for a smooth barrel while keeping
      // the caps flat. Both ends consequently agree at the closure seam.
      this.face(paint, sub(p, a), l, r, q, p, (v) => sub(v, v === r || v === q ? b : a));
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
  /** Stable ancestry path, independent of LOD. */
  readonly id: string;
  /** Unqualified catalog component type. */ readonly type: string;
  /** Assembly-space datum, metres. */ readonly at: V;
  /** Every permitted surface on this part. */ readonly paints: readonly Paint[];
  /** Pure emitter reused in the sizing and allocation passes. */ readonly draw: (m: Pen) => void;
  /** Last visible level. A grouping datum uses -1. */ readonly last: number;
}
