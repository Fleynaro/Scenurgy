import { mergeSiteMeasurements, siteMeasuredLimit } from "../../site/measured";
import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import { enumerateRoles } from "@scenurgy/solver";
import type { ExpandedConstructiveGoals } from "@scenurgy/solver";
import { columnConflict, occupiedAssetBounds, WorldFault } from "@scenurgy/world";
import type { AssetBinding, RelationRecord, WorldJournal } from "@scenurgy/world";
import { pairStations, siteRoot, stockExtents } from "@scenurgy/settlement-pack";
import type {
  SiteItem,
  SiteObservation,
  SitePlacement,
  SiteRequest,
  SiteStockRegistry,
} from "@scenurgy/settlement-pack";
import { stockSpill } from "../../site/footprint";
import { admitsCentre, centreMaskWordLimit } from "../../site/centres";
import { siteCentre, siteFrontTurn } from "../../site/contact";
import { siteHistory, siteHistoryPageSize, type SiteRecord } from "./history";
import type { SiteInstallation } from "./installation";
import { ensure, ProjectionFault } from "./survey";
import { siteFrame } from "./catalog";

export interface RetainedSite {
  readonly record: SiteRecord;
  readonly observation: SiteObservation;
  readonly ground: string;
  readonly assets: readonly AssetBinding[];
}
export interface SiteIdentities {
  readonly site: RetainedSite;
  /** Maps roles local to this request to stable World owners, including reused aliases. */
  readonly bindings: Readonly<Record<string, DurableId>>;
  readonly fixed: ReadonlyMap<string, SitePlacement>;
}

/** @param snapshot - Fenced World view from the coordinator.
 * @returns Preserved records and the complete in-frame occupancy outside those records.
 * Project a foreign obstruction to every cell with positive-area intersection. An unknown
 * construction has no admissible clearance witness. Never interpret an incomplete page as free. */
export function occupiedSite(
  snapshot: GenerationSnapshot,
  journal: WorldJournal,
): RetainedSite | undefined {
  // A nonempty World may still have no survey. Tombstones are included by
  // byType, so a destroyed or incomplete surface can never masquerade as empty.
  if (!snapshot.head.revision || !snapshot.view.byType(siteRoot, undefined, 1).length) return;
  try {
    const h = siteHistory(snapshot.view, journal);
    ensure(h, "IncompleteContext");
    const ids = new Set(
      [h.ground, ...h.data.plan.placed.map((p) => p.id)].map((id) => "site:" + id),
    );
    const assets = h.occupancy.assets.filter((b) => ids.has(b.owner));
    ensure(assets.length === ids.size, "IncompleteContext");
    const boxes = h.occupancy.reservations.map((r) => r.bounds);
    for (const asset of h.occupancy.assets) {
      if (ids.has(asset.owner)) continue;
      const { min, max } = occupiedAssetBounds(asset);
      boxes.push({ min: [min[0], min[2]], max: [max[0], max[2]] });
    }
    const { size, cellSize: step } = h.data.plan;
    const blocked = new Set<number>();
    for (const box of boxes) {
      for (
        let z = Math.max(0, Math.floor(box.min[1] / step));
        z < Math.min(size, Math.floor(box.max[1] / step) + 1);
        z++
      )
        for (
          let x = Math.max(0, Math.floor(box.min[0] / step));
          x < Math.min(size, Math.floor(box.max[0] / step) + 1);
          x++
        )
          if (
            columnConflict(
              { min: [x * step, z * step], max: [(x + 1) * step, (z + 1) * step] },
              box,
            )
          )
            blocked.add(z * size + x);
    }
    return {
      record: h.data,
      ground: h.ground,
      assets,
      observation: { plan: h.data.plan, blocked: [...blocked].sort((a, b) => a - b) },
    };
  } catch (error) {
    if (error instanceof ProjectionFault) throw error;
    throw new ProjectionFault(
      error instanceof WorldFault && error.code === "BudgetExceeded"
        ? "BudgetExceeded"
        : "IncompleteContext",
    );
  }
}

/** @param snapshot - Exact view fenced by the coordinating World action.
 * @param request - Metric grid of the first surface in this frame.
 * @returns True when every column claimed by the new terrain is still free.
 * A survey materializes the entire ground mesh, including cells without stock.
 * Existing independently owned substrates require a compatible retention witness.
 * Absence of a surface is insufficient evidence of vacant land. */
export function availableSurvey(snapshot: GenerationSnapshot, request: SiteRequest): boolean {
  if (!snapshot.head.revision) return true;
  try {
    const footprint = request.size * request.cellSize;
    const columns = { min: [0, 0], max: [footprint, footprint] } as const;
    const occupants = snapshot.view.occupancy(siteFrame, siteHistoryPageSize);
    if (request.frontages && (occupants.assets.length || occupants.reservations.length))
      return false;
    return (
      !occupants.reservations.some((claim) => columnConflict(columns, claim.bounds)) &&
      !occupants.assets.some((asset) => {
        const { min, max } = occupiedAssetBounds(asset);
        return columnConflict(columns, { min: [min[0], min[2]], max: [max[0], max[2]] });
      })
    );
  } catch (error) {
    throw new ProjectionFault(
      error instanceof WorldFault && error.code === "BudgetExceeded"
        ? "BudgetExceeded"
        : "IncompleteContext",
    );
  }
}

/** @param expanded - One grounded inventory. @param original - Actual director-authored roots.
 * @param ctx - Immutable observed site, if this command is an addition. @param snapshot - Matching head.
 * @param kit - Active catalog. @param debit - Shared visit quota.
 * @returns Complete role identity assignments lazily. Prefer compatible retained bodies; when
 * geometry or physical capacity refuses one, the coordinator can try another owner or genesis. */
export function* siteIdentities(
  expanded: ExpandedConstructiveGoals,
  original: GenerationIR,
  ctx: RetainedSite | undefined,
  snapshot: GenerationSnapshot,
  kit: SiteInstallation,
  debit: (n: number) => void,
): Generator<SiteIdentities | undefined> {
  if (!ctx) {
    yield undefined;
    return;
  }
  const site = ctx;
  const old = new Map(ctx.record.plan.placed.map((p) => ["site:" + p.id, p]));
  const ground = parseDurableId("site:" + ctx.ground, "");
  const seen = new Set<string>();
  const roles = expanded.ir.entities.map((role) => {
    if (role.type !== siteRoot) return role;
    ensure(
      !original.entities.some((r) => r.id === role.id && r.reuse === "new"),
      "RejectedAssignment",
    );
    // A scope-supplied surface is the already surveyed frame. The director may explicitly
    // pin an existing surface; replacing or duplicating it would invalidate the old World.
    return { ...role, reuse: "existing-only" as const };
  });
  const scopes = roles.map((role) => {
    let name = role.id as string,
      i = 0;
    while (snapshot.view.entity(parseDurableId("site:" + name, "")) || seen.has(name)) {
      debit(1);
      name = role.id.slice(0, 118) + ".new" + String(++i);
    }
    seen.add(name);
    const existing =
      role.type === siteRoot
        ? [ground]
        : ctx.assets.filter((b) => b.owner !== ground).map((b) => b.owner);
    return {
      role: role.id,
      existing,
      existingComplete: true,
      freshComplete: true,
      fresh:
        role.type === siteRoot
          ? []
          : [
              {
                id: parseDurableId("site:" + name, ""),
                types: [role.type],
                ...(role.design && { design: role.design }),
              },
            ],
    };
  });
  const candidates = enumerateRoles(
    { ...expanded.ir, entities: roles },
    snapshot.head,
    snapshot.view,
    kit.metadata,
    scopes,
  );
  const values = candidates.domains.map((d) => ({
    role: d.id,
    values: d.values
      .map((v) => parseDurableId(v, ""))
      .sort((a, b) => Number(candidates.fresh.has(a)) - Number(candidates.fresh.has(b))),
  }));
  if (values.some((d) => !d.values.length)) return;
  const bindings = new Map<string, DurableId>();
  function* select(index: number): Generator<SiteIdentities> {
    debit(1);
    const row = values[index];
    if (!row) {
      const fixed = new Map<string, SitePlacement>();
      for (const [id, owner] of bindings) {
        const p = old.get(owner);
        if (p) fixed.set(id, p);
      }
      yield { site, bindings: Object.fromEntries(bindings), fixed };
      return;
    }
    for (const id of row.values) {
      // Several compatible reference roles may point at one already committed lamp.
      // The joined graph counts distinct consuming owners against its physical capacity.
      // Fresh IDs are allocated separately, and counted populations still require distinct bodies.
      if (candidates.fresh.has(id) && [...bindings.values()].includes(id)) continue;
      bindings.set(row.role, id);
      yield* select(index + 1);
      bindings.delete(row.role);
    }
  }
  yield* select(0);
}

/** @param from - Local endpoints. @param ids - Exact identity choice for this branch.
 * @returns Edges in the durable World address space, independent of this request's aliases. */
export function siteEdges(from: readonly RelationRecord[], ids?: SiteIdentities) {
  if (!ids) return from;
  return from.map((edge) => {
    const a = ids.bindings[edge.from.slice(5)],
      b = ids.bindings[edge.to.slice(5)];
    ensure(a && b);
    return { ...edge, from: a, to: b };
  });
}

const union = <T>(a: readonly T[], b: readonly T[]) => {
  const seen = new Set(a.map((x) => canonicalJson(x)));
  return [
    ...a,
    ...b.filter((x) => {
      const k = canonicalJson(x);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }),
  ];
};

/** @param p - Immutable occupied geometry. @param wanted - Request-local spatial constraints.
 * @param request - Stable metre grid. @param kit - Exact measured constructors.
 * @returns Whether the existing body meets this role without being moved or rematerialized. */
function covers(p: SitePlacement, wanted: SiteItem, request: SiteRequest, kit: SiteStockRegistry) {
  if (
    p.form !== wanted.form ||
    p.floors !== wanted.floors ||
    p.entrance !== wanted.entrance ||
    (wanted.facing !== undefined && siteFrontTurn(p) !== wanted.facing) ||
    canonicalJson(p.style) !== canonicalJson(wanted.style)
  )
    return false;
  const centre = siteCentre(p, request.cellSize);
  if (wanted.pin && (centre[0] !== wanted.pin[0] || centre[1] !== wanted.pin[1])) return false;
  if (!admitsCentre(wanted.centreMask, p.at[1] * request.size + p.at[0])) return false;
  if (!wanted.region && !wanted.allowedCells) return true;
  const mask = wanted.allowedCells && new Set(wanted.allowedCells);
  const [x, z] = p.at,
    hx = ((p.turn % 2 ? p.depth : p.width) - 1) / 2,
    hz = ((p.turn % 2 ? p.width : p.depth) - 1) / 2;
  const [left, top, right, bottom] = wanted.region ?? [0, 0, request.size - 1, request.size - 1];
  for (let j = z - hz; j <= z + hz; j++)
    for (let i = x - hx; i <= x + hx; i++)
      if (
        i < left ||
        i > right ||
        j < top ||
        j > bottom ||
        (mask && !mask.has(j * request.size + i))
      )
        return false;
  const bounds = stockExtents(p, request.cellSize, request.seed, undefined, kit);
  return (
    !!bounds &&
    !!stockSpill(
      { ...p, ...(wanted.region && { region: wanted.region }) },
      bounds,
      request.cellSize,
      request.size,
      mask,
      -1,
    )
  );
}

/** @param draft - Current branch after its provider/local-rule trial. @param ids - Retained identity bindings.
 * @param kit - Exact concrete storage/geometry interfaces. @returns Union of immutable old
 * obligations and new requirements, with physical capacity checked on both epochs together. */
export function joinSite(
  draft: Omit<SiteRecord, "plan">,
  ids: SiteIdentities,
  kit: SiteStockRegistry,
): Omit<SiteRecord, "plan"> {
  const previous = ids.site.record,
    base = previous.request,
    request = draft.request;
  const name = (role: string) => ids.bindings[role]?.slice(5) ?? role;
  ensure(
    base.seed === request.seed &&
      base.size === request.size &&
      base.cellSize === request.cellSize &&
      base.relief === request.relief &&
      base.vegetation === request.vegetation &&
      base.rivers === request.rivers &&
      base.lakes === request.lakes &&
      canonicalJson(base.style) === canonicalJson(request.style),
    "RejectedAssignment",
  );
  ensure(
    (request.features ?? []).every((f) =>
      base.features?.some((old) => canonicalJson(old) === canonicalJson(f)),
    ),
    "IncompleteContext",
  );
  const items = [...base.items],
    decisions = [...previous.decisions];
  for (const item of request.items) {
    const fixed = ids.fixed.get(item.id);
    if (fixed) ensure(covers(fixed, item, request, kit), "RejectedAssignment");
    else
      items.push({
        ...item,
        id: name(item.id),
        ...(item.joint && { joint: { ...item.joint, peer: name(item.joint.peer) } }),
      });
  }
  for (const choice of draft.decisions) {
    const id = name(choice.id);
    const index = decisions.findIndex((d) => d.id === id);
    const prior = decisions[index];
    const supports = choice.supports.map((s) => ({ ...s, source: name(s.source) }));
    if (!prior) decisions.push({ ...choice, id, supports });
    else
      decisions[index] = {
        ...prior,
        uses: [
          ...new Set([
            ...prior.uses,
            ...choice.uses,
            ...kit.policy.uses.filter((u) => u.type === choice.requested).map((u) => u.type),
          ]),
        ].sort(),
        supports: union(prior.supports, supports),
      };
  }
  const edges = union(previous.edges, siteEdges(draft.edges, ids));
  const links = union(
    base.links,
    request.links.map((l) => ({ ...l, from: name(l.from), to: name(l.to) })),
  );
  const fitted = pairStations(
    items,
    edges.map((e) => ({ from: e.from.slice(5), to: e.to.slice(5), kind: "near", distance: 5 })),
    base.cellSize,
    kit,
    links,
  );
  if (typeof fitted === "string") throw new ProjectionFault(fitted);
  ensure(
    fitted.reduce((words, item) => words + (item.centreMask?.length ?? 0), 0) <=
      centreMaskWordLimit,
    "BudgetExceeded",
  );
  const oldItems = new Map(base.items.map((p) => [p.id, p]));
  ensure(
    fitted.every(
      (p) => !oldItems.has(p.id) || canonicalJson(oldItems.get(p.id)) === canonicalJson(p),
    ),
    "RejectedAssignment",
  );
  const featureLinks = union(
    base.featureLinks ?? [],
    (request.featureLinks ?? []).map((l) => ({ ...l, role: name(l.role) })),
  );
  const populations = union(
    base.populations ?? [],
    (request.populations ?? []).map((g) => ({
      ...g,
      ids: g.ids.map(name),
      members: g.members.map(name),
    })),
  );
  const typeLimits = union(base.typeLimits ?? [], request.typeLimits ?? []);
  const measurements = mergeSiteMeasurements(
    base.measurements,
    request.measurements?.map((demand) => ({ ...demand, role: name(demand.role) })),
  );
  ensure(measurements.length <= siteMeasuredLimit, "BudgetExceeded");
  return {
    request: {
      ...base,
      items: fitted,
      samples: union(base.samples, request.samples),
      links,
      ...(featureLinks.length && { featureLinks }),
      ...(populations.length && { populations }),
      ...(typeLimits.length && { typeLimits }),
      ...(measurements.length && { measurements }),
    },
    decisions,
    edges,
  };
}
