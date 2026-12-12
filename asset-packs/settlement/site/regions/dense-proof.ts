import { SpatialBudget } from "@scenurgy/spatial-solver";
import { fitFrontierBlocks, frontierHalo } from "../../builders/site/frontier";
import {
  densePageBytes,
  frontierContactBytes,
  frontierDisplayKeyBytes,
  frontierOwnerHeaderBytes,
  frontierPacketBytes,
} from "../../builders/site/frontier-resources";
import { siteRangeBehavior } from "../../builders/site/optics";
import { verifyFrontierStock } from "../../builders/site/frontier-stock";
import { supportsFrontierArms } from "../../builders/site/frontier-support";
import { frontierSide } from "../frontier";
import type { Cell, SitePlan, SiteRequest } from "../model";
import type { RegionKit } from "./contracts";
import { issuedDensePages, planSiteFrontier } from "./materialization";
import { visitPad } from "./plots";

/** Bound indexed readback across all alternatives in this operation. Fixed
 * construction credits are still paid when a page cannot fit before finish. */
export const denseProofWork = 300_000;
const pageAttempt = 4096;
const live = new AbortController().signal;

export type DistrictFit = "Fits" | "Rejected" | "TooLarge" | "Exhausted";

/** @param request - Exact original signed purposes, not a worker-selected subset.
 * @param plan - Proposed full layout, with all visible neighbours of each apron.
 * @param kit - Exact independently installed author or reader, owning the physical providers.
 * @param budget - Cumulative charge for checked *and* abandoned branch work.
 * @param signal - Optional current operation lifetime. Never persisted.
 * @returns Whether every changed page fits the real construction transfer,
 * all attributed solid inputs, and the display key. Does not mint a World or
 * native lease. The eventual active native scene still tests its actual rays. */
export function auditDensePages(
  request: SiteRequest,
  plan: SitePlan,
  kit: RegionKit,
  budget: SpatialBudget = new SpatialBudget(denseProofWork),
  signal: AbortSignal = live,
): DistrictFit {
  try {
    signal.throwIfAborted();
    budget.spend(pageAttempt);
    // This separate read starts from the original field and independently
    // checks actual roles, stock extents, street membership and nonoverlap.
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned" || !issuedDensePages(field)) return "Rejected";
    const cells = new Map<string, Cell>();
    for (const { item } of field.plan.districts ?? []) {
      // Grading can change the road, ground or cover of a neighbouring page
      // with no stock owner. Include every owner whose mesher halo can read
      // the touched sample, not just the quad at this station's centre.
      visitPad(item, (x, z) => {
        const a = Math.floor((x + frontierHalo) / frontierSide),
          b = Math.floor((z + frontierHalo) / frontierSide);
        const west = Math.floor((x - frontierHalo) / frontierSide),
          north = Math.floor((z - frontierHalo) / frontierSide);
        for (let i = west; i <= a; i++)
          for (let j = north; j <= b; j++) cells.set([i, j].join(":"), [i, j]);
        return true;
      });
    }
    for (const cell of cells.values()) {
      signal.throwIfAborted();
      budget.spend(pageAttempt);
      const owners = field.growth?.plots(cell) ?? [];
      // This is the same or a tighter construction share than one Worker
      // dispatch. Wider co-arriving groups already split back to individuals.
      const [page] =
        fitFrontierBlocks(
          field,
          [cell],
          densePageBytes - frontierOwnerHeaderBytes(owners.length),
          signal,
          { measuredExtents: true },
        ) ?? [];
      if (!page) return "TooLarge";
      const { geometry } = page;
      if (!geometry) {
        if (owners.length) return "Rejected";
        continue;
      }
      // The bounded constructor already proved finite positions during emission.
      // Rounding is monotone: exact extrema rounded to Float32 fence every
      // transferred point without walking the raw vertex stream a second time.
      const reach = (frontierSide / 2 + 1) * plan.cellSize;
      const { min, max } = geometry.bounds;
      for (const k of [0, 1, 2] as const) {
        const a = Math.fround(min[k]),
          b = Math.fround(max[k]);
        if (
          !Number.isFinite(a) ||
          !Number.isFinite(b) ||
          a < (k === 1 ? -64 : -reach) ||
          b > (k === 1 ? 256 : reach)
        )
          return "Rejected";
      }
      // Meter the union of actual independent indexed proofs, not the leaf
      // or water triangles that no stock or solid reader has to re-scan.
      // They still spend the original full page construction and packet budgets.
      let faces = 0;
      for (const batch of geometry.batches)
        for (const part of batch.parts)
          if (part.owner !== null || siteRangeBehavior(batch, part).solid) faces += part.faceCount;
      budget.spend(faces);
      if (
        !verifyFrontierStock(field, cell, geometry) ||
        !supportsFrontierArms(field, cell, geometry)
      )
        return "Rejected";
      const contact = frontierContactBytes(
        geometry,
        new Map(owners.map(({ item }) => [item.id, item.y])),
      );
      if (contact === undefined) return "Rejected";
      if (
        frontierPacketBytes(geometry) + contact + frontierDisplayKeyBytes(geometry) >
        densePageBytes
      )
        return "TooLarge";
    }
    return "Fits";
  } catch (error) {
    signal.throwIfAborted();
    return error === budget.exhausted ? "Exhausted" : "Rejected";
  }
}
