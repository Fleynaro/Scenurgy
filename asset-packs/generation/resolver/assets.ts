import {
  isGalleryContactResponse,
  type GalleryContactResponse,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import type { Issue, ResolveRequest, Resolved, Values, XYZ } from "../contracts";

/** These complete scans run at both provider boundaries. Avoid a callback
 * per scalar without weakening either independent validation. */
function finite(values: Float32Array): boolean {
  if (
    !values.length ||
    Object.getPrototypeOf(values) !== Float32Array.prototype ||
    Object.hasOwn(values, "every")
  )
    return values.every(Number.isFinite);
  for (let i = 0; i < values.length; i++) if (!Number.isFinite(values[i])) return false;
  return true;
}

/** @param request - Caller-owned occurrence. @param code - Recovery category.
 * @param message - Reason, not a claim about rejected alternatives.
 * @returns A failure traceable even outside the page that owns this occurrence. */
export function rejection(request: ResolveRequest, code: Issue["code"], message: string): Resolved {
  return { issue: { code, source: request.id, message } };
}

/**
 * @param request - Class demand with optional metre limits in native axes.
 * @param providerId - Identity of the installed producer, never copied from a preset.
 * @param params - Complete effective inputs for explaining and reproducing this choice.
 * @param meshes - Native local geometry, already materialized by the provider.
 * @param frontYaw - Direction facing the street, radians from local +Z towards +X.
 * @param anchor - Stable native local placement pivot across render LODs.
 * @param contact - Optional checked sandbox contact response from the producer.
 * @returns Measured dimensions or an explicit failure, never an assumed lot fit.
 *
 * Index validation precedes the render boundary. Measure even the far side of a
 * sloping roof; footprints alone can miss a balcony sticking into a neighbour.
 */
export function assetResult(
  request: ResolveRequest,
  providerId: string,
  params: Values,
  meshes: readonly GalleryMesh[],
  frontYaw?: number,
  anchor?: XYZ,
  contact?: GalleryContactResponse,
): Resolved {
  if (request.signal?.aborted) return rejection(request, "cancelled", "Asset build cancelled");
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  const invalid = () =>
    rejection(request, "failed", providerId + ": incomplete or invalid indexed geometry");
  if (!meshes.length || !Number.isFinite(frontYaw ?? 0)) return invalid();
  if (contact !== undefined && !isGalleryContactResponse(contact)) return invalid();
  if (anchor && !Number.isFinite(anchor.x + anchor.y + anchor.z)) return invalid();
  for (const { positions, indices, normals, colors, part, material, color, surfaceMap } of meshes) {
    if (
      !part ||
      !color.every(Number.isFinite) ||
      (normals && !finite(normals)) ||
      (colors && !finite(colors)) ||
      (surfaceMap &&
        (surfaceMap.uv.length !== (2 * positions.length) / 3 || !finite(surfaceMap.uv))) ||
      !material ||
      !positions.length ||
      positions.length % 3 ||
      !indices.length ||
      indices.length % 3 ||
      (normals && normals.length !== positions.length) ||
      (colors && colors.length !== (4 * positions.length) / 3)
    )
      return invalid();
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i],
        y = positions[i + 1],
        z = positions[i + 2];
      if (x === undefined || y === undefined || z === undefined || !Number.isFinite(x + y + z))
        return invalid();
      min.x = Math.min(min.x, x);
      min.y = Math.min(min.y, y);
      min.z = Math.min(min.z, z);
      max.x = Math.max(max.x, x);
      max.y = Math.max(max.y, y);
      max.z = Math.max(max.z, z);
    }
    const count = positions.length / 3;
    const proto: unknown = Object.getPrototypeOf(indices);
    if (
      (proto === Uint16Array.prototype || proto === Uint32Array.prototype) &&
      !Object.hasOwn(indices, Symbol.iterator)
    ) {
      for (let j = 0; j < indices.length; j++) if ((indices[j] ?? count) >= count) return invalid();
    } else {
      for (const index of indices) if (index >= count) return invalid();
    }
  }
  // One tenth of a millimetre covers Float32 conversion on large town assets.
  if (
    max.x - min.x > (request.maxWidth ?? Infinity) + 0.0001 ||
    max.z - min.z > (request.maxDepth ?? Infinity) + 0.0001
  )
    return rejection(
      request,
      "conflict",
      providerId + ": actual geometry exceeds the available footprint",
    );
  return {
    asset: {
      classId: request.classId,
      providerId,
      params,
      meshes,
      min,
      max,
      ...(anchor ? { anchor } : {}),
      ...(contact ? { contact } : {}),
      ...(frontYaw !== undefined ? { frontYaw } : {}),
    },
  };
}
