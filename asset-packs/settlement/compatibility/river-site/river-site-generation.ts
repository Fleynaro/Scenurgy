import { canonicalJson, freezeData } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import type { GenerationCoordinatorOptions, GenerationExecution } from "@scenurgy/generation";
import { LogicalSession, unknown } from "@scenurgy/solver";
import type { RoleScope } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type { Attempt, WorldJournal } from "@scenurgy/world";
import {
  houseIds,
  installedRiverHouseSite,
  installedRiverSite,
  riverSiteContext as context,
  riverSiteOffers as offers,
  siteRelations,
  roleDefinition,
} from "./river-site-design";
import type { CompoundRole, SitePair } from "./river-site-design";
import { referenceBounds, riverSiteFrame } from "../../reference-surveys/terraced-reach";
import {
  hasSiteProjection,
  plotBounds,
  compoundRoles,
  siteEntity,
  siteProposal,
} from "./river-site-projection";
import { readSiteRequirements, siteOperations } from "./river-site-requirements";
import type { SiteMeasures } from "./river-site-requirements";
import { constructRiverSite, surveyRiverSite } from "./river-site-specialists";
import type { RiverSiteSurvey } from "./river-site-specialists";
import { constructRiverHouseSite, surveyRiverHouseSite } from "./house/river-house-specialist";
export { installedRiverHouseSite, riverHouseSiteDraft, riverSiteDraft } from "./river-site-design";
export { restoreRiverHouseSite, restoreRiverSite } from "./river-site-projection";
export type { RiverSiteSurvey, SiteMeasures };

export interface RiverSiteGenerationOptions {
  /** Two alternative parcels/approaches share a river. Less work is a refusal, never incomplete coverage masquerading as failure. */
  readonly maxSiteAlternatives?: number;
  readonly maxSolverNodes?: number;
  /** Optional worker transport; a result is detached and independently checked against the authoritative seed at F11. */
  readonly survey?: RiverSiteSurvey;
  readonly observe?: GenerationCoordinatorOptions["observe"];
}
const available: Readonly<Record<CompoundRole, readonly DurableId[]>> = {
  land: [offers.land],
  river: [offers.river],
  plot: offers.pairs.map((p) => p.plot),
  road: offers.pairs.map((p) => p.road),
  house: offers.pairs.map((p) => houseIds[p.key]),
};
const noOp = { finish: () => {} };
const unresolved = (
  reason: "IncompleteContext" | "BudgetExceeded" | "Unsupported" | "RejectedAssignment",
) => ({ kind: "Unresolved" as const, reason });
const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const digest = (v: unknown): v is string =>
  typeof v === "string" && v.length === 64 && /^[0-9a-f]{64}$/u.test(v);
const nonnegative = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
/** Treat worker output as data even though the host has a typed scheduling port. Sparse arrays,
 * duplicates, malformed tags and absent fields are UNKNOWN, not a definitive budget or refutation.
 * Copy only the small approved records; never hold a scheduler-owned object across the F11 check. */
function capture(
  input: unknown,
  withHouse: boolean,
): SiteMeasures | { readonly kind: "BudgetExceeded" } | undefined {
  if (!record(input)) return undefined;
  if ("kind" in input)
    return input.kind === "BudgetExceeded" && Object.keys(input).length === 1
      ? { kind: "BudgetExceeded" }
      : undefined;
  const { groundPin, reliefM } = input;
  if (
    !digest(groundPin) ||
    !nonnegative(reliefM) ||
    !Array.isArray(input.placements) ||
    input.placements.length !== offers.pairs.length
  )
    return undefined;
  const rows: readonly unknown[] = input.placements;
  const byKey = new Map<SitePair["key"], SiteMeasures["placements"][number]>();
  for (let i = 0; i < rows.length; i++) {
    if (!Object.hasOwn(rows, i)) return undefined;
    const row = rows[i];
    if (!record(row) || !nonnegative(row.setbackM) || !digest(row.witness)) return undefined;
    const pair = offers.pairs.find((p) => p.key === row.key);
    if (!pair || byKey.has(pair.key)) return undefined;
    const h = row.house;
    // Detach the house proof just like the parcel row. A worker object must not remain mutable
    // across independently measured F11 verification.
    const house =
      withHouse && record(h) && digest(h.witness) && nonnegative(h.doorWidthM)
        ? { witness: h.witness, doorWidthM: h.doorWidthM }
        : undefined;
    if (withHouse ? house === undefined : h !== undefined) return undefined;
    byKey.set(pair.key, {
      key: pair.key,
      setbackM: row.setbackM,
      witness: row.witness,
      ...(house ? { house } : {}),
    });
  }
  const placements: SiteMeasures["placements"][number][] = [];
  for (const pair of offers.pairs) {
    const row = byKey.get(pair.key);
    if (!row) return undefined;
    placements.push(row);
  }
  return freezeData({ groundPin, reliefM, placements });
}

/** Wire a scoped edition into the existing public gateway, actual multi-role search and F11 writer.
 * Its one terrain and river, two possible plots and two possible alignments are a finite catalog,
 * not a new command grammar or a general claim about every river, city, road or building.
 * @param journal - Authoritative World writer, already pinned to the selected edition.
 * @param options - Explicit solver/specialist limits and optional worker/telemetry ports.
 * @param withHouse - Use the versioned cottage coverage rather than the original four-role edition.
 * @returns The existing World.Generate coordinator wired to this edition; no write until handling a draft. */
async function createSiteGeneration(
  journal: WorldJournal,
  options: RiverSiteGenerationOptions,
  withHouse: boolean,
): Promise<GenerationCoordinator> {
  const { catalog, metadata } = await (withHouse
      ? installedRiverHouseSite()
      : installedRiverSite()),
    head = journal.head(),
    roles = compoundRoles(withHouse),
    construct = withHouse ? constructRiverHouseSite : constructRiverSite;
  if (head.catalog !== catalog) throw Error("Installed river-site generation catalog unavailable");
  const maxSites = options.maxSiteAlternatives ?? 2,
    maxNodes = options.maxSolverNodes ?? (withHouse ? 128 : 64);
  if (![maxSites, maxNodes].every((n) => Number.isSafeInteger(n) && n >= 0))
    throw RangeError("Invalid river-site generation cap");
  const allEdges = offers.pairs.flatMap((p) => siteRelations(p, withHouse));
  const protocol = new WorldProtocol(journal, metadata, {
    generation: {
      world: head.world,
      timeline: head.timeline,
      seed: head.seed,
      catalogId: catalog,
      context,
      scope: referenceBounds,
      allowPartial: false,
    },
    read: {
      world: head.world,
      timeline: head.timeline,
      ...context,
      entities: roles.flatMap((k) => available[k]),
      subjects: [],
      relations: allEdges.map((edge) => ({
        owner: edge.from,
        relation: edge.relation,
        direction: "out",
      })),
    },
    canGenerate: true,
  });
  const surveys = options.survey ?? (withHouse ? surveyRiverHouseSite : surveyRiverSite);
  const predicted = new WeakMap<
    Attempt,
    { readonly facts: SiteMeasures; readonly pair: SitePair }
  >();
  const execution: GenerationExecution = {
    authorize: ({ ir }) => ({
      world: head.world,
      timeline: head.timeline,
      continuity: context.continuity,
      genesisTypes: roles.map((k) => roleDefinition(k).type),
      subjectGenesis: [],
      destroyIds: [],
      roles: ir.entities.length === roles.length ? ir.entities.map((r) => r.id) : [],
      relationWrites: allEdges,
      planarClaims: offers.pairs.map((pair) => ({
        owner: pair.plot,
        obligation: offers.obligation,
        frame: riverSiteFrame,
        bounds: plotBounds(pair),
      })),
    }),
    solve: async ({ ticket, attempt, snapshot, signal, observe }) => {
      const ir = ticket.ir;
      if (ir.constraints.length > 16) return unresolved("BudgetExceeded");
      const req = readSiteRequirements(ir, withHouse);
      if (!req) return unresolved("Unsupported");
      if (offers.pairs.length > maxSites || maxNodes === 0) return unresolved("BudgetExceeded");
      if (snapshot.view.entity(offers.land) || snapshot.view.entity(offers.river))
        return unresolved("RejectedAssignment");
      // No spatial enumeration of earlier reservations is available here. A nonempty or inherited
      // World therefore cannot be called a complete empty survey. Historical receipts still replay.
      if (snapshot.head.revision !== 0 || snapshot.head.parent)
        return unresolved("IncompleteContext");
      const obs = observe ? (p: string) => observe(p) ?? noOp : undefined;
      const report = await surveys(snapshot.head.seed, signal, obs);
      signal.throwIfAborted();
      const facts = capture(report, withHouse);
      if (!facts) return unresolved("IncompleteContext");
      if ("kind" in facts) return unresolved("BudgetExceeded");
      const scopes: RoleScope[] = [];
      for (const k of roles) {
        // The per-edition role set and normalized requirement reader must agree. An unbound role
        // cannot be replaced by a guessed local name or silently omitted from LogicalSession.
        const role = k === "house" ? req.house?.id : req.ids[k];
        if (!role) return unresolved("Unsupported");
        scopes.push({
          role,
          existing: [],
          existingComplete: true,
          fresh: available[k].map((id) => siteEntity(k, id)),
          freshComplete: true,
        });
      }
      const session = new LogicalSession(
        ir,
        snapshot.head,
        snapshot.view,
        metadata,
        scopes,
        {
          operations: siteOperations(facts),
          environment: (bound) => ({
            roles: bound,
            shapes: ir.shapes,
            read: () => unknown("UnscopedProperty"),
            members: () => ({ members: [], complete: false }),
          }),
        },
        {
          maxNodes: Math.min(withHouse ? 128 : 64, maxNodes),
          maxChecks: 512,
          maxConstraints: 20,
          maxVariables: roles.length,
          maxValues: withHouse ? 8 : 6,
        },
        1024,
        obs ? { instrumentation: { start: obs } } : {},
      );
      const answer = session.step(1024, signal);
      signal.throwIfAborted();
      if (answer.kind === "Refuted") {
        // A pessimistic worker must not turn a missing neighboring offer into impossibility. Check
        // all authorized *pairs*, from new ground buffers and independent provider-level geometry.
        const actual = await construct(snapshot.head.seed, signal, true, offers.pairs, obs);
        if (actual.kind === "BudgetExceeded") return unresolved("BudgetExceeded");
        if (actual.kind !== "Measured" || canonicalJson(actual.measures) !== canonicalJson(facts))
          return unresolved("IncompleteContext");
        return unresolved(
          actual.measures.reliefM < req.reliefM ||
            actual.measures.placements.every(
              (row) =>
                row.setbackM < req.setbackM ||
                (req.house !== undefined &&
                  row.house !== undefined &&
                  row.house.doorWidthM < req.house.doorWidthM),
            )
            ? "RejectedAssignment"
            : "IncompleteContext",
        );
      }
      if (answer.kind !== "Witness")
        return unresolved(
          answer.kind === "Running" ||
            (answer.kind === "Unresolved" && answer.reasons.some((r) => r.includes("Budget")))
            ? "BudgetExceeded"
            : "IncompleteContext",
        );
      const assignment = answer.assignment,
        pair = offers.pairs.find(
          (p) => p.plot === assignment[req.ids.plot] && p.road === assignment[req.ids.road],
        );
      const elected = facts.placements.find((row) => row.key === pair?.key);
      if (
        !pair ||
        !elected ||
        assignment[req.ids.land] !== offers.land ||
        assignment[req.ids.river] !== offers.river ||
        (req.house && (assignment[req.house.id] !== houseIds[pair.key] || !elected.house))
      )
        return unresolved("IncompleteContext");
      predicted.set(attempt, { facts, pair });
      return {
        kind: "Candidate",
        proposal: siteProposal(req, pair, elected.witness, snapshot.head),
      };
    },
    verify: async (candidate, { ticket, attempt, snapshot, signal, observe }) => {
      const prediction = predicted.get(attempt),
        req = readSiteRequirements(ticket.ir, withHouse);
      if (
        !prediction ||
        !req ||
        candidate.resultingCatalog !== catalog ||
        candidate.before !== snapshot.view
      )
        return false;
      const { pair, facts } = prediction,
        obs = observe ? (p: string) => observe(p) ?? noOp : undefined;
      const actual = await construct(snapshot.head.seed, signal, true, [pair], obs);
      if (actual.kind !== "Measured") return false;
      const selected = actual.measures.placements[0],
        claimed = facts.placements.find((row) => row.key === pair.key);
      if (
        !selected ||
        !claimed ||
        actual.measures.groundPin !== facts.groundPin ||
        actual.measures.reliefM !== facts.reliefM ||
        actual.measures.reliefM < req.reliefM ||
        selected.setbackM !== claimed.setbackM ||
        selected.setbackM < req.setbackM ||
        selected.witness !== claimed.witness ||
        (req.house &&
          (!selected.house ||
            !claimed.house ||
            selected.house.doorWidthM < req.house.doorWidthM ||
            canonicalJson(selected.house) !== canonicalJson(claimed.house)))
      )
        return false;
      // Recompute the detached journal delta from proved geometry. Swapped local names, a dropped
      // edge, or a plausible SHA for another entrance cannot sneak into an otherwise viable plan.
      return (
        canonicalJson(siteProposal(req, pair, selected.witness, snapshot.head)) ===
          canonicalJson(candidate.proposal) &&
        hasSiteProjection(
          candidate.after,
          pair,
          selected.witness,
          catalog,
          snapshot.head.revision + 1,
          withHouse,
        )
      );
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, {
    maxAttempts: 2,
    ...(options.observe ? { observe: options.observe } : {}),
  });
}

/** Open the original four-role provider without migrating any saved worlds.
 * @param journal - Target World writer pinned to the original catalog.
 * @param options - Limits and optional advisory survey/diagnostics.
 * @returns A coordinator accepting the original four-role wire drafts. */
export const riverSiteGeneration = (
  journal: WorldJournal,
  options: RiverSiteGenerationOptions = {},
) => createSiteGeneration(journal, options, false);

/** The house edition uses the same coordinator, interpreter and single-writer F11 transaction.
 * @param journal - Target World writer pinned to the cottage catalog.
 * @param options - Limits and optional advisory survey/diagnostics.
 * @returns A coordinator accepting only the supported five-role cottage drafts. */
export const riverHouseSiteGeneration = (
  journal: WorldJournal,
  options: RiverSiteGenerationOptions = {},
) => createSiteGeneration(journal, options, true);
