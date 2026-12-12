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
import { checkReachSource } from "./reach-source";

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
  if (
    !ir.constraints.some((c) => c.expression.kind === "call" && c.expression.op === "reach:cross")
  )
    return;
  ensure(kit.reaches);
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
 * @returns Whether the terrain owner needs one shared origin, independent of operator count. */
export function needsSiteSource(request: SiteRequest) {
  return request.crossings !== undefined;
}

/** @param source - Optional original terrain carrier, never worker-authored.
 * @param request - Independent survey projection under test.
 * @param origin - Host ticket or actual World birth batch plus immutable seed.
 * @param kit - Pinned trusted installation, not a catalog supplied by the worker.
 * Match the original unexpanded IR; only then replay the operators' projections.
 * No assignment, provider alternative or placement search runs on cold restore. */
export async function checkSiteSource(
  source: TypedSiteSource | undefined,
  request: SiteRequest,
  origin: Origin,
  kit: SiteInstallation,
) {
  if (!needsSiteSource(request)) {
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
  if (request.crossings) checkReachSource(ir, request, kit);
}
