import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { local, type Stock, type V, type Lod } from "./stock";

/** Column basis in asset space. Keeping unit vectors separate avoids ever
 * normalising positions (which would discard the dimensions in metres). */
export type Basis = readonly [V, V, V];
export const axes: Basis = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
/** @param a - World point. @param b - Offset. @returns Translated point. */
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** @param a - Direction. @param k - Scalar. @returns Scaled direction. */
export const scale = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
/** @param a - Start. @param b - End. @param t - Affine fraction. */
export const mix = (a: V, b: V, t: number) => add(scale(a, 1 - t), scale(b, t));
/** @param a - First vector. @param b - Second vector. @returns Right-handed area vector. */
const cross = ([x, y, z]: V, [u, v, w]: V): V => [y * w - z * v, z * u - x * w, x * v - y * u];
/** @param a - Nonzero analytic direction. Fail rather than uploading NaN. */
function unit(a: V) {
  const m = Math.hypot(...a);
  if (m < 1e-10) throw Error("Zero-length furniture axis");
  return scale(a, 1 / m);
}
/** @param a - Base centre. @param b - Top centre. @returns An orthogonal
 * right-handed basis with +Y along a→b. For near-depth axes choose X as
 * the spare vector so the cross product remains well conditioned. */
export function along(a: V, b: V): Basis {
  const y = unit(add(b, scale(a, -1))),
    x = unit(cross(y, Math.abs(y[2]) < 0.9 ? axes[2] : axes[0]));
  return [x, y, cross(x, y)];
}
/** @param frame - Orthonormal columns. @param point - Local point or normal. */
export const rotate = ([x, y, z]: Basis, [a, b, c]: V): V =>
  add(add(scale(x, a), scale(y, b)), scale(z, c));
/** @param e - Pitch, yaw and roll in radians in that order; +pitch tilts a
 * backrest toward +Z. @returns Proper rotation; normals need no inverse scale. */
export function euler([x, y, z]: V): Basis {
  const sx = Math.sin(x),
    cx = Math.cos(x),
    sy = Math.sin(y),
    cy = Math.cos(y),
    sz = Math.sin(z),
    cz = Math.cos(z);
  return [
    [cy * cz, cy * sz, -sy],
    [sx * sy * cz - cx * sz, sx * sy * sz + cx * cz, sx * cy],
    [cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy],
  ];
}
/** One mutable builder per substrate/appearance, only for the requested LOD.
 * Per-component ranges below keep a hit on the third spindle distinguishable
 * from the fourth even when both use the same draw and palette entry. */
export class Batch {
  private readonly xyz: number[] = [];
  private readonly normals: number[] = [];
  private readonly indices: number[] = [];
  private readonly ranges: SurfaceRange[] = [];
  /** @param level - Requested geometric fidelity. */
  constructor(readonly level: Lod) {}
  /** @param id - Construction slot. @param emit - Exactly one leaf's surface. */
  part(id: string, emit: (batch: Batch) => void) {
    const firstIndex = this.indices.length;
    emit(this);
    this.ranges.push({ slot: local(id), firstIndex, indexCount: this.indices.length - firstIndex });
  }
  /** @param stock - Finish key. @returns Detached transferable buffers,
   * preferring short indices when the entire appearance fits in 16 bits. */
  seal(stock: Stock): GeometryBatch {
    return {
      id: local("batch." + stock),
      positions: Float32Array.from(this.xyz),
      normals: Float32Array.from(this.normals),
      indices:
        this.xyz.length / 3 > 65535
          ? Uint32Array.from(this.indices)
          : Uint16Array.from(this.indices),
      mapping: { kind: "triplanar", metresPerUnit: 0.24 },
      surfaces: this.ranges,
    };
  }
  /** @param pos - Asset-space vertex. @param normal - Outward unit direction. */
  private vertex(pos: V, normal: V) {
    const index = this.xyz.length / 3;
    this.xyz.push(...pos);
    this.normals.push(...normal);
    return index;
  }
  /** @param lower - Contiguous lower ring. @param upper - Next ring.
   * @param count - Shared number of stations. Rings advance from +X to +Z;
   * up × forward gives the outward winding at every station. */
  private wall(lower: number, upper: number, count: number) {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      this.indices.push(lower + i, upper + i, upper + j, lower + i, upper + j, lower + j);
    }
  }
  /** @param from - Vertex start of the end ring. @param n - Ring length.
   * @param at - Centre. @param axis - Outward normal. @param top - Reverse
   * winding on the top since X × Z points down. Duplicate rim vertices so
   * flat end grain cannot contaminate the radial normals. */
  private cap(from: number, n: number, at: V, axis: V, top: boolean) {
    const hub = this.vertex(at, axis);
    for (let i = 0; i < n; i++) {
      const k = (from + i) * 3;
      this.vertex([this.xyz[k] ?? 0, this.xyz[k + 1] ?? 0, this.xyz[k + 2] ?? 0], axis);
      const a = hub + 1 + i,
        b = hub + 1 + ((i + 1) % n);
      this.indices.push(hub, top ? b : a, top ? a : b);
    }
  }
  /** @param at - Panel centre. @param frame - Rotation columns.
   * @param size - Full dimensions. @param softness - Plan corner radius fraction. @param roundDepth - Vertical roll multiplier.
   * Eased edges add one extra pair of rings at mid and two at near. Far
   * panels retain 12 hard-faced triangles without rounded intermediate data. */
  panel(at: V, frame: Basis, size: V, softness: number, roundDepth = 1) {
    const [w, h, d] = scale(size, 0.5);
    if (this.level === 2 || softness === 0) {
      for (const [u, v, n] of [
        [1, 2, 0],
        [2, 0, 1],
        [0, 1, 2],
      ] as const)
        for (const sign of [-1, 1]) {
          const start = this.xyz.length / 3;
          for (const [x, y] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ] as const) {
            const p = add(
              scale(frame[n], (sign * size[n]) / 2),
              add(scale(frame[u], (sign * x * size[u]) / 2), scale(frame[v], (y * size[v]) / 2)),
            );
            this.vertex(add(at, p), scale(frame[n], sign));
          }
          this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
        }
      return;
    }
    // A narrow eased board and a full cushion both use an offset rounded
    // rectangle. Leave a flat patch in the middle of each side, even when the
    // user pushes rounding all the way up. Never shrink an edge to a point.
    const r = Math.min(w, d) * Math.min(0.86, softness);
    const e = Math.min(0.91 * r, h * Math.min(0.85, softness * 1.6) * roundDepth);
    const corners = this.level === 0 ? 3 : 1,
      n = 4 * (corners + 1);
    const angles = this.level === 0 ? [-1, -0.5, 0, 0, 0.5, 1] : [-1, 0, 0, 1];
    let previous = -1;
    for (let slice = 0; slice < angles.length; slice++) {
      const a = ((angles[slice] ?? 0) * Math.PI) / 2,
        ny = Math.sin(a),
        side = Math.cos(a);
      const y = (slice < angles.length / 2 ? -1 : 1) * (h - e) + ny * e,
        rr = r - e * (1 - side);
      const ring = this.xyz.length / 3;
      for (let corner = 0; corner < 4; corner++) {
        const cx = (corner === 1 || corner === 2 ? -1 : 1) * (w - r),
          cz = (corner >= 2 ? -1 : 1) * (d - r);
        for (let j = 0; j <= corners; j++) {
          const angle = ((corner + j / corners) * Math.PI) / 2,
            nx = Math.cos(angle),
            nz = Math.sin(angle);
          this.vertex(
            add(at, rotate(frame, [cx + rr * nx, y, cz + rr * nz])),
            rotate(frame, [side * nx, ny, side * nz]),
          );
        }
      }
      if (previous >= 0) this.wall(previous, ring, n);
      if (slice === 0 || slice === angles.length - 1) {
        const top = slice > 0;
        this.cap(ring, n, add(at, scale(frame[1], y)), scale(frame[1], top ? 1 : -1), top);
      }
      previous = ring;
    }
  }
  /** @param a - Start datum. @param b - End datum. @param frame - Ring axes.
   * @param radii - Base radius in local X and Z. @param taper - Tip-to-base
   * ratio. @param bead - Lathe relief. @param wide - More samples for seats/tops.
   * The meridian stores normalised length and relief. Stations around 12%
   * and 82% define two structural beads with a waist between, not extra meshes.
   * Splayed posts deliberately keep horizontal feet: the axial shear must
   * therefore enter the normals rather than rotating the support plane. */
  lathe(
    a: V,
    b: V,
    frame: Basis,
    radii: readonly [number, number],
    taper: number,
    bead: number,
    wide: boolean,
  ) {
    const n = wide ? ([32, 16, 8] as const)[this.level] : ([12, 8, 4] as const)[this.level];
    const stops: readonly (readonly [number, number])[] =
      bead > 0 && this.level === 0
        ? [
            [0, 0],
            [0.07, 0],
            [0.12, 0.28],
            [0.18, -0.08],
            [0.35, -0.16],
            [0.68, 0.08],
            [0.76, -0.13],
            [0.82, 0.32],
            [0.88, 0],
            [1, 0],
          ]
        : bead > 0 && this.level === 1
          ? [
              [0, 0],
              [0.32, -0.1],
              [0.82, 0.22],
              [1, 0],
            ]
          : [
              [0, 0],
              [1, 0],
            ];
    const offset = add(b, scale(a, -1)),
      [rx, rz] = radii;
    const size = ([t, relief]: readonly [number, number]) => 1 + (taper - 1) * t + bead * relief;
    let previous = -1;
    stops.forEach((station, k) => {
      const at = mix(a, b, station[0]),
        rad = size(station);
      const left = stops[k - 1] ?? station,
        right = stops[k + 1] ?? station;
      const slope = (size(right) - size(left)) / (right[0] - left[0]);
      const ring = this.xyz.length / 3;
      for (let i = 0; i < n; i++) {
        const angle = (2 * Math.PI * i) / n,
          x = Math.cos(angle),
          z = Math.sin(angle);
        const radius = rotate(frame, [rx * x, 0, rz * z]),
          tangent = rotate(frame, [-rx * z, 0, rz * x]);
        // On squat turned feet a narrow bead can reverse the meridian slope
        // in less than one radius. A length-weighted secant then points into
        // the adjacent face. At an actual reversal bisect *unit normals*,
        // which is invariant to spacing and lies in both front hemispheres.
        const prev = (rad - size(left)) / (station[0] - left[0] || 1);
        const next = (size(right) - rad) / (right[0] - station[0] || 1);
        const normal = (gradient: number) =>
          unit(cross(add(offset, scale(radius, gradient)), tangent));
        const outward =
          prev * next < 0 &&
          Math.max(rx, rz) * Math.max(Math.abs(prev), Math.abs(next)) > Math.hypot(...offset)
            ? unit(add(normal(prev), normal(next)))
            : normal(slope);
        this.vertex(add(at, scale(radius, rad)), outward);
      }
      if (previous >= 0) this.wall(previous, ring, n);
      if (k === 0 || k === stops.length - 1)
        this.cap(ring, n, at, scale(frame[1], k === 0 ? -1 : 1), k > 0);
      previous = ring;
    });
  }
}
