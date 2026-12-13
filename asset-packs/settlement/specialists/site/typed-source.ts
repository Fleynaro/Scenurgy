import { componentGraphs, checkComponentGraphs } from "./topology";
import { walkNetworkOperation } from "./walk-network";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  defaultInputLimits,
  deriveSeedDigest,
} from "@scenurgy/contracts";
import type { GenerationIR, WorldSeed } from "@scenurgy/contracts";
import type { SiteRequest } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "./installation";
import { siteContext, siteFrame } from "./catalog";
import { ensure, ProjectionFault } from "./survey";
import { requestedPassage } from "../course/demand";
import { checkReachSource } from "./reach-source";
import { projectSiteMeasurements, recoverSiteMeasurements } from "./measurement-source";
import type { RelationRecord } from "@scenurgy/world";

/** Only a normalized ticket is a source. The solver's expanded roles, client
 * sketches, prompts, worker masks and untyped messages are not retained here. */
export interface TypedSiteSource {
  readonly ir: GenerationIR;
  readonly priorRevision: number;
  readonly ground: string;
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

/** @param ir - Original typed ticket. @param kit - Host admission capability.
 * Reject an oversized opt-in carrier before any worker or alternative search.
 * This budget applies to normalized typed data, not the length of input JSON. */
export function admitSiteSource(ir: GenerationIR, kit: SiteInstallation) {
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
  if (kit.walkNetworks)
    ensure(
      !ir.rules.some((r) =>
        r.derive.some(
          (c) =>
            c.expression.kind === "call" &&
            [walkNetworkOperation, "site:connect", "site:network"].includes(c.expression.op),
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
  projectSiteMeasurements(ir, kit.stock);
  if (
    !kit.promenades &&
    !kit.packedFloors &&
    !kit.strata &&
    !kit.walkNetworks &&
    !kit.stock.hasMeasurements &&
    !decks &&
    !graphs.size
  )
    return;
  try {
    canonicalJson(ir, limits);
  } catch (error) {
    if (error instanceof ContractFault && error.code === "BudgetExceeded")
      throw new ProjectionFault("BudgetExceeded");
    throw error;
  }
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

/** @param request - Verified application of opt-in typed obligations.
 * @param kit - Never infer an ordered-course requirement from the flattened paint field.
 * @returns Whether the terrain owner needs one shared origin, independent of operator count. */
export function needsSiteSource(request: SiteRequest, kit: SiteInstallation) {
  // Use the installation itself as the marker. Otherwise a save stripped of
  // its entire typed carrier could look like ordinary road paint.
  return (
    kit.strata === true ||
    kit.promenades === true ||
    kit.packedFloors === true ||
    kit.walkNetworks === true ||
    kit.stock.hasMeasurements ||
    request.crossings !== undefined ||
    request.items.some((i) => kit.stock.form(i.form)?.graphOperation !== undefined)
  );
}

/** @param source - Optional original terrain carrier, never worker-authored.
 * @param request - Independent survey projection under test.
 * @param origin - Host ticket or actual World birth batch plus immutable seed.
 * @param edges - Directed services verified against the staged or restored World batch.
 * @param account - Remaining logical work for this writer delivery, including discarded attempts.
 * @param kit - Pinned trusted installation, not a catalog supplied by the worker.
 * Match the original unexpanded IR; only then replay the operators' projections.
 * No assignment, provider alternative or placement search runs on cold restore. */
export async function checkSiteSource(
  source: TypedSiteSource | undefined,
  request: SiteRequest,
  origin: Origin,
  kit: SiteInstallation,
  edges: readonly RelationRecord[],
  account?: Parameters<typeof recoverSiteMeasurements>[5],
) {
  if (!needsSiteSource(request, kit)) {
    ensure(source === undefined);
    return;
  }
  ensure(source && Object.keys(source).length === 3);
  const { ir, priorRevision, ground } = source;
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
  ensure(request.seed === (await siteSeed(ir.effectiveSeed, kit.pin.version)));
  if (
    kit.promenades ||
    kit.packedFloors ||
    kit.strata ||
    kit.walkNetworks ||
    kit.stock.hasMeasurements
  )
    ensure(priorRevision === 0);
  ensure(
    canonicalJson(recoverSiteMeasurements(ir, request, edges, ground, kit, account)) ===
      canonicalJson(request.measurements ?? []),
  );
  checkComponentGraphs(ir, request, kit.stock, kit.metadata);
  if (request.items.some((i) => i.topology)) ensure(priorRevision === 0);
  // Re-project the original quantities even when the inventory currently
  // fits a broader interval. A resealed construction cannot relax the ticket.
  if (
    kit.strata ||
    kit.packedFloors ||
    kit.walkNetworks ||
    request.crossings ||
    (kit.promenades && requestedPassage(ir))
  )
    checkReachSource(ir, request, kit);
}
