import { GallerySurfaceMapBudget, type GalleryMesh, type GalleryModel } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { CosmosVec3 } from "../geometry";
import { radians, zero } from "./placement";
import type { SpacePlacement } from "./placement";

/** Count all typed streams, including linear colour and optional optical flow. */
export class SceneBudget {
  bytes = 0;
  draws = 0;
  triangles = 0;
  surfaces = 0;
  readonly #textures = new GallerySurfaceMapBudget();

  /** Stop at each provider boundary, before allocating any transformed buffers. */
  measure(model: GalleryModel, sky: boolean): number {
    if (model.rig || !model.meshes.length) throw new TypeError("Expected static space geometry");
    let outerSquared = 0;
    for (const mesh of model.meshes) {
      const { positions: p, normals, colors, flow, indices: t, surfaces } = mesh;
      this.draws++;
      this.bytes +=
        p.byteLength +
        t.byteLength +
        (normals?.byteLength ?? 0) +
        (colors?.byteLength ?? 0) +
        (flow?.byteLength ?? 0) +
        this.#textures.bytes(mesh.surfaceMap, p.length / 3);
      this.triangles += t.length / 3;
      this.surfaces += surfaces?.length ?? 0;
      if (
        this.triangles > 350_000 ||
        this.bytes > 64 * 1024 * 1024 ||
        this.draws > 4096 ||
        this.surfaces > 262_144
      )
        throw new RangeError("Space scene budget exceeded; lower detail or split into local views");
      const count = p.length / 3;
      if (
        mesh.skin ||
        (!sky && mesh.background) ||
        !count ||
        !Number.isInteger(count) ||
        !t.length ||
        t.length % 3 ||
        (normals && normals.length !== p.length) ||
        (colors && colors.length !== 4 * count) ||
        (flow && flow.length !== 2 * count) ||
        !p.every(Number.isFinite) ||
        normals?.some((x) => !Number.isFinite(x)) ||
        colors?.some((x) => !Number.isFinite(x)) ||
        flow?.some((x) => !Number.isFinite(x))
      )
        throw new TypeError("Invalid space mesh: " + mesh.part);
      for (const index of t)
        if (index >= count) throw new RangeError("Invalid space triangle: " + mesh.part);
      if (surfaces) {
        let next = 0;
        for (const range of surfaces) {
          if (range.firstIndex !== next || range.indexCount <= 0 || range.indexCount % 3)
            throw new RangeError("Invalid space surface range: " + mesh.part);
          next += range.indexCount;
        }
        if (next !== t.length)
          throw new RangeError("Incomplete space surface ranges: " + mesh.part);
      }
      // Use vertices, not a provider's nominal radius, for rings, haze and other extensions.
      for (let i = 0; i < p.length; i += 3) {
        const x = p[i] ?? 0,
          y = p[i + 1] ?? 0,
          z = p[i + 2] ?? 0;
        outerSquared = Math.max(outerSquared, x * x + y * y + z * z);
      }
    }
    if (!outerSquared) throw new RangeError("Zero-radius space geometry");
    return Math.sqrt(outerSquared);
  }
}

/** Build Rz·Ry·Rx once (degrees, right-handed). Uniform positive scale preserves CCW. */
function rotating(angles: CosmosVec3) {
  const [x, y, z] = angles;
  const cx = Math.cos(x * radians),
    sx = Math.sin(x * radians);
  const cy = Math.cos(y * radians),
    sy = Math.sin(y * radians);
  const cz = Math.cos(z * radians),
    sz = Math.sin(z * radians);
  return function transform(src: Float32Array, scale: number, center: CosmosVec3): Float32Array {
    const dst = new Float32Array(src.length);
    for (let i = 0; i < src.length; i += 3) {
      const a = src[i] ?? 0,
        b = src[i + 1] ?? 0,
        c = src[i + 2] ?? 0;
      const by = b * cx - c * sx,
        bz = b * sx + c * cx;
      const ax = a * cy + bz * sy,
        az = bz * cy - a * sy;
      dst[i] = center[0] + scale * (ax * cz - by * sz);
      dst[i + 1] = center[1] + scale * (ax * sz + by * cz);
      dst[i + 2] = center[2] + scale * az;
    }
    if (!dst.every(Number.isFinite)) throw new RangeError("Space transform overflow");
    return dst;
  };
}

/** Namespace actual face owners and slots, not just batch names. Never mutate child buffers. */
export function placeMeshes(
  model: GalleryModel,
  primaryRadius: number,
  placement?: SpacePlacement,
): readonly GalleryMesh[] {
  const id = placement?.id ?? "backdrop";
  const prefix = id + ".";
  const transform = rotating(placement?.rotationDeg ?? zero);
  return model.meshes.map(
    (mesh): GalleryMesh => ({
      ...mesh,
      part: prefix + mesh.part,
      ...(mesh.surfaces
        ? {
            surfaces: mesh.surfaces.map((s) => ({
              ...s,
              part: prefix + s.part,
              slot: parseLocalId(prefix + s.slot, id + ".slot"),
            })),
          }
        : {}),
      ...(placement
        ? {
            positions: transform(
              mesh.positions,
              placement.displayRadius / primaryRadius,
              placement.displayCenter,
            ),
            // Uniform scaling drops out of the normalized inverse transpose.
            ...(mesh.normals ? { normals: transform(mesh.normals, 1, zero) } : {}),
          }
        : { background: true, unlit: true }),
    }),
  );
}
