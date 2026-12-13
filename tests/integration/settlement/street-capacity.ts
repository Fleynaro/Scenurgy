import { expect } from "vitest";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import {
  siteRangeBehavior,
  type Cell,
  type SiteRequest,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import {
  auditDensePages,
  subdivisionAudit,
  denseProofWork,
  frontierSide,
  frontierHalo,
  buildFrontierBlock,
  frontierContactBytes,
  frontierPacketBytes,
  frontierDisplayKeyBytes,
  densePageBytes,
  type StreetPlot,
  type SiteFrontier,
  type RegionKit,
} from "@scenurgy/settlement-pack/frontier";

// Independent bounding arithmetic. Include the landing collar on the street
// side, not merely the building centre, and the full terrain read stencil.
function pages(plots: readonly StreetPlot[]) {
  const keys = new Map<string, Cell>();
  for (const { item } of plots) {
    const [x, z] = item.at;
    const dx = frontierHalo + (1 + (item.turn % 2 ? item.depth : item.width)) / 2;
    const dz = frontierHalo + (1 + (item.turn % 2 ? item.width : item.depth)) / 2;
    for (let i = Math.floor((x - dx) / frontierSide); i <= Math.floor((x + dx) / frontierSide); i++)
      for (
        let j = Math.floor((z - dz) / frontierSide);
        j <= Math.floor((z + dz) / frontierSide);
        j++
      )
        keys.set(String(i) + ":" + String(j), [i, j]);
  }
  return keys;
}

interface Census {
  readonly request: SiteRequest;
  readonly plan: SitePlan;
  readonly plots: readonly StreetPlot[];
  readonly field: SiteFrontier;
  readonly kit: RegionKit;
}

const construction = 4096;
function census({ plots, field }: Census) {
  let work = construction,
    peak = 0;
  const costs = new Map<string, number>();
  for (const [id, page] of pages(plots)) {
    const owners = field.growth?.plots(page) ?? [];
    const mesh = buildFrontierBlock(field, page).geometry;
    if (!mesh) throw Error("Missing exterior proof");
    let cost = construction;
    for (const b of mesh.batches)
      for (const part of b.parts)
        if (part.owner !== null || siteRangeBehavior(b, part).solid) cost += part.faceCount;
    const physical = frontierContactBytes(mesh, new Map(owners.map((p) => [p.item.id, p.item.y])));
    if (physical === undefined) throw Error("No whole-page contact byte proof");
    peak = Math.max(peak, frontierPacketBytes(mesh) + physical + frontierDisplayKeyBytes(mesh));
    costs.set(id, cost);
    work += cost;
  }
  expect(work).toBeLessThanOrEqual(denseProofWork);
  expect(peak).toBeLessThanOrEqual(densePageBytes);
  return { costs, work, peak };
}

/** @param old - Original unmodified 1.5 draw. @param current - 1.6 under
 * the same request. @param controls - Run extra invalid proposals in a
 * separate account. @returns Independently observed complete and changed
 * costs including non-owner pages; never substitute an occurrence count. */
export function inspectCapacity(old: Census, current: Census, controls: boolean) {
  expect(current.request).toEqual(old.request);
  expect(current.plan.blockStreets).toEqual(old.plan.blockStreets);
  const original = new Set(old.plots.map((p) => p.item.id));
  expect(current.plots.filter((p) => original.has(p.item.id))).toEqual(old.plots);
  const extra = current.plots.filter((p) => !original.has(p.item.id));
  if (extra.length !== 1 || !extra[0]) throw Error("Expected one measured additional owner");
  const next = { ...old.plan, districts: [...old.plots, ...extra] };
  const before = census(old),
    after = census(current),
    dirty = pages(extra);
  const revisits = [...dirty.keys()].filter((k) => before.costs.has(k));
  expect(revisits.length).toBeGreaterThan(0);
  // Prove an actual collateral change: an existing page with no new owner
  // must be rebuilt rather than trusting its earlier local face charge.
  expect(revisits.some((k) => before.costs.get(k) !== after.costs.get(k))).toBe(true);
  const cold = new SpatialBudget(denseProofWork);
  expect(auditDensePages(current.request, current.plan, current.kit, cold)).toBe("Fits");
  expect(cold.used).toBe(after.work);
  const beforeAccount = new SpatialBudget(denseProofWork);
  const prior = subdivisionAudit(old.request, old.kit, beforeAccount);
  expect(prior(old.plan)).toBe("Fits");
  expect(beforeAccount.used).toBe(before.work);
  expect(prior(next)).toBe("Exhausted");
  const budget = new SpatialBudget(denseProofWork);
  const controller = new AbortController();
  const reserve = subdivisionAudit(current.request, current.kit, budget, controller.signal);
  expect(reserve(old.plan)).toBe("Fits");
  expect(budget.used).toBe(before.work);
  expect(reserve(next)).toBe("Fits");
  let charged = construction;
  for (const [k, work] of after.costs) charged += dirty.has(k) ? work : 1;
  expect(budget.used).toBe(before.work + charged);
  const frozen = budget.used;
  controller.abort(Error("Retired candidate"));
  expect(() => reserve(next)).toThrow("Retired candidate");
  expect(budget.used).toBe(frozen);
  if (controls) {
    // An unrelated district cannot lend its continuity policy. Remove
    // only the opt-in from the district gaining an owner: all the former
    // assignments still fit, but the next call pays the full raw census.
    const extraZone = current.request.frontages?.find((z) => z.id === extra[0]?.zone);
    if (!extraZone) throw Error("Missing additional premises authority");
    const different = {
      ...current.request,
      frontages:
        current.request.frontages?.map((z) => {
          const same = z.min[0] === extraZone.min[0] && z.min[1] === extraZone.min[1];
          const copy = { ...z };
          if (same) delete copy.continuity;
          return copy;
        }) ?? [],
    };
    const disjoint = subdivisionAudit(different, current.kit, new SpatialBudget(denseProofWork));
    expect(disjoint(old.plan)).toBe("Fits");
    expect(disjoint(next)).toBe("Exhausted");
    // An independently tested cold solve may not consume one unit more
    // than its caller budget, even after another attempt has succeeded.
    expect(
      auditDensePages(
        current.request,
        current.plan,
        current.kit,
        new SpatialBudget(after.work - 1),
      ),
    ).toBe("Exhausted");
    const fresh = new SpatialBudget(denseProofWork);
    const inspect = subdivisionAudit(current.request, current.kit, fresh);
    expect(inspect(old.plan)).toBe("Fits");
    const first = old.plots[0];
    if (!first) throw Error("Missing primary owner");
    const proposed = (candidate: StreetPlot) => ({
      ...next,
      districts: [candidate, ...old.plots.slice(1), ...extra],
    });
    expect(inspect({ ...next, districts: [...old.plots, first] })).toBe("Rejected");
    expect(inspect(proposed({ ...first, item: { ...first.item, y: first.item.y + 0.1 } }))).toBe(
      "Rejected",
    );
    expect(inspect(proposed({ ...first, front: [first.front[0] + 1, first.front[1]] }))).toBe(
      "Rejected",
    );
    // A different ordering with legitimate owners still needs a complete
    // proof. There is no credit release or transfer after a rejection.
    expect(inspect({ ...next, districts: [...old.plots.slice(1), first, ...extra] })).toBe(
      "Exhausted",
    );
    expect(fresh.used).toBeGreaterThan(before.work + charged);
    expect(auditDensePages(current.request, next, { ...current.kit })).toBe("Rejected");
  }
  return {
    initial: before.work,
    initialPages: before.costs.size,
    final: after.work,
    finalPages: after.costs.size,
    peak: after.peak,
    changed: dirty.size,
    revisited: revisits.length,
    work: budget.used,
  };
}
