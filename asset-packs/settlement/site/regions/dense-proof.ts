import { canonicalJson } from "@scenurgy/contracts";
import { bankPages } from "./collector-banks";
import { installedUrbanCapacity } from "./connection-identity";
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
  return inspect(request, plan, kit, budget, signal);
}

// Nothing here is an issued surface or can cross a save or Worker boundary.
// Keep only successful readings of exact bytes and charged work. No meshes,
// object identity guesses, credit refunds or untrusted approval fields.
interface PageProof {
  readonly owners: string;
  readonly work: number;
  readonly bytes: number;
}
interface Prefix {
  readonly envelope: string;
  readonly plots: readonly string[];
  readonly pages: Map<string, PageProof>;
}
interface Operation {
  accepted?: Prefix;
}

/** @param request - Original director requirements for this single search.
 * @param kit - Locally linked providers. @param budget - Shared, never reset.
 * @param signal - Lifetime of the current layout attempt.
 * @returns A private add-one survey. Reopening a World always takes the
 * independent full audit above. Even in the new edition this is restricted
 * to declared street continuity and authorized subdivision. */
export function subdivisionAudit(
  request: SiteRequest,
  kit: RegionKit,
  budget: SpatialBudget,
  signal: AbortSignal = live,
) {
  const state: Operation | undefined = installedUrbanCapacity(kit, kit.metadata.lock)
    ? {}
    : undefined;
  return (plan: SitePlan) => inspect(request, plan, kit, budget, signal, state);
}

/** Bind the authorization, fixed street graph, all authored and local
 * terrain facts and the exact ordered plot descriptors. No coordinate,
 * turn, width, style, door, grade or source change can hide in a hash
 * collision. Do not compare proposal object identity: backtracking mutates
 * the selection stack, and planSiteFrontier snapshots it on each read. */
function keyFor(request: SiteRequest, plan: SitePlan, kit: RegionKit): Prefix {
  return {
    envelope: canonicalJson({
      catalog: kit.metadata.lock,
      halo: frontierHalo,
      side: frontierSide,
      request,
      plan: { ...plan, districts: [] },
    }),
    plots: (plan.districts ?? []).map((p) => canonicalJson(p)),
    pages: new Map(),
  };
}

/** A policy on one street does not authorize an extension on any other.
 * The receiver has already proved every two volumes disjoint or equal.
 * Mixed uses in the same volume can declare the two permissions separately. */
function allowsExtension(request: SiteRequest, plan: SitePlan) {
  const id = plan.districts?.at(-1)?.zone;
  const uses = request.frontages;
  const zone = uses?.find((z) => z.id === id);
  if (!zone || !uses) return false;
  const group = uses.filter(
    (z) =>
      z.min[0] === zone.min[0] &&
      z.min[1] === zone.min[1] &&
      z.end[0] === zone.end[0] &&
      z.end[1] === zone.end[1],
  );
  return group.some((z) => z.continuity) && group.some((z) => z.subdivide);
}

function inspect(
  request: SiteRequest,
  plan: SitePlan,
  kit: RegionKit,
  budget: SpatialBudget,
  signal: AbortSignal,
  state?: Operation,
): DistrictFit {
  try {
    signal.throwIfAborted();
    budget.spend(pageAttempt);
    // This separate read starts from the original field and independently
    // checks actual roles, stock extents, street membership and nonoverlap.
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned" || !issuedDensePages(field)) return "Rejected";
    const proof =
      state && field.plan.blockStreets && request.frontages?.some((z) => z.continuity)
        ? keyFor(request, field.plan, kit)
        : undefined;
    const prior = state?.accepted;
    const prefix =
      prior &&
      proof &&
      prior.envelope === proof.envelope &&
      prior.plots.length + 1 === proof.plots.length &&
      prior.plots.every((p, i) => p === proof.plots[i]) &&
      allowsExtension(request, field.plan)
        ? prior
        : undefined;
    const dirty = new Set<string>();
    const cells = new Map<string, Cell>();
    // Pay for both junctions AND the exposed native station on each
    // bank, even when neither belongs to a page with an ordinary lot.
    const banks = bankPages(field.plan.blockStreets ?? []);
    if (!banks) return "Rejected";
    for (const [id, page] of banks) {
      if (field.growth?.plots(page).length) return "Rejected";
      cells.set(id, page);
    }
    for (const [index, { item }] of (field.plan.districts ?? []).entries()) {
      // Grading can change the road, ground or cover of a neighbouring page
      // with no stock owner. Include every owner whose mesher halo can read
      // the touched sample, not just the quad at this station's centre.
      visitPad(item, (x, z) => {
        const a = Math.floor((x + frontierHalo) / frontierSide),
          b = Math.floor((z + frontierHalo) / frontierSide);
        const west = Math.floor((x - frontierHalo) / frontierSide),
          north = Math.floor((z - frontierHalo) / frontierSide);
        // The complete closed apron contains the actual front station.
        // It also contains both owners of any cut foundation and shared
        // grading samples. Include their full mesher stencil: a previously
        // empty neighbor can gain a landing, a grade or altered cover.
        for (let i = west; i <= a; i++)
          for (let j = north; j <= b; j++) {
            const id = [i, j].join(":");
            cells.set(id, [i, j]);
            if (prefix && index === prefix.plots.length) dirty.add(id);
          }
        return true;
      });
    }
    // Distinguish the complete world's own ceiling from cumulative
    // search work. Every reused page still counts at its FULL original
    // size in this world, and its pose/owner membership is compared again.
    let world = pageAttempt;
    for (const [id, cell] of cells) {
      signal.throwIfAborted();
      const owners = field.growth?.plots(cell) ?? [];
      const stamp = proof ? canonicalJson(owners) : "";
      const old = prefix?.pages.get(id);
      if (old && !dirty.has(id) && old.owners === stamp) {
        budget.spend(1);
        world += old.work;
        if (old.bytes > densePageBytes || world > denseProofWork) return "TooLarge";
        proof?.pages.set(id, old);
        continue;
      }
      budget.spend(pageAttempt);
      world += pageAttempt;
      if (world > denseProofWork) return "TooLarge";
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
        if (owners.length || banks.has(id)) return "Rejected";
        proof?.pages.set(id, { owners: stamp, work: pageAttempt, bytes: 0 });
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
      world += faces;
      if (world > denseProofWork) return "TooLarge";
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
      const bytes = frontierPacketBytes(geometry) + contact + frontierDisplayKeyBytes(geometry);
      if (bytes > densePageBytes) return "TooLarge";
      proof?.pages.set(id, { owners: stamp, work: pageAttempt + faces, bytes });
    }
    signal.throwIfAborted();
    if (state && proof) state.accepted = proof;
    return "Fits";
  } catch (error) {
    signal.throwIfAborted();
    return error === budget.exhausted ? "Exhausted" : "Rejected";
  }
}
