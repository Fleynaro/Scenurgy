import type { ProtectedRect } from "../../../infrastructure/ground-approach";
import type { ContactRenderLayers } from "@scenurgy/generation";
import { refuse } from "./contract";
import type { AccessPassage, AccessProof, AccessResult, AccessSurvey } from "./contract";

/** The pose used by the actual pack readback, and the corresponding independently surveyed patches.
 * No proposed AABB from the provider is trusted for reservation or publication. */
interface Placement {
  readonly version: AccessProof["providerVersion"];
  readonly footprint: ProtectedRect;
  readonly bearings: readonly ProtectedRect[];
  readonly waters: readonly { readonly wet: ProtectedRect }[];
  readonly groundMm: number;
  readonly floorMm: number;
  readonly clearWidthMm: number;
}
type MeasuredBounds = ProtectedRect & { readonly minYmm: number; readonly maxYmm: number };

/** @param positions - Final verified, bounded CPU buffer (encoded frame metres). The pack verifier
 * already checked the indices, winding and per-part solids; reading all admitted vertices here
 * also prevents an unused outlier from enlarging a claimed reservation without being seen.
 * @returns Actual six-plane extents in integer millimetres. Never round vague observations. */
function bounds(positions: Float32Array): MeasuredBounds | undefined {
  if (
    !(positions instanceof Float32Array) ||
    !positions.length ||
    positions.length % 3 ||
    positions.length > 40_000
  )
    return;
  let minXmm = Infinity,
    minYmm = Infinity,
    minZmm = Infinity,
    maxXmm = -Infinity,
    maxYmm = -Infinity,
    maxZmm = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = Number(positions[i]) * 1000,
      y = Number(positions[i + 1]) * 1000,
      z = Number(positions[i + 2]) * 1000;
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !Number.isSafeInteger(z)) return;
    minXmm = Math.min(minXmm, x);
    maxXmm = Math.max(maxXmm, x);
    minYmm = Math.min(minYmm, y);
    maxYmm = Math.max(maxYmm, y);
    minZmm = Math.min(minZmm, z);
    maxZmm = Math.max(maxZmm, z);
  }
  return { minXmm, maxXmm, minYmm, maxYmm, minZmm, maxZmm };
}

/** @param mesh - Independent visual and collision streams in frame metres.
 * @param footprint - Proposed complete construction footprint in frame millimetres.
 * @returns Measured bounds only when every vertex in each layer agrees with the whole footprint
 * and both layers have the same vertical extent. Unindexed outliers also count. */
export function measureMaterialBounds(
  mesh: ContactRenderLayers,
  footprint: ProtectedRect,
): MeasuredBounds | undefined {
  const visible = bounds(mesh.geometry.positions),
    solid = bounds(mesh.collision.positions),
    r = footprint;
  if (
    !visible ||
    !solid ||
    visible.minYmm !== solid.minYmm ||
    visible.maxYmm !== solid.maxYmm ||
    ![visible, solid].every(
      (b) =>
        r.minXmm === b.minXmm &&
        r.maxXmm === b.maxXmm &&
        r.minZmm === b.minZmm &&
        r.maxZmm === b.maxZmm,
    )
  )
    return undefined;
  return visible;
}

/** @param mesh - Fresh, already independently reconstructed geometry + welded contact streams.
 * @param passage - Exact granted axis, clear width and optional construction bounds.
 * @param survey - Source of the current independently checked frame, cell and terrain pin.
 * @param at - Expected support patches, validated exclusions and edition pose.
 * @returns Either the small durable facts and a separate transient mesh, or no usable geometry.
 * The authority layer must still revalidate its context/permissions and commit atomically. */
export function admitMaterialBounds<M extends ContactRenderLayers>(
  mesh: M,
  passage: AccessPassage,
  survey: AccessSurvey,
  at: Placement,
): AccessResult<M> {
  const r = at.footprint;
  const visible = measureMaterialBounds(mesh, r);
  if (!visible) return refuse("Rejected", "MaterialOrContact");
  const lower = passage.envelope?.minYmm,
    upper = passage.envelope?.maxYmm;
  if (
    (lower !== undefined && (!Number.isSafeInteger(lower) || visible.minYmm < lower)) ||
    (upper !== undefined && (!Number.isSafeInteger(upper) || visible.maxYmm > upper))
  )
    return refuse("Rejected", "ConstructionEnvelope");
  return {
    kind: "Verified",
    mesh,
    proof: {
      providerVersion: at.version,
      frame: passage.frame,
      cell: { ...survey.tile.cell },
      groundPin: survey.tile.samplerDigest,
      startXmm: passage.startXmm,
      endXmm: passage.endXmm,
      centerZmm: passage.centerZmm,
      clearWidthMm: at.clearWidthMm,
      groundMm: at.groundMm,
      floorMm: at.floorMm,
      minYmm: visible.minYmm,
      maxYmm: visible.maxYmm,
      lengthMm: passage.endXmm - passage.startXmm,
      footprint: { ...r },
      bearings: at.bearings.map((b) => ({ ...b })),
      waterFootprints: at.waters.map(({ wet }) => ({ ...wet })),
    },
  };
}
