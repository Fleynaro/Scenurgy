import { sitePedestrian } from "../../site/model";
import { canonicalHash, freezeData } from "@scenurgy/contracts";
import type { SitePlan, SiteRequest } from "../../site/model";
import type { SiteGeometry } from "../../builders/site/stream";
import type { CheckedSite } from "../site/history";
import type { SiteInstallation } from "../site/installation";
import { ensure, ProjectionFault } from "../site/survey";
import { directedSlice } from "./source";
import { requestedPassage } from "./demand";
import { courseGeometryDigest } from "./digest";
import { itinerary } from "./route";
import { supportFaces, type CourseContact } from "./support";
import { measurePassage, type PassagePhysics } from "./native";

/** Only the terrain assignment and a correlation digest go to the mesher.
 * The original IR, command, expected path and native evidence stay on the host. */
export interface CourseJob {
  readonly request: SiteRequest;
  readonly plan: SitePlan;
  readonly catalog: string;
  readonly challenge: string;
}

/** Fresh, independently instrumented client read; no branch outcome or
 * durable authority is accepted from the worker or the live renderer. */
export interface CourseLease extends PassagePhysics {
  readonly challenge: string;
  readonly geometry: SiteGeometry;
  readonly digest: string;
  readonly contact: CourseContact;
  /** Release the disposable native owner even on abort or disagreement. */
  dispose(): void;
}

/** Provisioned only by the local host. Never part of an author command. */
export type CourseReader = (
  job: CourseJob,
  signal: AbortSignal,
) => Promise<CourseLease | undefined>;

/** @param choice - Detached full proposed or exactly reconstructed recipe.
 * @param kit - Host-installed edition. @param hash - Authoritative command fingerprint.
 * @param reader - Host port to a fresh isolated inspection frame.
 * @param signal - Typed owner lifetime. @param debit - Shared charge across alternatives.
 * @returns Counts for transient diagnostics only; nothing is serialized as proof. */
export async function verifyPassage(
  choice: CheckedSite,
  kit: SiteInstallation,
  hash: string,
  reader: CourseReader | undefined,
  signal: AbortSignal | undefined,
  debit?: () => void,
) {
  if (!kit.promenades) return;
  const { siteSource, request, plan } = choice;
  ensure(siteSource && siteSource.priorRevision === 0);
  const { ir, ground } = siteSource;
  const goal = requestedPassage(ir);
  if (!goal) return;
  ensure(reader && signal);
  signal.throwIfAborted();
  // The observation API allows reading a physical path either way. A
  // hard demand is stricter: require the exact *directed* companion too.
  ensure(
    request.links.some(
      (l) =>
        l.kind === "connect" &&
        l.from === goal.from &&
        l.to === goal.to &&
        l.distance === 1 &&
        l.via === goal.crossing,
    ),
    "RejectedAssignment",
  );
  const slice = directedSlice(goal, ir, request);
  const { route } = itinerary(goal, slice, request, plan);
  // One closed local survey, one whole near packet. Cheap station eligibility
  // only rejects impossible proposals: publication still requires both streams.
  ensure(
    plan.size <= 32 &&
      (route.length - 1) * Math.ceil(plan.cellSize / sitePedestrian.stepMetres) <= 2048,
    "BudgetExceeded",
  );
  if (goal.crossing) ensure(kit.reaches && request.crossings?.some((d) => d.id === goal.crossing));
  const asset = choice.assets.find((a) => a.owner === "site:" + ground);
  ensure(
    asset &&
      asset.frame === ir.scope.frame &&
      asset.recipe.catalog === ir.catalog &&
      asset.recipe.dependencyFingerprint === hash &&
      ir.catalog === kit.metadata.lock,
  );
  debit?.();
  // The authoritative ground recipe already commits the full trajectory inputs:
  // the typed command, all decisions/edges, projected request and measured plan.
  // Include the other provider bindings, poses and a fresh transient challenge
  // to disallow reuse across identical jobs, cold readers and retries. The nonce
  // does not enter planning, recipe digests, assembly, World or replay.
  const challenge = await canonicalHash({
    version: "course.job/1",
    world: ir.world,
    timeline: ir.timeline,
    prior: siteSource.priorRevision,
    command: ir.commandId,
    intent: hash,
    catalog: ir.catalog,
    frame: asset.frame,
    terrain: asset.owner,
    assets: choice.assets.map((a) => ({ owner: a.owner, digest: a.recipe.digest, pose: a.pose })),
    nonce: Array.from(crypto.getRandomValues(new Uint32Array(4))),
  });
  signal.throwIfAborted();
  let lease: CourseLease | undefined;
  try {
    lease = await reader(freezeData({ challenge, request, plan, catalog: ir.catalog }), signal);
    signal.throwIfAborted();
    ensure(lease && lease.challenge === challenge);
    ensure((await courseGeometryDigest(challenge, lease.geometry)) === lease.digest);
    signal.throwIfAborted();
    const profile = kit.stock.roadProfile;
    const faces = supportFaces(plan, route, lease.geometry, lease.contact, profile);
    const measured = await measurePassage(plan, route, lease, signal, profile);
    ensure(measured.faces === faces);
    // Native inspection yields cooperatively. Never publish a readback from
    // buffers that were recycled or changed partway through that interval.
    ensure(
      (await courseGeometryDigest(challenge, lease.geometry)) === lease.digest &&
        supportFaces(plan, route, lease.geometry, lease.contact, profile) === faces,
    );
    signal.throwIfAborted();
    measured.confirm();
    return { courseFaces: faces, courseSteps: measured.steps };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ProjectionFault) throw error;
    throw new ProjectionFault("Unsupported");
  } finally {
    lease?.dispose();
  }
}
