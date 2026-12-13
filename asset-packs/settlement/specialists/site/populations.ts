import { localSide } from "./regional";
import type { Catalog, GenerationIR, LocalId, Term } from "@scenurgy/contracts";
import { rolePopulations } from "@scenurgy/solver";
import type { Multiplicity } from "@scenurgy/solver";
import { parseLocalId } from "@scenurgy/contracts";
import type { SitePopulation, SiteStockRegistry } from "@scenurgy/settlement-pack";
import { parcelCells, siteRoot } from "@scenurgy/settlement-pack";
import { groundWalkNetwork, walkNetworkSource } from "./walk-network";
import { ensure, gridRatio, ProjectionFault, Survey, type ProjectionBudget } from "./survey";

/** @param t - One normalized, unitless scalar.
 * @returns Its nonnegative magnitude, before integer-domain intersection. */
function scalar(t?: Term) {
  ensure(
    t?.kind === "literal" &&
      typeof t.value === "number" &&
      Number.isFinite(t.value) &&
      t.value >= 0,
  );
  return t.value;
}
/** @param t - Direct variable without a property projection. @returns Declared identity. */
function role(t?: Term) {
  ensure(t?.kind === "role" && !t.path.length);
  return t.ref;
}

/** @param op - Typed operation. @returns Whether its first operand
 * declares a population rather than one fixed request-local role. */
export const isSitePopulationSource = (op: string) =>
  ["site:count", "site:density", "site:include", "site:coverage"].includes(op);

/** @param ir - Authenticated original command. The kernel receives whole, typed variables,
 * never slot names inferred from a label or an expanded inventory from the client.
 * @param catalog - Installed type lattice for named membership.
 * @param budget - Shared geometric work for every measured parcel in this delivery.
 * @param debit - Charges both accepted and discarded logical branches to the same limit.
 * @param selected - Optional recorded cardinalities. Replay their exact inventory without enumerating alternatives.
 * @returns Quantity alternatives. Density means instances per hectare of the intersected
 * survey parcel before subtracting water, roads or exclusion paint. Those still constrain
 * feasibility. Reject unsupported variable capture rather than rewriting local rule scope. */
export function* sitePopulations(
  input: GenerationIR,
  catalog: Catalog,
  stock: SiteStockRegistry,
  budget: ProjectionBudget,
  debit: (units: number) => void,
  selected?: ReadonlyMap<string, number>,
): Generator<{ ir: GenerationIR; groups: readonly SitePopulation[] }> {
  const { ir, demands } = walkNetworkSource(input, debit);
  const declarations = ir.constraints.filter(
    (c) => c.expression.kind === "call" && isSitePopulationSource(c.expression.op),
  );
  if (!declarations.length) {
    ensure(!selected?.size);
    yield { ir: groundWalkNetwork(ir, demands, [], debit), groups: [] };
    return;
  }
  const roles = new Map(ir.entities.map((r) => [r.id, r]));
  const groups = new Map<LocalId, Multiplicity>();
  const occupied = new Map<LocalId, readonly [number, number]>();
  const members = new Set<LocalId>();
  const rest = ir.constraints.filter(
    (c) => c.expression.kind !== "call" || !isSitePopulationSource(c.expression.op),
  );
  const spacing = rest.find(
    (c) => c.expression.kind === "call" && c.expression.op === "site:resolution",
  )?.expression;
  const step = spacing?.kind === "call" ? scalar(spacing.args[0]) : 4;
  const survey = new Survey(localSide(ir, step), step, budget);
  // Before grounding, a floor dependency can also bring its physical mate
  // inside. Neither a subcell spread nor a shared cell is yet known. Only the
  // participating service types need wider *candidate* cardinality bounds.
  const mounted = new Set(
    stock.policy.contacts.filter((c) => c.interior?.coverage).map((c) => c.dependency),
  );
  const flexible = new Set(mounted);
  for (const { source, target } of stock.ports) {
    if (mounted.has(source)) flexible.add(target);
    if (mounted.has(target)) flexible.add(source);
  }
  const areas = new Map<LocalId, number>();
  const area = (id: LocalId) => {
    const cached = areas.get(id);
    if (cached !== undefined) return cached;
    let bounds: readonly [number, number, number, number] = [
      0,
      0,
      survey.size - 1,
      survey.size - 1,
    ];
    let mask: number[] | undefined;
    for (const { expression: t } of rest) {
      if (t.kind !== "call" || t.op !== "site:inside" || role(t.args[0]) !== id) continue;
      const geom = t.args[1];
      ensure(geom?.kind === "shape");
      const shape = ir.shapes[geom.shape];
      ensure(shape);
      if (shape.kind === "volume") bounds = survey.bounds(shape, bounds);
      else {
        const cells = survey.region(shape);
        const previous = new Set(mask);
        mask = mask ? cells.filter((i) => previous.has(i)) : cells;
      }
    }
    const [x, z, u, v] = bounds;
    const cells = mask
      ? mask.filter(
          (i) =>
            i % survey.size >= x &&
            i % survey.size <= u &&
            Math.floor(i / survey.size) >= z &&
            Math.floor(i / survey.size) <= v,
        ).length
      : (u - x + 1) * (v - z + 1);
    areas.set(id, cells);
    return cells;
  };
  const ids = new Set(ir.constraints.map((c) => c.id));
  let next = 0;
  const quantified = new Set<LocalId>();
  for (const { strength, expression: t } of declarations) {
    ensure(strength === "hard" && t.kind === "call");
    const id = role(t.args[0]),
      r = roles.get(id);
    ensure(
      r &&
        r.type !== siteRoot &&
        !r.subject &&
        !r.worldRef &&
        !r.design &&
        r.reuse !== "existing-only",
    );
    const g = groups.get(id) ?? { role: id, min: 1, max: 80, members: [] };
    if (t.op === "site:include") {
      const child = role(t.args[1]),
        specific = roles.get(child);
      ensure(
        specific && child !== id && catalog.isSubtype(specific.type, r.type),
        "RejectedAssignment",
      );
      if (g.members.includes(child)) continue;
      ensure(!members.has(child), "Unsupported");
      // A concrete member inherits the group's requested activity. Merely
      // matching the subtype would let a named idle implementation evade its rules.
      const use = stock.policy.uses.find((u) => u.type === r.type);
      if (use && specific.type !== r.type) {
        let marker: LocalId;
        do {
          marker = parseLocalId("membership." + String(++next), "");
        } while (ids.has(marker));
        ids.add(marker);
        const member = t.args[1];
        ensure(member);
        rest.push({
          id: marker,
          strength: "hard",
          expression: {
            kind: "call",
            op: use.operation,
            args: [member],
            domain: { kind: "boolean" },
          },
        });
      }
      members.add(child);
      groups.set(id, { ...g, members: [...g.members, child] });
      continue;
    }
    const lo = scalar(t.args[1]),
      hi = scalar(t.args[2]);
    ensure(lo <= hi, "RejectedAssignment");
    let lower = lo,
      upper = hi;
    if (t.op === "site:density") {
      const hectares = (area(id) * step * step) / 10000;
      lower *= hectares;
      upper *= hectares;
    } else if (t.op === "site:coverage") {
      ensure(hi <= 1);
      const cells = area(id),
        prior = occupied.get(id) ?? [0, cells];
      const required = Math.max(prior[0], Math.ceil(gridRatio(lo * cells)));
      const allowed = Math.min(prior[1], Math.floor(gridRatio(hi * cells)));
      ensure(required <= allowed, "RejectedAssignment");
      occupied.set(id, [required, allowed]);
      // The available suppliers can differ in area. This relaxation eliminates only
      // impossible counts. Every joint choice is measured again after binding.
      const suppliers = stock.rows.filter((s) => catalog.isSubtype(s.type, r.type));
      const sizes = suppliers.map((s) => {
        // Metric suppliers describe their minimum pad in metres; their bare
        // cell floors are only lower guards. Using those floors as area can
        // eliminate all feasible counts before the first candidate is tried.
        const { width, depth } = parcelCells(s, step);
        return width * depth;
      });
      ensure(sizes.length);
      if (suppliers.some((s) => s.services.some((t) => flexible.has(t)))) {
        // Count and density still intersect as usual. The paired branch rechecks
        // ordinary members and the geometric reader counts actual shared cells.
        lower = 1;
        upper = allowed ? 80 : 0;
      } else {
        lower = required / Math.max(...sizes);
        upper = allowed / Math.min(...sizes);
      }
    } else ensure(Number.isSafeInteger(lo) && Number.isSafeInteger(hi) && lo >= 1);
    const min = Math.max(g.min, Math.ceil(gridRatio(lower)));
    const max = Math.min(g.max, Math.floor(gridRatio(upper)));
    ensure(min <= 80, "BudgetExceeded");
    ensure(min <= max, "RejectedAssignment");
    quantified.add(id);
    groups.set(id, { ...g, min, max });
  }
  ensure(groups.size <= 80, "BudgetExceeded");
  for (const [key, g] of groups) {
    ensure(quantified.has(key) && !members.has(key));
    ensure(g.members.length <= g.max, "RejectedAssignment");
  }
  // Ground predicates only. A graph endpoint or lexical variable needs its own
  // quantifier semantics, never accidentally bind it to the first materialized role.
  ensure(!ir.rules.some((r) => groups.has(r.collection.owner)));
  const captures = (t: Term): boolean => {
    if (t.kind === "role") return groups.has(t.ref);
    if (t.kind === "collection") return groups.has(t.owner);
    if (t.kind === "call") return t.args.some(captures);
    return t.kind === "quantifier" && (captures(t.collection) || captures(t.predicate));
  };
  for (const r of ir.rules)
    ensure(!(r.guard && captures(r.guard)) && !r.derive.some((c) => captures(c.expression)));
  for (const s of Object.values(ir.shapes))
    if (s.kind === "graph") ensure(!s.nodes.some((n) => groups.has(n)));
  for (const c of rest)
    ensure(
      c.expression.kind === "call" &&
        c.expression.args.every((a) => a.kind === "role" || !captures(a)),
    );
  const ordered = [...groups.values()].sort((a, b) => (a.role < b.role ? -1 : 1));
  // Restrict the enumerator, not the original declaration. Stable identities and
  // universal role products then follow the same rules as in the winning branch.
  if (selected) ensure(selected.size === ordered.length);
  const exact = selected
    ? ordered.map((g) => {
        const count = selected.get(g.role);
        ensure(count !== undefined && count >= g.min && count <= g.max);
        return { ...g, min: count, max: count };
      })
    : ordered;
  try {
    for (const proposal of rolePopulations(
      { ...ir, constraints: rest },
      exact,
      80 + Number(ir.entities.some((e) => e.type === siteRoot)),
      debit,
    )) {
      const populations = proposal.groups.map((g) => {
        const bounds = occupied.get(g.role);
        const declaration = selected ? groups.get(g.role) : undefined;
        const actual = declaration ? { ...declaration, ids: g.ids } : g;
        return bounds ? { ...actual, occupied: bounds } : actual;
      });
      yield {
        ir: groundWalkNetwork(proposal.ir, demands, populations, debit),
        groups: populations,
      };
    }
  } catch (e) {
    if (e instanceof RangeError) throw new ProjectionFault("BudgetExceeded");
    throw e;
  }
}
