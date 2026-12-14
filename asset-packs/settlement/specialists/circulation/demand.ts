import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId, GenerationIR, LocalId, Term, Vec3 } from "@scenurgy/contracts";
import { projectProviderAlternatives } from "@scenurgy/solver";
import type { ProviderAlternative } from "@scenurgy/solver";
import type { GenerationUnresolved } from "@scenurgy/generation";
import { circulationUses, q } from "../../semantics/rules/circulation.rules";
import { joinPorts, type Join } from "./joins";
import type { CirculationInstallation } from "./catalog";
import { measuredPortOffset } from "./parts";
import type { PartProvider, PartSize } from "./parts";

/** Each dimension is in metres at the admission boundary; physical specialists use mm. */
export interface Box {
  readonly min: Vec3;
  readonly max: Vec3;
}
export interface Demand {
  readonly role: LocalId;
  readonly bounds: Box;
  readonly point?: Vec3;
  readonly size: Partial<PartSize>;
  readonly setback: number;
  readonly uses: readonly string[];
}
export interface Edge {
  readonly kind: Join;
  readonly from: LocalId;
  readonly to: LocalId;
}
export interface Offer extends ProviderAlternative {
  readonly role: LocalId;
  readonly owner?: DurableId;
  readonly fixed?: { readonly x: number; readonly z: number; readonly mounted: boolean };
  readonly link: PartProvider;
  readonly cost: number;
  readonly size: PartSize;
}
export interface Plan {
  readonly demands: readonly Demand[];
  readonly edges: readonly Edge[];
  readonly domains: readonly (readonly Offer[])[];
  readonly offerGap?: "Unsupported" | "IncompleteContext";
}
export const owner = (id: string) => parseDurableId("construction:" + id, "");
export const refusals = (reason: GenerationUnresolved["reason"]): GenerationUnresolved => ({
  kind: "Unresolved",
  reason,
});
const direct = (term?: Term) => (term?.kind === "role" && !term.path.length ? term.ref : undefined);
const metric = (term?: Term) =>
  term?.kind === "quantity" && term.value.unit === "m" && term.value.value >= 0
    ? 1000 * term.value.value
    : undefined;
const point = (f: (i: 0 | 1 | 2) => number): Vec3 => [f(0), f(1), f(2)];
export const intersect = (a: Box, b: Box): Box => ({
  min: point((i) => Math.max(a.min[i], b.min[i])),
  max: point((i) => Math.min(a.max[i], b.max[i])),
});
const join = (op: string): op is Join => Object.hasOwn(joinPorts, op);

/** Project the solver's actual closure without requiring a fixture's role count, graph or
 * naming. Every positive goal must have a compatible supplier in this particular closure.
 * Unread hard requirements and unsupported intent stay unresolved before surveying terrain. */
export function projectConstruction(
  ir: GenerationIR,
  installed: CirculationInstallation,
): Plan | GenerationUnresolved {
  if (ir.entities.length > 12 || ir.constraints.length > 128) return refusals("BudgetExceeded");
  if (
    !ir.entities.length ||
    ir.rules.length ||
    ir.overrides.length ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    ir.entities.some((r) => r.subject !== undefined)
  )
    return refusals("Unsupported");
  const demands = new Map<LocalId, Demand>(
    ir.entities.map((r) => [
      r.id,
      { role: r.id, bounds: ir.scope, size: {}, setback: 0, uses: [] },
    ]),
  );
  const edges = new Map<string, Edge>(),
    goals = new Set<string>();
  for (const constraint of ir.constraints) {
    const e = constraint.expression;
    if (constraint.strength !== "hard" || e.kind !== "call") return refusals("Unsupported");
    const [a, b] = e.args,
      op = e.op,
      root = circulationUses.find((u) => q(u.goal) === op);
    if (root) {
      goals.add(q(root.use));
      continue;
    }
    const role = direct(a),
      d = role && demands.get(role);
    if (!role || !d) return refusals("Unsupported");
    if (join(op)) {
      const target = direct(b);
      if (!target || !demands.has(target) || target === role) return refusals("RejectedAssignment");
      edges.set(op + "/" + role + "/" + target, { kind: op, from: role, to: target });
      continue;
    }
    if (circulationUses.some((u) => q(u.use) === op)) {
      demands.set(role, { ...d, uses: [...new Set([...d.uses, op])] });
      continue;
    }
    if (op === q("within") || op === q("at")) {
      const shape = b?.kind === "shape" && ir.shapes[b.shape];
      if (op === q("within") && shape && shape.kind === "volume")
        demands.set(role, { ...d, bounds: intersect(d.bounds, shape) });
      else if (op === q("at") && shape && shape.kind === "point") {
        if (d.point && d.point.some((v, i) => v !== shape.position[i]))
          return refusals("RejectedAssignment");
        demands.set(role, { ...d, point: shape.position });
      } else return refusals("Unsupported");
      continue;
    }
    const value = metric(b);
    if (value === undefined || !Number.isFinite(value)) return refusals("Unsupported");
    if (op === q("setback")) demands.set(role, { ...d, setback: Math.max(d.setback, value) });
    else {
      const key = op === q("width") ? "width" : op === q("length") ? "length" : undefined;
      if (!key) return refusals("Unsupported");
      if (value <= 0 || value > 64000 || (d.size[key] !== undefined && d.size[key] !== value))
        return refusals("RejectedAssignment");
      demands.set(role, { ...d, size: { ...d.size, [key]: value } });
    }
  }
  const all = [...demands.values()];
  if ([...goals].some((goal) => !all.some((d) => d.uses.includes(goal))))
    return refusals("Unsupported");
  const domains: (readonly Offer[])[] = [],
    links = new Map(installed.links.map((link) => [link.id, link])),
    joins = [...edges.values()];
  let offerGap: Plan["offerGap"];
  for (const role of ir.entities) {
    const d = demands.get(role.id);
    if (!d || d.bounds.min.some((v, i) => v > (d.bounds.max[i] ?? -Infinity)))
      return refusals("RejectedAssignment");
    const output =
      role.design &&
      installed.metadata.resolve(role.design, "design", ir.context, "/design").design?.type;
    const projected = projectProviderAlternatives<Pick<Offer, "role" | "link" | "size" | "cost">>(
      installed.metadata,
      ir.context,
      role.type,
      { maxOffers: 64, maxInspected: 128, ...(output && { output }) },
      (offer) => {
        const link = links.get(offer.provider);
        if (!link || link.type !== offer.type) return "Unsupported";
        if (
          (d.uses.includes(q("crossesWater")) && !link.crossesWater) ||
          (role.design && role.design !== link.id + ".design") ||
          d.uses.some(
            (op) =>
              !circulationUses.some(
                (u) => q(u.use) === op && installed.metadata.isSubtype(link.type, q(u.type)),
              ),
          ) ||
          (["width", "length"] as const).some(
            (k) =>
              d.size[k] !== undefined &&
              d.size[k] !== link.size[k] &&
              !link.parameters?.includes(k),
          )
        )
          return "RejectedAssignment";
        const size = { ...link.size, ...d.size },
          ports = link.ports(size);
        if (
          joins.some(
            (e) =>
              (e.from === role.id &&
                measuredPortOffset(ports[joinPorts[e.kind][0]]) === undefined) ||
              (e.to === role.id && measuredPortOffset(ports[joinPorts[e.kind][1]]) === undefined),
          )
        )
          return "RejectedAssignment";
        return { role: role.id, link, size, cost: link.cost };
      },
    );
    if (projected.kind === "Unresolved") return refusals(projected.reason);
    if (projected.gap === "IncompleteContext" || offerGap === undefined) offerGap = projected.gap;
    domains.push(projected.offers);
  }
  return { demands: all, edges: joins, domains, ...(offerGap && { offerGap }) };
}
