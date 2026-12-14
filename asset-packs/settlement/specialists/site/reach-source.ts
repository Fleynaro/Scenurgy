import { portalOperation, portalLink, supportsPortalLinks } from "./portals";
import { walkPairKey } from "./walk-network";
import { projectZonePaint } from "./zone-paint";
import { canonicalJson } from "@scenurgy/contracts";
import type { GenerationIR, Term } from "@scenurgy/contracts";
import type { SiteLink, SiteRequest, SiteItem } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "./installation";
import { projectRegions } from "./regional";
import { projectFeatures } from "./features";
import { call } from "./local-rules";
import { sitePopulations } from "./populations";
import { ensure, Survey, type ProjectionBudget } from "./survey";

/** @param ir - Authenticated pre-expansion input, not the worker request.
 * @param request - Committed projection. @param kit - Installed stock and authority.
 * Recompute exact memberships from the admitted quantity declarations, then masks,
 * dry-gate roles and route identities. A map of plausible bridge coordinates alone
 * cannot justify a broader territory or the wrong user of a deck. */
export function checkReachSource(ir: GenerationIR, request: SiteRequest, kit: SiteInstallation) {
  ensure(
    request.crossings
      ? kit.reaches
      : kit.promenades ||
          kit.packedFloors ||
          kit.strata ||
          kit.walkNetworks ||
          supportsPortalLinks(kit.metadata),
  );
  const budget: ProjectionBudget = { remaining: 2_000_000, regions: new WeakMap() };
  let work = 100_000;
  const result = sitePopulations(
    ir,
    kit.metadata,
    kit.stock,
    budget,
    (cost) => {
      work -= cost;
      ensure(work >= 0, "BudgetExceeded");
    },
    new Map(request.populations?.map((g) => [g.role, g.ids.length])),
  ).next();
  ensure(!result.done);
  const inventory = result.value;
  ensure(canonicalJson(inventory.groups) === canonicalJson(request.populations ?? []));
  const calls = inventory.ir.constraints.map(call);
  const shape = (term?: Term) => {
    ensure(term?.kind === "shape");
    const value = inventory.ir.shapes[term.shape];
    ensure(value);
    return value;
  };
  const scalar = (term?: Term) => {
    ensure(term?.kind === "literal" && typeof term.value === "number");
    return term.value;
  };
  const spacing = calls.filter((c) => c.op === "site:resolution");
  const step = spacing.length ? scalar(spacing[0]?.args[0]) : 4;
  ensure(step === request.cellSize && spacing.every((c) => scalar(c.args[0]) === step));
  const { size, frontages } = projectRegions(ir, step);
  ensure(
    size === request.size && canonicalJson(frontages) === canonicalJson(request.frontages ?? []),
  );
  const survey = new Survey(size, step, budget);
  const roles = new Set<string>(inventory.ir.entities.map((e) => e.id));
  const { features, crossings, links } = projectFeatures(calls, roles, (term) =>
    survey.region(shape(term)),
  );
  const ordered = (values: readonly unknown[]) =>
    canonicalJson(values.map((v) => canonicalJson(v)).sort());
  ensure(
    canonicalJson(features) === canonicalJson(request.features ?? []) &&
      canonicalJson(crossings) === canonicalJson(request.crossings ?? []) &&
      ordered(links) === ordered(request.featureLinks ?? []),
  );
  // A deck never reserves a river of its own. A reconstructed survey with
  // extra anonymous channels must not satisfy an unchanged source command.
  const land = calls.filter((c) => c.op === "site:land");
  const namedRivers = features.filter((f) => f.kind === "river").length;
  const namedLakes = features.filter((f) => f.kind === "lake").length;
  if (!land.length)
    ensure(
      request.rivers === namedRivers &&
        request.lakes === namedLakes &&
        request.relief === 0 &&
        request.vegetation === 0,
    );
  for (const { args } of land)
    ensure(
      request.relief === scalar(args[0]) &&
        request.vegetation === scalar(args[1]) &&
        request.rivers === namedRivers + scalar(args[2]) &&
        request.lakes === namedLakes + scalar(args[3]),
    );
  const routes: SiteLink[] = [];
  const parcels = new Map<string, Pick<SiteItem, "region" | "pin" | "allowedCells">>();
  // A dynamic rule adding a mask requires a separate grounded-rule replay, not
  // an inference from the worker's final placement. Decline that combination.
  ensure(
    !ir.rules.some((r) =>
      r.derive.some(
        (d) =>
          d.expression.kind === "call" &&
          (d.expression.op === "site:inside" || d.expression.op === "site:at"),
      ),
    ),
  );
  const zones = projectZonePaint(calls, shape, survey);
  for (const row of calls) {
    if (zones?.has(row)) continue;
    const { op, args } = row;
    const [a, b, c] = args;
    if (op === "site:paint") survey.field(shape(a));
    else if (op === "site:course") {
      ensure(b?.kind === "literal" && typeof b.value === "string");
      survey.course(shape(a), b.value);
    } else if (op === "site:at" || op === "site:inside") {
      ensure(a?.kind === "role" && !a.path.length);
      const old = parcels.get(a.ref) ?? {};
      const patch = shape(b);
      if (op === "site:at") {
        const pin = survey.pin(patch);
        ensure(!old.pin || canonicalJson(old.pin) === canonicalJson(pin));
        parcels.set(a.ref, { ...old, pin });
      } else if (patch.kind === "volume") {
        parcels.set(a.ref, { ...old, region: survey.bounds(patch, old.region) });
      } else {
        const mask = survey.region(patch);
        const before = new Set(old.allowedCells);
        const allowedCells = old.allowedCells ? mask.filter((i) => before.has(i)) : mask;
        ensure(allowedCells.length);
        parcels.set(a.ref, { ...old, allowedCells });
      }
    } else if (op === "reach:via" || op === "traverse:via") {
      ensure(
        a?.kind === "role" &&
          !a.path.length &&
          b?.kind === "role" &&
          !b.path.length &&
          a.ref !== b.ref &&
          c?.kind === "literal" &&
          typeof c.value === "string",
      );
      const via = c.value;
      ensure(
        op === "reach:via"
          ? crossings.some((d) => d.id === via)
          : features.some((f) => f.id === via && f.crossing),
      );
      routes.push({ kind: "connect", from: a.ref, to: b.ref, via, distance: 1 });
    }
  }
  // Re-read the original terminal operands after population expansion. A
  // plausible road or a second mouth cannot authorise a swapped endpoint.
  const named = calls
    .filter(({ op }) => op === portalOperation)
    .map(({ args }) => portalLink(args));
  if (named.length) ensure(supportsPortalLinks(kit.metadata));
  ensure(ordered(named) === ordered(request.links.filter((l) => l.terminals !== undefined)));
  if (kit.walkNetworks || supportsPortalLinks(kit.metadata)) {
    const required = new Set<string>();
    for (const { op, args } of calls) {
      if (op === "site:network") {
        const graph = shape(args[0]);
        ensure(graph.kind === "graph" && !graph.directed);
        for (const edge of graph.edges) required.add(walkPairKey(edge.from, edge.to));
      } else if (op === "site:connect") {
        const [from, to] = args;
        ensure(
          from?.kind === "role" && !from.path.length && to?.kind === "role" && !to.path.length,
        );
        required.add(walkPairKey(from.ref, to.ref));
      }
    }
    const recorded = new Set(
      request.links
        .filter((l) => l.kind === "connect" && l.via === undefined && l.terminals === undefined)
        .map((l) => walkPairKey(l.from, l.to)),
    );
    // A plausible road network is not evidence of the original command.
    // Neither dropping grounded links nor recording an unsolicited link is valid.
    ensure(recorded.size === required.size && [...required].every((key) => recorded.has(key)));
  }
  for (const item of request.items) {
    const mask = parcels.get(item.id);
    for (const key of ["region", "pin", "allowedCells"] as const)
      ensure(canonicalJson(mask?.[key] ?? null) === canonicalJson(item[key] ?? null));
    parcels.delete(item.id);
  }
  ensure(
    !parcels.size &&
      ordered([...survey.samples.values()]) === ordered(request.samples) &&
      ordered(routes) === ordered(request.links.filter((l) => l.via !== undefined)),
  );
}
