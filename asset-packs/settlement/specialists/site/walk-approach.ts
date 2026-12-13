import { canonicalJson, freezeData, type GenerationIR } from "@scenurgy/contracts";
import type { GenerationSnapshot, GenerationUnresolved } from "@scenurgy/generation";
import type { AssetBinding } from "@scenurgy/world";
import {
  verifyBuiltDryLanding,
  type DryLandingProfile,
  type DryLandingSource,
} from "../../builders/site/dry-landing";
import { hasFrontage } from "../../builders/site/frontage";
import { buildSiteGeometry } from "../../builders/site";
import type { SiteGeometry } from "../../builders/site/stream";
import { siteRoot } from "../../semantics/site-stock";
import { sitePathLiftM, type SitePlan, type SiteRequest } from "../../site/model";
import { siteFrame } from "./catalog";
import type { CheckedSite } from "./history";
import type { SiteInstallation } from "./installation";
import { owner } from "./planning";

const span = 24;
const stockLimit = 8;
const unknown: GenerationUnresolved = { kind: "Unresolved", reason: "Unsupported" };

/** A fresh independent read job derived from the normal proposal. Neither an
 * operator nor an arbitrary renderer buffer can choose the profile, owner,
 * frame or survey. The job is not a grant or an editable wire draft. */
export interface WalkApproachJob {
  readonly catalog: string;
  readonly ground: AssetBinding;
  readonly subject: AssetBinding;
  readonly local: string;
  readonly profile: DryLandingProfile;
  readonly plan: SitePlan;
  readonly request: SiteRequest;
}

/** The trusted host provisions a disposable independent read, typically in
 * the shared compute pool. No approval or claimed result crosses this port. */
export type WalkApproachReader = (
  job: WalkApproachJob,
  signal: AbortSignal,
) => Promise<{ readonly job: WalkApproachJob; readonly source: DryLandingSource } | undefined>;

/** Derive the mandatory read only from the exact installed offer and
 * prospective normal Site record. The finite initial-only contract excludes
 * retained editions, signed neighbouring regions, and cross-frame stock. */
export function prepareWalkApproach(
  kit: SiteInstallation,
  snap: GenerationSnapshot,
  ir: GenerationIR,
  choice: CheckedSite,
): WalkApproachJob | GenerationUnresolved | undefined {
  if (!kit.stock.hasWalkApproach) return undefined;
  const { request, plan } = choice,
    { head, view } = snap;
  const enabled = plan.placed.flatMap((p) => {
    const row = kit.stock.form(p.form);
    return row?.walkApproach && hasFrontage(p, plan) ? [{ p, row, profile: row.walkApproach }] : [];
  });
  const demand = enabled[0];
  if (!demand) return undefined;
  if (
    enabled.length !== 1 ||
    head.revision !== 0 ||
    ir.expectedRevision !== 0 ||
    head.parent ||
    plan.size > span ||
    plan.placed.length > stockLimit ||
    plan.districts?.length ||
    plan.blockStreets?.length ||
    plan.avenue ||
    plan.feeders?.length ||
    plan.placed.some((p) => p.bay || p.joint || p.interiorInset) ||
    head.catalog !== kit.metadata.lock ||
    ir.catalog !== head.catalog ||
    ir.scope.frame !== siteFrame ||
    !request.links.some(
      (l) => l.kind === "connect" && (l.from === demand.p.id || l.to === demand.p.id),
    )
  )
    return unknown;
  const extent = plan.size * plan.cellSize;
  const [x, y, z] = ir.scope.min,
    [x1, y1, z1] = ir.scope.max;
  // The ordinary local survey uses uncentered World coordinates; the
  // independent geometry read rebases the exact same survey for display.
  // The authority must include its complete ground and the receiving apron.
  if (
    x > 0 ||
    z > 0 ||
    x1 < extent ||
    z1 < extent ||
    y > 0 ||
    y1 < demand.p.y + demand.profile.headroomM + sitePathLiftM
  )
    return unknown;
  const ground = choice.assets.find((a) => a.recipe.outputType === siteRoot);
  const subject = choice.assets.find((a) => a.owner === owner(demand.p.id));
  if (
    !ground ||
    !subject ||
    ground.recipe.catalog !== head.catalog ||
    subject.recipe.catalog !== head.catalog ||
    ground.frame !== siteFrame ||
    subject.frame !== siteFrame ||
    ground.recipe.dependencyFingerprint !== subject.recipe.dependencyFingerprint ||
    subject.recipe.provider !== demand.row.provider ||
    subject.recipe.outputType !== demand.row.type ||
    view.asset(ground.owner) ||
    view.asset(subject.owner)
  )
    return unknown;
  return freezeData({
    catalog: head.catalog,
    ground,
    subject,
    request,
    plan,
    local: demand.p.id,
    profile: demand.profile,
  });
}

/** The host independently resamples the complete admitted scene under the
 * same pack lock. A mover cannot hide a blocker by keeping its owner/part
 * list and replacing positions. Reference tiers are bounded before comparing
 * bytes; oversized optional local profiles do not borrow more credit. */
function matchesRenderedSite(job: WalkApproachJob, kit: SiteInstallation, delivered: SiteGeometry) {
  const { plan } = job;
  const expected = buildSiteGeometry(
    plan,
    delivered.detail,
    0,
    plan.size,
    {
      firstSurface: 0,
      maxBytes: 5 * 1024 * 1024,
      finitePositions: true,
    },
    kit.stock,
  );
  const equals = (a: Float32Array | Uint16Array | Uint32Array, b: typeof a) =>
    a.constructor === b.constructor &&
    b.buffer instanceof ArrayBuffer &&
    a.length === b.length &&
    a.every((n, i) => n === b[i]);
  return (
    expected.nextSurface === undefined &&
    delivered.nextSurface === undefined &&
    canonicalJson(expected.coverage) === canonicalJson(delivered.coverage) &&
    expected.batches.length === delivered.batches.length &&
    expected.batches.every((a, i) => {
      const b = delivered.batches[i];
      return (
        b &&
        a.material === b.material &&
        equals(a.indices, b.indices) &&
        equals(a.positions, b.positions) &&
        canonicalJson(a.parts) === canonicalJson(b.parts)
      );
    })
  );
}

/** @returns Independent F11 proof of the exact scoped stock, or no write.
 * The before/after proposal and the journal's CAS remain separate barriers. */
export async function checkWalkApproach(
  kit: SiteInstallation,
  snap: GenerationSnapshot,
  ir: GenerationIR,
  choice: CheckedSite,
  reader: WalkApproachReader | undefined,
  signal: AbortSignal,
): Promise<true | GenerationUnresolved> {
  const job = prepareWalkApproach(kit, snap, ir, choice);
  if (!job) return true;
  if ("kind" in job) return job;
  if (!reader) return unknown;
  signal.throwIfAborted();
  try {
    const lease = await reader(job, signal);
    signal.throwIfAborted();
    if (
      !lease ||
      lease.job !== job ||
      !matchesRenderedSite(job, kit, lease.source.near) ||
      !matchesRenderedSite(job, kit, lease.source.far)
    )
      return unknown;
    const verdict = verifyBuiltDryLanding(job.plan, lease.source, job.local, job.profile);
    if (verdict.kind === "Measured") return true;
    return {
      kind: "Unresolved",
      reason:
        verdict.reason === "Budget"
          ? "BudgetExceeded"
          : verdict.reason === "Coverage" || verdict.reason === "Obstruction"
            ? "RejectedAssignment"
            : "Unsupported",
    };
  } catch (error) {
    if (signal.aborted) throw error;
    return unknown;
  }
}
