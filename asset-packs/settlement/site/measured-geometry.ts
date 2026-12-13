import { freezeData } from "@scenurgy/contracts";
import { placedStockFrame } from "../builders/site";
import { hasFrontage } from "../builders/site/frontage";
import { siteOptics, siteRangeBehavior } from "../builders/site/optics";
import { buildSiteStock, type SiteStockRegistry } from "../builders/site/stock";
import { Extent, SiteMesh, stockSeed } from "../builders/site/stream";
import type { SiteBounds, SiteDetail, SitePoint } from "../builders/site/stream";
import { AssessmentGap } from "./assessment";
import { siteMeasurementWork } from "./measured";
import type { SiteMeasuredDemand, SiteObservedEnvelope, SiteObservedGeometry } from "./measured";
import type { SitePlacement, SitePlan } from "./model";

/** @param plan - Independently checked local survey. @param piece - Exact posed owner.
 * @param detail - Real resident tier. @param stock - Pinned native implementations.
 * @param debit - Existing observation allowance, also charged for rejected candidates.
 * @returns Real posed float32 envelopes. A bounded one-owner buffer reproduces the
 * indexed emission rather than estimating from its declared dimensions or local
 * AABB. Opaque and native solid membership use the same installed slot policy. */
function observe(
  plan: SitePlan,
  piece: SitePlacement,
  detail: SiteDetail,
  stock: SiteStockRegistry,
  debit: (units: number) => boolean,
): SiteObservedEnvelope | undefined {
  const mesh = new SiteMesh(detail);
  // Share the established exact slot join with the viewer. It sees the
  // locally emitted stream, never a worker write grant or an asserted policy.
  const charge = (units: number) => {
    if (!debit(units)) throw new AssessmentGap("BudgetExceeded");
  };
  // Charge optical metadata in units of one binary64 geometry point.
  const bytesPerProbe = 24;
  const optical = siteOptics(siteMeasurementWork * bytesPerProbe, (bytes) => {
    charge(Math.ceil(bytes / bytesPerProbe));
  });
  const emission: { cause?: unknown; completeFace?: true } = {};
  /** A provider cannot swallow a cancelled, partial or over-budget surface. */
  function emit(
    owner: string | null,
    part: string,
    points: readonly SitePoint[],
    corners: number,
    run: () => void,
  ) {
    if ("cause" in emission) throw emission.cause;
    try {
      if (owner !== piece.id || !part || points.length < 3 || points.length > 64)
        throw new AssessmentGap("IncompleteContext");
      charge(points.length + corners);
      run();
      emission.completeFace = true;
    } catch (error) {
      emission.cause = error;
      throw error;
    }
  }
  const frame = placedStockFrame(plan, piece, {
    detail,
    observeSlots: true,
    face(owner, part, material, tint, points, shading, tints, _access, lens, native) {
      emit(owner, part, points, (points.length - 2) * 3, () => {
        if (lens) optical.observe(piece.id, material, part, points.length - 2, lens, native);
        mesh.face(owner, part, material, tint, points, shading, tints);
      });
    },
    indexed(owner, part, material, points, shading, tints, indices) {
      emit(owner, part, points, indices.length, () => {
        mesh.indexed(owner, part, material, points, shading, tints, indices);
      });
    },
  });
  const pitch = plan.cellSize;
  buildSiteStock(
    frame,
    piece,
    piece.width * pitch,
    piece.depth * pitch,
    stockSeed(piece.id, plan.seed),
    stock,
    hasFrontage(piece, plan),
  );
  if ("cause" in emission) throw emission.cause;
  if (!emission.completeFace) return;
  const geometry = mesh.finish({
    size: plan.size,
    cellSize: pitch,
    firstRow: piece.at[1],
    endRow: piece.at[1] + 1,
  });
  const membership = optical.seal(0);
  membership.accept(geometry);
  membership.finish(geometry);
  const visible = new Extent(),
    solid = new Extent(),
    opaque = new Extent();
  for (const batch of geometry.batches)
    for (const part of batch.parts) {
      const { indices, positions } = batch;
      if (part.owner !== piece.id) return;
      const behavior = siteRangeBehavior(batch, part);
      const end = (part.firstFace + part.faceCount) * 3;
      for (let i = part.firstFace * 3; i < end; i++) {
        const index = indices[i];
        if (index === undefined) return;
        const offset = index * 3,
          x = positions[offset],
          y = positions[offset + 1],
          z = positions[offset + 2];
        if (x === undefined || y === undefined || z === undefined || !Number.isFinite(x + y + z))
          return;
        const p = [x, y, z] as const;
        visible.add(p);
        if (behavior.solid) solid.add(p);
        if (behavior.opaque) opaque.add(p);
      }
    }
  if (!Number.isFinite(visible.min[0])) return;
  const bounds = ({ min, max }: SiteBounds): SiteBounds => ({ min, max });
  return freezeData({
    visible: bounds(visible),
    ...(Number.isFinite(solid.min[0]) && { solid: bounds(solid) }),
    ...(Number.isFinite(opaque.min[0]) && { opaque: bounds(opaque) }),
  });
}

/** @param demands - Previously validated hard pairs. @param plan - Checked candidate.
 * @param stock - Exact registry. @param debit - Shared observation account.
 * @returns A branch-private map. Each endpoint is materialized once per tier
 * regardless of the number of relations, never from a worker-declared bound. */
export function observeMeasuredPairs(
  demands: readonly SiteMeasuredDemand[],
  plan: SitePlan,
  stock: SiteStockRegistry,
  debit: (units: number) => boolean,
) {
  const wanted = new Set<string>();
  for (const { role, peer } of demands)
    if (peer !== undefined) {
      wanted.add(role);
      wanted.add(peer);
    }
  if (!wanted.size) return;
  const result = new Map<string, SiteObservedGeometry>();
  for (const piece of plan.placed) {
    if (!wanted.has(piece.id)) continue;
    // Graph stock can expose deferred volumes beyond the local emitted body.
    // No scope over hidden or unmaterialized interiors is claimed by this profile.
    if (piece.topology) throw new AssessmentGap("Unsupported");
    const near = observe(plan, piece, "near", stock, debit);
    const far = observe(plan, piece, "far", stock, debit);
    if (near && far) result.set(piece.id, Object.freeze({ near, far }));
  }
  return result;
}
