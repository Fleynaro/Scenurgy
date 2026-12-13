import { canonicalJson, type GenerationIR } from "@scenurgy/contracts";
import { siteRoot, supportRelation, type SiteStockRegistry } from "@scenurgy/settlement-pack";
import type { SiteDelta, SiteRecord } from "./history";
import { ensure } from "./survey";

/** @param ir - Authenticated later request. @param stock - Pinned service vocabulary.
 * @param revision - Same captured head the verifier will race against.
 * Only a use/edge on explicit existing identities is an ordinary retained update. */
export function admitSourceCoreAppend(
  ir: GenerationIR,
  stock: SiteStockRegistry,
  revision: number,
) {
  const roles = new Set(ir.entities.map((role) => role.id));
  const bindings = new Set(ir.entities.map((role) => role.worldRef));
  ensure(
    ir.expectedRevision === revision &&
      !ir.rules.length &&
      bindings.size === roles.size &&
      ir.entities.filter((role) => role.type === siteRoot).length === 1 &&
      ir.entities.every(
        (role) =>
          role.reuse === "existing-only" &&
          role.worldRef?.startsWith("site:") &&
          !role.subject &&
          !role.design,
      ) &&
      ir.constraints.length > 0 &&
      ir.constraints.every(
        ({ strength, expression }) =>
          strength === "hard" &&
          expression.kind === "call" &&
          !expression.connective &&
          (expression.op === supportRelation
            ? expression.args.length === 2
            : expression.args.length === 1 &&
              stock.policy.uses.some((use) => use.operation === expression.op)) &&
          expression.args.every(
            (arg) => arg.kind === "role" && !arg.path.length && roles.has(arg.ref),
          ),
      ),
  );
}

const same = (a: unknown, b: unknown) => a === b || canonicalJson(a) === canonicalJson(b);

/** @param prior - Independently checked birth or preceding append.
 * @param next - Cumulative proposed facts, not a fresh genesis proof.
 * @param delta - Bound aliases from the exact World receipt. @param ground - Original surface ID.
 * The writer and cold re-encoder impose the same small delta: no geometry,
 * count, rule, alternative or source may be created by the retained path. */
export function checkSourceCoreAppend(
  prior: SiteRecord,
  next: SiteRecord,
  delta: SiteDelta,
  ground: string,
) {
  const { links: oldLinks, ...oldRequest } = prior.request;
  const { links, ...request } = next.request;
  const bindings = Object.values(delta.bindings);
  const scope = new Set<string>(bindings);
  const owners = new Set(prior.request.items.map((p) => "site:" + p.id));
  const terrain = "site:" + ground;
  ensure(
    next.siteSource === undefined &&
      scope.size === bindings.length &&
      scope.has(terrain) &&
      bindings.every((id) => id === terrain || owners.has(id)) &&
      same(prior.plan, next.plan) &&
      same(oldRequest, request),
    "RejectedAssignment",
  );
  // No new support proof at all can enter this appendix. The original
  // normalized birth and its chosen rule formals remain authoritative.
  let change = false;
  ensure(next.decisions.length === prior.decisions.length, "RejectedAssignment");
  for (const [index, decision] of next.decisions.entries()) {
    const old = prior.decisions[index];
    ensure(
      old &&
        old.id === decision.id &&
        old.requested === decision.requested &&
        same(old.supports, decision.supports) &&
        old.uses.every((use) => decision.uses.includes(use)) &&
        same(decision.uses, [...new Set(decision.uses)].sort()),
      "RejectedAssignment",
    );
    if (decision.uses.length > old.uses.length) {
      ensure(scope.has("site:" + decision.id), "RejectedAssignment");
      change = true;
    }
  }
  ensure(
    change &&
      same(prior.edges, next.edges.slice(0, prior.edges.length)) &&
      same(oldLinks, links.slice(0, oldLinks.length)),
    "RejectedAssignment",
  );
  const heldEdges = new Set(prior.edges.map((edge) => canonicalJson(edge)));
  const issuedRadii = new Set<string>();
  for (const [index, edge] of next.edges.entries()) {
    const local = scope.has(edge.from) && scope.has(edge.to) && edge.relation === supportRelation;
    if (index >= prior.edges.length) {
      const key = canonicalJson(edge);
      ensure(local && !heldEdges.has(key), "RejectedAssignment");
      heldEdges.add(key);
    }
    if (local)
      issuedRadii.add(
        canonicalJson({
          kind: "near",
          from: edge.from.slice(5),
          to: edge.to.slice(5),
          distance: 5,
        }),
      );
  }
  const heldLinks = new Set(oldLinks.map((link) => canonicalJson(link)));
  for (const link of links.slice(oldLinks.length)) {
    const key = canonicalJson(link);
    ensure(!heldLinks.has(key) && issuedRadii.has(key), "RejectedAssignment");
    heldLinks.add(key);
  }
}
