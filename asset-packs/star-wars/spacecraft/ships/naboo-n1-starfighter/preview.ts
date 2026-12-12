import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { coatKey } from "./identity";
import type { Finish } from "./identity";
import { geometry } from "./geometry";
import type { N1Level } from "./geometry";
import { decodeNabooN1Parameters, finishes } from "./parameters";
import type { NabooN1Controls } from "./parameters";

/** @param lod - 0 near, 1 medium, 2 distant. @param overrides - Sparse geometry and finish patch.
 * @returns A fresh set of the very same indexed batches as the worker provider.
 * A hangar composing multiple assets can use the synchronous path without
 * creating an independent World or nested scheduler per parked model. */
export function buildNabooN1(
  lod: N1Level = 0,
  overrides: Partial<NabooN1Controls> = {},
): GalleryModel {
  if (![0, 1, 2].includes(lod)) throw new RangeError("Unsupported N-1 detail level");
  const p = decodeNabooN1Parameters(overrides),
    palette = finishes(p);
  const meshes = geometry(p, lod).map(
    ({ positions, normals, indices, surfaces, colors, id }): GalleryMesh => {
      const paint = id as string as Finish;
      const { rgb, ...pbr } = palette[paint];
      const labels = surfaces.map((range) => ({
        ...range,
        part: range.slot.slice(0, -".skin".length),
      }));
      return {
        part: labels.length === 1 ? (labels[0]?.part ?? "hull") : "hull",
        material: coatKey(paint),
        color: [((rgb >>> 16) & 255) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
        positions,
        normals,
        indices,
        ...pbr,
        ...(colors ? { colors } : {}),
        surfaces: labels,
      };
    },
  );
  return {
    meshes,
    facts: { LOD: lod, Length: p.length, Span: ((p.length / 11) * 7.9 * p.span) / 100 },
  };
}

/** A named occurrence with absolute position in metres and yaw in radians.
 * Positive yaw turns +Z (nose) toward +X. */
export interface NabooN1Placement {
  /** Prefix for positional ownership of picks in the parent level. */ readonly id: string;
  /** Local belly datum of this occurrence. */ readonly at: Vec3;
  /** Yaw about the up axis in radians. */ readonly yaw: number;
}
/** @param meshes - Parent draw list. @param lod - Requested child resolution.
 * @param placement - Named pose in the parent frame. @param overrides - Sparse assignment patch.
 * No buffers are shared between instances. Translation affects positions only;
 * the proper Y rotation keeps normals unit length and preserves winding. */
export function placeNabooN1(
  meshes: GalleryMesh[],
  lod: N1Level,
  placement: NabooN1Placement,
  overrides: Partial<NabooN1Controls> = {},
): void {
  const { id, at, yaw } = placement;
  if (!id.trim() || !Number.isFinite(yaw) || !at.every(Number.isFinite))
    throw new RangeError("Invalid N-1 pose");
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  /** @param a - One fresh packed stream. @param shift - Parent origin for points, zero for normals. */
  function transform(a: Float32Array, shift: Vec3) {
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i] ?? 0,
        y = a[i + 1] ?? 0,
        z = a[i + 2] ?? 0;
      a[i] = shift[0] + c * x + s * z;
      a[i + 1] = shift[1] + y;
      a[i + 2] = shift[2] - s * x + c * z;
    }
  }
  // Resolve all local keys before appending: even an overlong prefix must leave the parent untouched.
  const admitted: GalleryMesh[] = [];
  for (const mesh of buildNabooN1(lod, overrides).meshes) {
    transform(mesh.positions, at);
    if (mesh.normals) transform(mesh.normals, [0, 0, 0]);
    admitted.push({
      ...mesh,
      part: id + "." + mesh.part,
      surfaces: (mesh.surfaces ?? []).map((range) => ({
        ...range,
        part: id + "." + range.part,
        slot: parseLocalId(id + "." + range.slot, ""),
      })),
    });
  }
  meshes.push(...admitted);
}
