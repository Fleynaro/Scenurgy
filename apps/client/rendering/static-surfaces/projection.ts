import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId, Vec3, QualifiedSymbol } from "@scenurgy/contracts";
import type { AssetConstruction, GeometryBatch } from "@scenurgy/asset-sdk";
import { constructionReviewSlots } from "../material-batches";

/** Display palettes only, never an installed appearance or a material identifier. */
export const studySlots = Object.freeze([...constructionReviewSlots, "rock"] as const);
export type SurfaceStudy = (typeof studySlots)[number];

/** CPU-side render data only; an accepted collision mesh or World write grant is never inferred. */
export interface StaticSurface {
  /** Stable per-instance identity in this finite viewport, not a case selector. */
  readonly id: string;
  readonly frame: DurableId;
  /** SDK right-handed metres and outward counterclockwise triangle indices, without remeshing. */
  readonly geometry: Pick<GeometryBatch, "positions" | "normals" | "indices"> &
    Partial<Pick<GeometryBatch, "surfaces">>;
  /** Optional checked catalog bindings for the exact triangle partition supplied with the geometry. */
  readonly construction?: Pick<AssetConstruction, "parts" | "slots">;
  /** Frame-space location of the geometry's local zero, in metres. Omit for frame-local vertices. */
  readonly originMetres?: Vec3;
  /** Explicit display-only matte RGB channels in [0, 1]. The default is a neutral inspection swatch. */
  readonly tint?: Vec3;
  /** Opt-in metric detail on a review tint. Must not override an actual bound surface. */
  readonly study?: SurfaceStudy;
  /** Exact single-finish binding from a checked asset. Never combine it with a review tint. */
  readonly appearance?: QualifiedSymbol;
}

/** Single bounded frame supplied by a host that has already checked construction and World acceptance. */
export interface StaticSurfaceScene {
  readonly frame: DurableId;
  readonly surfaces: readonly StaticSurface[];
}

/** Counts and bounds of the actual render projection; no claims about occupancy, contact or traversal. */
export interface StaticSurfaceReport {
  readonly frame: DurableId;
  readonly surfaces: number;
  readonly vertices: number;
  readonly triangles: number;
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 };
}

const axes = [0, 1, 2] as const;
const budget = { surfaces: 32, vertices: 131072, triangles: 196608, bytes: 8 * 1024 * 1024 };
export const frameLimitMetres = 16384;
export const zero: Vec3 = Object.freeze([0, 0, 0]);
export const neutral: Vec3 = Object.freeze([0.63, 0.57, 0.48]);

/** @param value - Three metric or color components. @param min - Inclusive lower limit.
 * @param max - Inclusive upper limit. @returns Whether all three actual components are finite and in range. */
export function vectorIn(value: unknown, min: number, max: number): boolean {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    axes.every((axis) => {
      const component: unknown = value[axis];
      return (
        typeof component === "number" &&
        Number.isFinite(component) &&
        component >= min &&
        component <= max
      );
    })
  );
}

/** Preflight before allocating any WebGL resource. This rejects malformed/index-expanding inputs,
 * not physically unsound worlds; the independent host owns semantic and construction checks.
 * @param input - Pinned, immutable, already verified CPU geometry and explicit local origins.
 * @returns Aggregate bounded counts and frame-space extents measured from the referenced triangle vertices. */
export function measureStaticSurfaces(input: StaticSurfaceScene): StaticSurfaceReport {
  parseDurableId(input.frame, "/render/frame");
  if (input.surfaces.length < 1 || input.surfaces.length > budget.surfaces)
    throw new RangeError("Static surface count");
  const ids = new Set<string>(),
    buffers = new Set<ArrayBuffer>();
  let bytes = 0,
    vertices = 0,
    triangles = 0;
  for (const surface of input.surfaces) {
    const origin = surface.originMetres ?? zero,
      tint = surface.tint ?? neutral;
    if (
      surface.frame !== input.frame ||
      !surface.id ||
      surface.id.length > 192 ||
      ids.has(surface.id)
    )
      throw new RangeError("Invalid framed surface identity");
    ids.add(surface.id);
    if (surface.appearance !== undefined && surface.tint !== undefined)
      throw new RangeError("Conflicting surface appearance");
    if (
      surface.study !== undefined &&
      (!studySlots.includes(surface.study) ||
        surface.tint === undefined ||
        surface.appearance !== undefined ||
        surface.construction !== undefined)
    )
      throw new RangeError("Invalid inspection finish study");
    if (!vectorIn(origin, -frameLimitMetres, frameLimitMetres) || !vectorIn(tint, 0, 1))
      throw new RangeError("Invalid surface transform or tint");
    const { positions, normals, indices } = surface.geometry;
    if (
      !(positions instanceof Float32Array) ||
      !(normals instanceof Float32Array) ||
      !(indices instanceof Uint16Array || indices instanceof Uint32Array) ||
      positions.length === 0 ||
      positions.length % 3 !== 0 ||
      normals.length !== positions.length ||
      indices.length === 0 ||
      indices.length % 3 !== 0
    )
      throw new RangeError("Invalid static surface buffers");
    vertices += positions.length / 3;
    triangles += indices.length / 3;
    for (const array of [positions, normals, indices]) {
      if (!(array.buffer instanceof ArrayBuffer))
        throw new RangeError("Static surface requires owned buffers");
      if (!buffers.has(array.buffer)) {
        buffers.add(array.buffer);
        bytes += array.buffer.byteLength;
      }
    }
    if (vertices > budget.vertices || triangles > budget.triangles || bytes > budget.bytes)
      throw new RangeError("Static surface upload budget");
  }
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const surface of input.surfaces) {
    const { positions, normals, indices } = surface.geometry,
      origin = surface.originMetres ?? zero;
    for (let i = 0; i < positions.length; i += 3) {
      const normalSquared =
        (normals[i] ?? NaN) ** 2 + (normals[i + 1] ?? NaN) ** 2 + (normals[i + 2] ?? NaN) ** 2;
      if (!Number.isFinite(normalSquared) || Math.abs(normalSquared - 1) > 0.002)
        throw new RangeError("Invalid static surface normal");
      for (const axis of axes) {
        const v = positions[i + axis] ?? NaN;
        if (
          !Number.isFinite(v) ||
          Math.abs(v) > frameLimitMetres ||
          Math.abs(origin[axis] + v) > frameLimitMetres
        )
          throw new RangeError("Static surface requires frame rebasing");
      }
    }
    for (const index of indices) {
      if (index >= positions.length / 3)
        throw new RangeError("Static surface index outside vertices");
      // Orphan vertices must not inflate the camera fit or the published display-space bounds.
      for (const axis of axes) {
        const v = (positions[index * 3 + axis] ?? NaN) + origin[axis];
        min[axis] = Math.min(min[axis], v);
        max[axis] = Math.max(max[axis], v);
      }
    }
  }
  return Object.freeze({
    frame: input.frame,
    surfaces: input.surfaces.length,
    vertices,
    triangles,
    bounds: Object.freeze({ min: Object.freeze(min), max: Object.freeze(max) }),
  });
}
