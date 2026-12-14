import { regionalTechnologySitePack, technologyAvailability } from "./technology";
import { projectRegionalContinuation, supportsRegionalContinuation } from "./regional-continuation";
import { projectRegions } from "./regional";
import { installedUrbanFootprint } from "../../site/regions/connection-identity";
import { frontageScopesConflict, frontageZoneLimit } from "../../site/regions/contracts";
import {
  socketTargets,
  checkSocketTargets,
  fittedServicePairs,
  type SocketTargets,
} from "./socket-source";
import { checkDirectPlanarLinks } from "./planar-links";
import { portalOperation, supportsPortalLinks } from "./portals";
import { componentGraphs, checkComponentGraphs } from "./topology";
import { walkNetworkOperation } from "./walk-network";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  defaultInputLimits,
  deriveSeedDigest,
} from "@scenurgy/contracts";
import type { Catalog, GenerationIR, WorldSeed } from "@scenurgy/contracts";
import type { SiteRequest } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "./installation";
import { siteContext, siteFrame } from "./catalog";
import { projectSite, type Offer } from "./planning";
import { ensure, ProjectionFault, type ProjectionBudget } from "./survey";
import { requestedPassage } from "../course/demand";
import { checkReachSource } from "./reach-source";
import {
  projectSiteMeasurements,
  recoverRetainedMeasurements,
  recoverSiteMeasurements,
  type RetainedMeasureSource,
} from "./measurement-source";
import type { RelationRecord } from "@scenurgy/world";
import type { SiteDecision } from "./decisions";
import {
  supportsCountedRelationalSiteSource,
  supportsFittedContactSource,
  supportsRelationalSiteSource,
} from "./relational-source-edition";
import { sitePopulations } from "./populations";
import {
  hasCountedRetainedSourceCore,
  hasDisjointSignedRetainedSourceCore,
  hasRetainedSourceCore,
  hasSignedRetainedSourceCore,
} from "./source-core";
import { admitSourceCoreAppend } from "./source-core-append";
import { siteConstructiveAuthority, siteLogicalLimit } from "./constructive";
import type { ConstructiveChoice } from "@scenurgy/solver";

/** Only a normalized ticket is a source. The solver's expanded roles, client
 * sketches, prompts, worker masks and untyped messages are not retained here. */
export interface TypedSiteSource {
  readonly ir: GenerationIR;
  readonly priorRevision: number;
  readonly ground: string;
  readonly choices?: readonly ConstructiveChoice[];
}
interface Origin {
  readonly priorRevision: number;
  readonly ground: string;
  readonly hash: string;
  readonly commandId: string;
  readonly world: string;
  readonly timeline: string;
  readonly catalog: string;
  readonly seed: WorldSeed;
}
const limits = { ...defaultInputLimits, maxBytes: 64 * 1024 };
const otherPopulationSources = new Set([
  "site:density",
  "site:coverage",
  walkNetworkOperation,
  "promenade:along",
]);

/** @param catalog - Exact known origin compiler. @returns Whether direct counts can be replayed. */
export const allowsCountedSiteSource = (catalog: Catalog) =>
  hasCountedRetainedSourceCore(catalog) || supportsCountedRelationalSiteSource(catalog);

/** Direct counts and named members use the ordinary multiplicity compiler.
 * Different survey-dependent or derived inventories need their own source agreement.
 * @param ir - Exact admitted roots, or the original authenticated saved typed ticket. */
function countedRelationalRoots(ir: GenerationIR) {
  ensure(
    !ir.constraints.some(
      (c) => c.expression.kind === "call" && otherPopulationSources.has(c.expression.op),
    ),
  );
}

/** @param ir - Authenticated original command. @param request - The committed body roster.
 * @param kit - Exact provider installation. @param budget - Shared survey projection work.
 * @param debit - Shared logical work account.
 * @returns One rebuilt inventory, not initially claimed keys, aliases, bounds or a search. */
function countedRelationalInventory(
  ir: GenerationIR,
  request: SiteRequest,
  kit: SiteInstallation,
  budget: ProjectionBudget,
  debit: (units: number) => void,
) {
  countedRelationalRoots(ir);
  const groups = request.populations ?? [];
  ensure(Array.isArray(groups) && groups.length <= 80, "RejectedAssignment");
  const selected = new Map<string, number>();
  for (const group of groups as readonly unknown[]) {
    ensure(group && typeof group === "object", "RejectedAssignment");
    const { role, ids } = group as Readonly<Record<string, unknown>>;
    ensure(
      typeof role === "string" &&
        !selected.has(role) &&
        Array.isArray(ids) &&
        ids.length >= 1 &&
        ids.length <= 80,
      "RejectedAssignment",
    );
    debit(1);
    selected.set(role, ids.length);
  }
  const candidate = sitePopulations(ir, kit.metadata, kit.stock, budget, debit, selected).next();
  ensure(
    !candidate.done &&
      (candidate.value.groups.length > 0 || candidate.value.ir === ir) &&
      canonicalJson(candidate.value.groups) === canonicalJson(groups),
    "RejectedAssignment",
  );
  return candidate.value;
}

/** @param ir - Original typed ticket. @param kit - Host admission capability.
 * Reject an oversized opt-in carrier before any worker or alternative search.
 * This budget applies to normalized typed data, not the length of input JSON.
 * @param revision - Generation's exact captured World head.
 * @returns Whether a paired measurement needs the exact replayable closure,
 * and whether a simple local birth may use an unrecorded scope alternative. */
export function admitSiteSource(ir: GenerationIR, kit: SiteInstallation, revision: number) {
  const successor = hasRetainedSourceCore(kit.metadata);
  const footprint = installedUrbanFootprint(kit, kit.metadata.lock);
  if (footprint)
    ensure(
      revision === 0 &&
        kit.regional &&
        !ir.rules.some(({ derive }) =>
          derive.some(
            ({ expression }) =>
              expression.kind === "call" &&
              /^(?:regional|urbanrims|urbanpairs|streetlanes|streetjunctions):/u.test(
                expression.op,
              ),
          ),
        ),
    );
  if (kit.metadata.packPin(regionalTechnologySitePack.namespace))
    ensure(
      revision === 0 &&
        !ir.rules.some((rule) =>
          rule.derive.some(
            (term) =>
              term.expression.kind === "call" && term.expression.op === technologyAvailability,
          ),
        ),
    );
  const decks = ir.constraints.some(
    (c) => c.expression.kind === "call" && c.expression.op === "reach:cross",
  );
  if (decks) ensure(kit.reaches);
  if (
    ir.constraints.some(
      (c) => c.expression.kind === "call" && c.expression.op === walkNetworkOperation,
    )
  )
    ensure(kit.walkNetworks);
  const portals = supportsPortalLinks(kit.metadata);
  const continuation = supportsRegionalContinuation(kit.metadata);
  if (continuation) ensure(revision === 0 && kit.regional);
  if (portals) ensure(revision === 0);
  if (kit.walkNetworks || portals)
    ensure(
      !ir.rules.some((r) =>
        r.derive.some(
          (c) =>
            c.expression.kind === "call" &&
            [walkNetworkOperation, "site:connect", "site:network", portalOperation].includes(
              c.expression.op,
            ),
        ),
      ),
    );
  if (
    ir.constraints.some(
      (c) => c.expression.kind === "call" && c.expression.op === "promenade:along",
    )
  )
    ensure(kit.promenades);
  if (
    ir.constraints.some((c) => c.expression.kind === "call" && c.expression.op === "strata:field")
  )
    ensure(kit.strata);
  // This reader can replay direct typed fields; it cannot infer the
  // truth of a dynamic geometry guard from a post-generation snapshot.
  if (kit.strata)
    ensure(
      !ir.rules.some((rule) =>
        rule.derive.some(
          (d) =>
            d.expression.kind === "call" &&
            ["strata:field", "site:paint", "site:course"].includes(d.expression.op),
        ),
      ),
    );
  const graphs = componentGraphs(ir, kit.metadata, kit.stock);
  const scoped = kit.stock.rows.some((r) => r.socketOperation);
  const fitted = supportsFittedContactSource(kit.metadata);
  let fittedContacts: SocketTargets | undefined;
  if (scoped) {
    // A worker must not be able to remove all requested sockets and
    // thereby turn the result into a legacy ticket lacking its source.
    ensure(revision === 0);
    const direct = socketTargets(ir, kit.stock, fitted);
    if (fitted) fittedContacts = direct;
  }
  const occupied = kit.stock.hasMeasurements && revision !== 0;
  if (occupied) ensure(ir.expectedRevision === revision, "RejectedAssignment");
  const measurements = projectSiteMeasurements(ir, kit.stock, undefined, occupied);
  const relational = supportsRelationalSiteSource(kit.metadata);
  // Recorded choices start from the original IR. Neither a legacy paired
  // measurement replay nor a World amendment can supply those same roots.
  if (relational)
    ensure(
      revision === 0 &&
        !kit.stock.hasMeasuredRules &&
        !measurements.some(({ peer }) => peer !== undefined),
    );
  if (successor) {
    ensure(!kit.stock.hasMeasurements && !decks);
    countedRelationalRoots(ir);
    if (hasDisjointSignedRetainedSourceCore(kit.metadata))
      ensure(
        !ir.rules.some(({ derive }) =>
          derive.some(
            ({ expression }) => expression.kind === "call" && expression.op.startsWith("regional:"),
          ),
        ),
      );
    if (revision !== 0) admitSourceCoreAppend(ir, kit.stock, revision);
  }
  if (supportsCountedRelationalSiteSource(kit.metadata)) countedRelationalRoots(ir);
  if (occupied) ensure(measurements.length > 0, "RejectedAssignment");
  if (
    !successor &&
    !relational &&
    !portals &&
    !kit.promenades &&
    !kit.packedFloors &&
    !kit.strata &&
    !kit.walkNetworks &&
    !continuation &&
    !footprint &&
    !kit.stock.hasMeasurements &&
    !decks &&
    !scoped &&
    !graphs.size
  )
    return {
      pairedMeasurement: false,
      freshScopeAlternative:
        revision === 0 &&
        !ir.rules.length &&
        !ir.constraints.some(
          ({ expression }) => expression.kind === "call" && expression.op.startsWith("regional:"),
        ),
    };
  try {
    canonicalJson(ir, limits);
  } catch (error) {
    if (error instanceof ContractFault && error.code === "BudgetExceeded")
      throw new ProjectionFault("BudgetExceeded");
    throw error;
  }
  return {
    pairedMeasurement: measurements.some(({ peer }) => peer !== undefined),
    freshScopeAlternative: false,
    fittedContacts,
  };
}

/** @param seed - Original World seed. @param providerVersion - Pinned terrain edition.
 * @returns The same deterministic survey seed on admission and replay. */
export async function siteSeed(seed: WorldSeed, providerVersion: string) {
  const hash = await deriveSeedDigest(seed, {
    feature: siteFrame,
    providerVersion,
    purpose: "land-and-placement",
    candidate: "0",
  });
  return parseInt(hash.slice(0, 8), 16);
}

/** @param request - Verified survey projection. @param kit - Exact readers.
 * @returns Whether reprojecting the original typed source requires a genesis carrier. */
export function genesisSiteSource(request: SiteRequest, kit: SiteInstallation) {
  return (
    supportsRelationalSiteSource(kit.metadata) ||
    supportsRegionalContinuation(kit.metadata) ||
    installedUrbanFootprint(kit, kit.metadata.lock) ||
    kit.strata === true ||
    kit.promenades === true ||
    kit.packedFloors === true ||
    kit.walkNetworks === true ||
    supportsPortalLinks(kit.metadata) ||
    kit.stock.hasMeasuredRules ||
    kit.stock.rows.some((r) => r.socketOperation) ||
    request.measurements?.some(({ peer }) => peer !== undefined) === true ||
    request.crossings !== undefined ||
    request.items.some((i) => kit.stock.form(i.form)?.graphOperation !== undefined)
  );
}

const ordinarySignedKeys = new Set(["id", "type", "min", "end", "count", "floors", "style"]);
const ordinarySignedRoots = new Set([
  "regional:survey",
  "regional:frontage",
  "regional:levels",
  "regional:palette",
]);

/** @param ir - Original untouched normalized command.
 * @param request - This exact branch before physical trial, or the reopened construction.
 * @param kit - Independently linked pin. @param birth - Authority of the initial survey.
 * A finite direct rectangle (or bounded disjoint rectangles) grants neither
 * remote continuation nor the right to change existing signed land. */
export function checkSiteCoreProjection(
  ir: GenerationIR,
  request: SiteRequest,
  kit: SiteInstallation,
  birth: boolean,
) {
  ensure(!genesisSiteSource(request, kit));
  const groups = request.frontages;
  const disjoint = hasDisjointSignedRetainedSourceCore(kit.metadata);
  if (groups === undefined) {
    if (disjoint)
      ensure(
        !ir.constraints.some(
          ({ expression }) => expression.kind === "call" && expression.op === "regional:frontage",
        ),
        "RejectedAssignment",
      );
    return;
  }
  ensure(
    birth &&
      kit.regional &&
      hasSignedRetainedSourceCore(kit.metadata) &&
      groups.length > 0 &&
      groups.length <= (disjoint ? frontageZoneLimit : 1) &&
      !request.populations?.length &&
      Array.from<unknown>(groups).every(
        (local) =>
          local !== null &&
          typeof local === "object" &&
          Object.keys(local).every((key) => ordinarySignedKeys.has(key)),
      ),
  );
  const roots = ir.constraints.filter(
    ({ expression }) => expression.kind === "call" && expression.op.startsWith("regional:"),
  );
  if (!disjoint) {
    // Preserve the exact signed 1.7 proof. Its meaning does not grow merely
    // because it shares the source ABI with the next compiled foundation.
    ensure(
      roots.filter(
        ({ expression, strength }) =>
          strength === "hard" &&
          expression.kind === "call" &&
          expression.op === "regional:frontage",
      ).length === 1,
    );
    return;
  }
  ensure(
    roots.every(
      ({ expression, strength }) =>
        strength === "hard" &&
        expression.kind === "call" &&
        !expression.connective &&
        ordinarySignedRoots.has(expression.op),
    ) &&
      groups.every((g, i) =>
        groups.every(
          (other, j) => j >= i || (other.id !== g.id && !frontageScopesConflict(g, other)),
        ),
      ),
  );
  // One input partition, not independently replaceable per-district tickets.
  // In particular, neither a grounded rule nor a decoded recipe can exchange
  // boxes/finishes or use a narrower surviving group as the source. The same
  // regional parser rechecks the original metre envelope, exact shape and
  // by-key attributes; its geometry still uses the shared district budget.
  ensure(
    canonicalJson(projectRegions(ir, request.cellSize).frontages) === canonicalJson(groups),
    "RejectedAssignment",
  );
}

/** @param request - Verified survey projection. @param kit - Exact readers.
 * @param birth - Dispatched first survey or independently indexed original surface binding.
 * @returns Whether the writer must retain the original typed intent under this edition.
 * Use the installation itself as the marker: stripping the carrier cannot look like a legacy save. */
export function needsSiteSource(request: SiteRequest, kit: SiteInstallation, birth: boolean) {
  return (
    (birth && hasRetainedSourceCore(kit.metadata)) ||
    kit.stock.hasMeasurements ||
    genesisSiteSource(request, kit)
  );
}

/** @param source - Optional original terrain carrier, never worker-authored.
 * @param request - Independent survey projection under test.
 * @param origin - Host ticket or actual World birth batch plus immutable seed.
 * @param proof - Exact directed services and decisions carried with the staged or restored batch.
 * @param account - Remaining logical work for this writer delivery, including discarded attempts.
 * @param retained - Exact previous checked physical state and this amendment’s receipt aliases.
 * @param kit - Pinned trusted installation, not a catalog supplied by the worker.
 * @param survey - Cumulative projection account for independently rechecking a paired tuple.
 * Match the original unexpanded IR; only then replay the operators' projections.
 * No assignment, provider alternative or placement search runs on cold restore. */
export async function checkSiteSource(
  source: TypedSiteSource | undefined,
  request: SiteRequest,
  origin: Origin,
  kit: SiteInstallation,
  proof: { readonly edges: readonly RelationRecord[]; readonly decisions: readonly SiteDecision[] },
  account?: Parameters<typeof recoverSiteMeasurements>[5],
  retained?: RetainedMeasureSource,
  survey?: ProjectionBudget,
) {
  const successor = hasRetainedSourceCore(kit.metadata);
  const birth = retained === undefined;
  if (!needsSiteSource(request, kit, birth)) {
    ensure(source === undefined);
    return;
  }
  const relational = supportsRelationalSiteSource(kit.metadata) || (successor && birth);
  ensure(source && Object.keys(source).length === (relational ? 4 : 3));
  const { ir, priorRevision, ground, choices } = source;
  ensure(relational ? Array.isArray(choices) : !Object.hasOwn(source, "choices"));
  // The initial ticket was typed, but a cold envelope is decoded from data.
  const header: { readonly schemaVersion: unknown; readonly op: unknown } = ir;
  ensure(
    priorRevision === origin.priorRevision &&
      ground === origin.ground &&
      header.schemaVersion === 1 &&
      header.op === "World.Generate" &&
      ir.commandId === origin.commandId &&
      ir.world === origin.world &&
      ir.timeline === origin.timeline &&
      ir.catalog === kit.metadata.lock &&
      ir.catalog === origin.catalog &&
      ir.effectiveSeed === origin.seed &&
      (ir.expectedRevision === undefined || ir.expectedRevision === priorRevision) &&
      ir.scope.frame === siteFrame &&
      canonicalJson(ir.context) === canonicalJson(siteContext),
  );
  ensure((await canonicalHash(ir, limits)) === origin.hash);
  if (successor) {
    ensure(birth && !kit.stock.hasMeasurements);
    checkSiteCoreProjection(ir, request, kit, birth);
    // The original, normalized birth is mandatory under the core pin. The
    // shape of a saved recipe cannot choose the mode or broaden these roots.
    admitSiteSource(ir, kit, priorRevision);
  }
  if (retained) {
    ensure(
      !genesisSiteSource(request, kit) &&
        !request.frontages &&
        priorRevision > 0 &&
        retained.revision === priorRevision + 1 &&
        ir.expectedRevision === priorRevision &&
        request.seed === retained.before.request.seed,
    );
    ensure(
      canonicalJson(recoverRetainedMeasurements(ir, kit.stock, retained)) ===
        canonicalJson(request.measurements ?? []),
    );
    return;
  }
  ensure(request.seed === (await siteSeed(ir.effectiveSeed, kit.pin.version)));
  if (supportsRegionalContinuation(kit.metadata)) ensure(priorRevision === 0 && kit.regional);
  if (installedUrbanFootprint(kit, kit.metadata.lock)) {
    // Keep the original birth contract, not merely the durable assignment.
    // A geometrically valid lot cannot compensate for removing its group
    // width, changing a role floor interval, or moving the obligation to a peer.
    admitSiteSource(ir, kit, priorRevision);
    ensure(
      canonicalJson(projectRegions(ir, request.cellSize).frontages) ===
        canonicalJson(request.frontages ?? []),
      "RejectedAssignment",
    );
  }
  if (
    kit.promenades ||
    kit.packedFloors ||
    kit.strata ||
    kit.walkNetworks ||
    supportsPortalLinks(kit.metadata) ||
    kit.stock.hasMeasurements
  )
    ensure(priorRevision === 0);
  const measured = recoverSiteMeasurements(ir, request, proof.edges, ground, kit, account);
  ensure(canonicalJson(measured.demands) === canonicalJson(request.measurements ?? []));
  const fittedContacts = supportsFittedContactSource(kit.metadata)
    ? socketTargets(ir, kit.stock, true)
    : undefined;
  if (relational || measured.closure) {
    const projection = survey ?? { remaining: 2_000_000, regions: new WeakMap() };
    const counted = allowsCountedSiteSource(kit.metadata);
    if (relational)
      ensure(
        priorRevision === 0 &&
          (counted || !request.populations?.length) &&
          !kit.stock.hasMeasuredRules &&
          !measured.closure,
      );
    let remaining = account?.remaining ?? siteLogicalLimit;
    const debit = (units: number) => {
      remaining -= units;
      account?.debit(units);
      ensure(remaining >= 0, "BudgetExceeded");
    };
    const inventory = counted
      ? countedRelationalInventory(ir, request, kit, projection, debit)
      : undefined;
    const closure = relational
      ? siteConstructiveAuthority(kit.stock).replay(
          inventory?.ir ?? ir,
          kit.metadata,
          remaining,
          debit,
          choices,
        )
      : measured.closure;
    ensure(closure);
    // A measured pair may be physically valid after moving a pinned body or
    // changing an axis. Recover only the exact saved offer tuple through the
    // ordinary semantic projection. No provider, pose or style search.
    const projected = projectSite(
      closure,
      kit.metadata,
      kit.stock,
      inventory?.groups ?? [],
      projection,
      undefined,
      fittedContacts,
    );
    if (projected.kind === "Unresolved") throw new ProjectionFault(projected.reason);
    const items = new Map(request.items.map((piece) => [piece.id, piece]));
    const rows: Offer[] = projected.domains.map((domain) => {
      const id = domain[0]?.role;
      const item = id && items.get(id);
      const matches = domain.filter((row) => {
        if (!item) return row.role === ground && !row.item;
        const mask = item.centreMask,
          other = row.palette?.centres;
        return (
          row.item?.form === item.form &&
          mask?.length === other?.length &&
          (!mask || mask.every((word, i) => word === other?.[i]))
        );
      });
      ensure(matches.length === 1 && matches[0], "RejectedAssignment");
      return matches[0];
    });
    const projectedRequest = projected.request(rows, request.seed);
    ensure(
      canonicalJson(projectedRequest) === canonicalJson(request) &&
        canonicalJson(projected.decisions) === canonicalJson(proof.decisions) &&
        (!relational ||
          (projected.ground === ground &&
            canonicalJson(projected.edges) === canonicalJson(proof.edges))),
      "RejectedAssignment",
    );
  }
  projectRegionalContinuation(ir, kit, request);
  checkComponentGraphs(ir, request, kit.stock, kit.metadata);
  if (kit.stock.rows.some((r) => r.socketOperation)) {
    ensure(priorRevision === 0);
    checkSocketTargets(ir, kit.stock, request.items);
    // The legacy socket proof checks the floor owner but does not otherwise
    // replay the entire projection. Restore the explicit surface obligations
    // from the same authenticated birth, independently of a plausible plan.
    if (!relational && !measured.closure) checkDirectPlanarLinks(ir, request);
  }
  if (request.items.some((i) => i.topology)) ensure(priorRevision === 0);
  // Re-project the original quantities even when the inventory currently
  // fits a broader interval. A resealed construction cannot relax the ticket.
  if (
    kit.strata ||
    kit.packedFloors ||
    kit.walkNetworks ||
    supportsPortalLinks(kit.metadata) ||
    request.crossings ||
    (kit.promenades && requestedPassage(ir))
  )
    checkReachSource(ir, request, kit);
  // The original ticket, selected roles, decisions, and edges have all been
  // compared independently. This index is not read from the archive.
  return fittedServicePairs(request, kit.stock, fittedContacts);
}
