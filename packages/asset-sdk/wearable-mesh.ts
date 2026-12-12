import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh } from "./gallery";

/** Bind-space metres, right handed, +Y up. */
export type WearablePoint = readonly [number, number, number];

/** A horizontal section in a loft's local frame: elevation, positive X/Z
 * half-extents and optional X/Z centre shifts. No duplicate pole vertices. */
export type WearableRing = readonly [number, number, number, number?, number?];

/** One named display finish. Identity is per build, never shared mutable state. */
export type WearableFinish = Pick<
  GalleryMesh,
  | "material"
  | "color"
  | "metallic"
  | "roughness"
  | "detail"
  | "opacity"
  | "clearFinish"
  | "weathering"
  | "weatheringScale"
  | "emission"
>;

/** @param rgb - An admitted packed sRGB8 value, not a linear light factor.
 * @returns Display channels, preserving black as a legitimate choice. */
export function wearableColor(rgb: number): WearablePoint {
  if (!Number.isInteger(rgb) || rgb < 0 || rgb > 0xffffff) throw RangeError("Invalid wearable dye");
  return [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255];
}

/**
 * @param meshes - Selected region draws in the binder's common metre frame.
 * @returns Tight indexed bounds, centre and full extents. Source draws may
 * share a vertex pool with uncovered parts; never include unreferenced points.
 */
export function wearableBounds(meshes: readonly GalleryMesh[]) {
  let left = Infinity,
    right = -Infinity,
    bottom = Infinity,
    top = -Infinity,
    back = Infinity,
    front = -Infinity;
  for (const { positions, indices } of meshes) {
    for (const i of indices) {
      const x = positions[3 * i] ?? NaN,
        y = positions[3 * i + 1] ?? NaN,
        z = positions[3 * i + 2] ?? NaN;
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
      back = Math.min(back, z);
      front = Math.max(front, z);
    }
  }
  const width = right - left,
    height = top - bottom,
    depth = front - back;
  if (!Number.isFinite(width + height + depth))
    throw RangeError("Empty or invalid wearable region");
  return {
    left,
    right,
    bottom,
    top,
    back,
    front,
    width,
    height,
    depth,
    x: (left + right) / 2,
    y: (bottom + top) / 2,
    z: (back + front) / 2,
  };
}

/** One CPU-side batch for several rigid accessories with the same finish,
 * possibly attached to different joints. Discard after materialization. */
interface Batch {
  /** Flattened bind points. */ readonly points: number[];
  /** Outward, CCW index stream. */ readonly faces: number[];
  /** One rigid joint per point, expanded into four lanes on transfer. */ readonly joints: number[];
  /** Semantic partition emitted at construction, before any batching. */
  readonly surfaces: NonNullable<GalleryMesh["surfaces"]>[number][];
}

/** @param v - Axis sample on the unit circle. @param power - 1 for ellipse,
 * smaller for rounded rectangles. @returns Signed superellipse coordinate.
 * Exact quadrant zeros avoid pseudo-bevels from fractional powers of sin(π). */
function lobe(v: number, power: number): number {
  return Math.abs(v) < 1e-12 ? 0 : Math.sign(v) * Math.pow(Math.abs(v), power);
}

/** @param points - Final quantized positions. @param faces - CCW triples.
 * @returns Unit, area-weighted normal field. Work in Float64 while summing
 * adjacent faces, then quantize once. Inspect the actual Float32 geometry:
 * an extreme sub-pixel detail that collapses is not a valid optical surface. */
function normalsFor(points: Float32Array, faces: number[]): Float32Array {
  const vectors = new Float64Array(points.length);
  for (let i = 0; i < faces.length; i += 3) {
    const a = 3 * (faces[i] ?? NaN),
      b = 3 * (faces[i + 1] ?? NaN),
      c = 3 * (faces[i + 2] ?? NaN);
    const dx = (points[b] ?? NaN) - (points[a] ?? NaN),
      dy = (points[b + 1] ?? NaN) - (points[a + 1] ?? NaN),
      dz = (points[b + 2] ?? NaN) - (points[a + 2] ?? NaN),
      ex = (points[c] ?? NaN) - (points[a] ?? NaN),
      ey = (points[c + 1] ?? NaN) - (points[a + 1] ?? NaN),
      ez = (points[c + 2] ?? NaN) - (points[a + 2] ?? NaN);
    const nx = dy * ez - dz * ey,
      ny = dz * ex - dx * ez,
      nz = dx * ey - dy * ex;
    if (!(nx * nx + ny * ny + nz * nz > 0)) throw RangeError("Collapsed wearable face");
    for (const j of [a, b, c]) {
      vectors[j] = (vectors[j] ?? 0) + nx;
      vectors[j + 1] = (vectors[j + 1] ?? 0) + ny;
      vectors[j + 2] = (vectors[j + 2] ?? 0) + nz;
    }
  }
  const unit = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 3) {
    const nx = vectors[i] ?? NaN,
      ny = vectors[i + 1] ?? NaN,
      nz = vectors[i + 2] ?? NaN;
    const length = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(length) || length === 0) throw RangeError("Invalid wearable normal");
    unit[i] = nx / length;
    unit[i + 1] = ny / length;
    unit[i + 2] = nz / length;
  }
  return unit;
}

/** Small, stateless-per-job rigid trim writer. Materials, semantics, shape
 * and coverage belong to the supplying pack; this utility only tessellates. */
export class WearableMesh {
  private readonly batches = new Map<WearableFinish, Batch>();
  private readonly parts = new Set<string>();
  /** Polygon side count, so fitted patterns can allow for the chord sagitta at this LOD. */
  readonly steps: number;

  /** @param level - Active representation. Coarse meshes still sample each
   * principal axis, so dimensions and attachment planes do not drift. */
  constructor(readonly level: number) {
    if (![0, 1, 2].includes(level)) throw RangeError("Invalid wearable LOD");
    this.steps = level === 0 ? 24 : level === 1 ? 16 : 8;
  }

  /**
   * @param part - Unique, stable semantic ID local to this item.
   * @param finish - Reuse one object per material to share a single draw.
   * @param joint - Resolved index in the actual body's palette.
   * @param at - Local origin of the sections, in absolute bind metres.
   * @param rings - Ordered convex sections, bottom to top.
   * @param power - Unit-circle exponent. Use 1 for round, 0.35 for broad panels.
   * @param turns - Optional XYZ Euler rotations in radians, applied in that order.
   * @param closure - Closed by default. An open sleeve has only its lateral surface;
   * neither end is a disk through the limb. This option does not imply collision volume.
   * @returns Nothing. Closed shapes keep the original separate hard cap rims.
   */
  loft(
    part: string,
    finish: WearableFinish,
    joint: number,
    at: WearablePoint,
    rings: readonly WearableRing[],
    power = 1,
    turns: WearablePoint = [0, 0, 0],
    closure: "closed" | "open" = "closed",
  ): void {
    const slot = parseLocalId(part, "/equipment/part");
    if (
      !["closed", "open"].includes(closure) ||
      this.parts.has(part) ||
      !Number.isSafeInteger(joint) ||
      joint < 0 ||
      !(power >= 0.1 && power <= 1) ||
      rings.length < 2 ||
      rings.length > 64 ||
      !at.every(Number.isFinite) ||
      !turns.every(Number.isFinite)
    )
      throw RangeError("Invalid wearable loft " + part);
    let previous = -Infinity;
    for (const ring of rings) {
      if (!(ring[0] > previous && ring[1] > 0 && ring[2] > 0) || !ring.every(Number.isFinite))
        throw RangeError("Invalid wearable section " + part);
      previous = ring[0];
    }
    this.parts.add(part);
    const batch: Batch = this.batches.get(finish) ?? {
      points: [],
      faces: [],
      joints: [],
      surfaces: [],
    };
    this.batches.set(finish, batch);
    const { points, faces, joints, surfaces } = batch;
    const firstIndex = faces.length,
      start = points.length / 3,
      n = this.steps;
    const [pitch, yaw, roll] = turns;
    const cx = Math.cos(pitch),
      sx = Math.sin(pitch),
      cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cz = Math.cos(roll),
      sz = Math.sin(roll);
    // Compose rotations in local space BEFORE translating, so a fitting
    // adjustment rotates the accessory rather than orbiting the avatar.
    const point = (x: number, y: number, z: number) => {
      const b = cy * x + sy * (sx * y + cx * z),
        c = cx * y - sx * z;
      points.push(
        at[0] + cz * b - sz * c,
        at[1] + sz * b + cz * c,
        at[2] + cy * (sx * y + cx * z) - sy * x,
      );
      joints.push(joint);
    };
    for (const [y, rx, rz, dx = 0, dz = 0] of rings) {
      for (let i = 0; i < n; i++) {
        const angle = (2 * Math.PI * i) / n;
        point(dx + rx * lobe(Math.sin(angle), power), y, dz + rz * lobe(Math.cos(angle), power));
      }
    }
    // The parameterization advances toward +X at the front, so tangent
    // cross upward is +Z. The seam shares the first sample rather than
    // duplicating it, keeping smooth normals continuous around the loop.
    for (let row = 0; row < rings.length - 1; row++) {
      const base = start + row * n;
      for (let i = 0; i < n; i++) {
        const a = base + i,
          b = base + ((i + 1) % n);
        faces.push(a, b, a + n, b, b + n, a + n);
      }
    }
    for (const end of closure === "closed" ? [0, rings.length - 1] : []) {
      const ring = rings[end];
      if (!ring) throw RangeError("Missing cap section");
      const centre = points.length / 3;
      point(ring[3] ?? 0, ring[0], ring[4] ?? 0);
      const rim = 3 * (start + n * end);
      points.push(...points.slice(rim, rim + 3 * n));
      for (let i = 0; i < n; i++) {
        joints.push(joint);
        const a = centre + 1 + i,
          b = centre + 1 + ((i + 1) % n);
        if (end === 0) faces.push(centre, b, a);
        else faces.push(centre, a, b);
      }
    }
    surfaces.push({ slot, part, firstIndex, indexCount: faces.length - firstIndex });
  }

  /** @param part - Local semantic ID. @param finish - Shared surface finish.
   * @param joint - Resolved palette index. @param at - Bind centre in metres.
   * @param size - Full dimensions in metres. @param power - Section shape.
   * @param turns - Local XYZ rotations in radians. @returns Nothing.
   * A short chamfer catches light at the top and bottom at close range;
   * cap endpoints use the same physical planes at every LOD. */
  panel(
    part: string,
    finish: WearableFinish,
    joint: number,
    at: WearablePoint,
    size: WearablePoint,
    power = 0.35,
    turns?: WearablePoint,
  ): void {
    const a = size[0] / 2,
      b = size[1] / 2,
      c = size[2] / 2;
    const bevel = Math.min(a, b, c) * 0.28;
    const rows: WearableRing[] =
      this.level === 2
        ? [
            [-b, a, c],
            [b, a, c],
          ]
        : [
            [-b, a - bevel, c - bevel],
            [-b + bevel, a, c],
            [b - bevel, a, c],
            [b, a - bevel, c - bevel],
          ];
    this.loft(part, finish, joint, at, rows, power, turns);
  }

  /** @returns New transferable buffers for the requested level. CCW area normals
   * retain the cap seams. Only finish batches are
   * draws; each labelled part still has its exact contiguous hit interval. */
  build(): GalleryMesh[] {
    const draws: GalleryMesh[] = [];
    for (const [finish, { points, faces, joints, surfaces }] of this.batches) {
      const indices = new Float32Array(4 * joints.length),
        weights = new Float32Array(4 * joints.length);
      for (const [i, index] of joints.entries()) {
        indices[4 * i] = index;
        weights[4 * i] = 1;
      }
      const first = surfaces[0];
      if (!first) throw RangeError("Empty wearable batch");
      const positions = new Float32Array(points);
      draws.push({
        ...finish,
        part: surfaces.length === 1 ? first.part : "batch." + first.part,
        positions,
        normals: normalsFor(positions, faces),
        indices: joints.length > 65535 ? new Uint32Array(faces) : new Uint16Array(faces),
        skin: { indices, weights, morphs: [] },
        surfaces: surfaces.slice(),
      });
    }
    return draws;
  }
}
