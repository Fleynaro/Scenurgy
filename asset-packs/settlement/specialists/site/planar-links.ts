import type { GenerationIR, RequestShape, Term } from "@scenurgy/contracts";
import { siteRelations, siteRoot } from "@scenurgy/settlement-pack";
import type { SiteLink, SiteRequest } from "@scenurgy/settlement-pack";
import { isSitePopulationSource } from "./populations";
import { ensure } from "./survey";

/** @param operation - Exact installed predicate. @returns A plain survey
 * relation, never a named approach, river crossing or service surrogate. */
export const planarSiteKind = (operation: string) =>
  siteRelations.find((kind) => "site:" + kind === operation);

/** @param term - Command-local role, not an entity property or a formula.
 * @returns Its original endpoint identity. */
function endpoint(term?: Term) {
  ensure(term?.kind === "role" && !term.path.length);
  return term.ref;
}

/** @param kind - The ordinary planar predicate. @param args - Bare typed
 * operands. @param roles - The relevant input or expanded local roster.
 * @returns The same directed, cell-unit requirement for live and cold use. */
export function planarSiteLink(
  kind: SiteLink["kind"],
  args: readonly Term[],
  roles: ReadonlySet<string>,
): SiteLink {
  const from = endpoint(args[0]),
    to = endpoint(args[1]),
    limit = args[2];
  ensure(
    roles.has(from) &&
      roles.has(to) &&
      limit?.kind === "literal" &&
      typeof limit.value === "number" &&
      limit.value >= 0 &&
      (kind !== "connect" || limit.value === 1),
  );
  return { kind, from, to, distance: limit.value };
}

/** @param graph - A declared network shape. @param roles - Original local
 * roster (or selected members for an independently grounded network).
 * @returns The ordered ground-port demands; no route search or witness. */
export function planarSiteNetwork(
  graph: RequestShape | undefined,
  roles: ReadonlySet<string>,
): SiteLink[] {
  ensure(graph?.kind === "graph" && !graph.directed && graph.nodes.every((id) => roles.has(id)));
  return graph.edges.map(({ from, to }) => ({ from, to, kind: "connect", distance: 1 }));
}

/** @param link - An unqualified planar link. @returns Its exact values and
 * operand order; two identical hard obligations may share the same witness. */
function linkKey({ kind, from, to, distance }: SiteLink) {
  return JSON.stringify([kind, from, to, distance]);
}

/** @param ir - Authenticated original typed birth, not the prepared request.
 * @param request - Validated finite layout requirements to check again.
 * A physically valid plan still needs the explicit authored predicates:
 * retaining a different cutoff or an equally traversable reverse route
 * cannot replace them. Do not infer a group's instances or dynamic rule
 * activation here; those need their own exact source and choice proof.
 */
export function checkDirectPlanarLinks(ir: GenerationIR, request: SiteRequest) {
  const roles = new Set<string>(ir.entities.filter((r) => r.type !== siteRoot).map((r) => r.id));
  const quantified = new Set<string>();
  for (const { expression } of ir.constraints)
    if (expression.kind === "call" && isSitePopulationSource(expression.op))
      quantified.add(endpoint(expression.args[0]));
  // A qualified link may terminate at another opening or require a crossing.
  // It is not an interchangeable witness for the command's default ports.
  const saved = new Set(
    request.links
      .filter(({ via, terminals }) => via === undefined && terminals === undefined)
      .map(linkKey),
  );
  for (const { expression, strength } of ir.constraints) {
    if (expression.kind !== "call") continue;
    const { op, args } = expression;
    const kind = planarSiteKind(op);
    if (kind) {
      ensure(strength === "hard");
      const link = planarSiteLink(kind, args, roles);
      if (!quantified.has(link.from) && !quantified.has(link.to))
        ensure(saved.has(linkKey(link)), "RejectedAssignment");
    } else if (op === "site:network") {
      const shape = args[0];
      ensure(strength === "hard" && shape?.kind === "shape");
      // The initial population compiler does not accept a group inside this
      // explicit edge graph. The different walknet operation expands rosters.
      for (const link of planarSiteNetwork(ir.shapes[shape.shape], roles))
        ensure(saved.has(linkKey(link)), "RejectedAssignment");
    }
  }
}
