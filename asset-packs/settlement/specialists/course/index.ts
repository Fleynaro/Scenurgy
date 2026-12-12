import type { GenerationIR } from "@scenurgy/contracts";
import type { SitePlan, SiteRequest, Cell } from "../../site/model";
import type { SiteGeometry } from "../../builders/site/stream";
import type { SiteInstallation } from "../site/installation";
import { verifySite } from "../../site/verify";
import { cell } from "../../site/lattice";
import { ensure, ProjectionFault } from "../site/survey";
import { directedSlice, type CoursePassage } from "./source";
import { itinerary } from "./route";
import { supportFaces, type CourseContact } from "./support";

export type { CoursePassage, CourseContact };
/** Caller supplies a correlated admitted source, checked recipe, and BOTH
 * final geometry streams. No saved command is recovered from a paint bitmap. */
export interface CourseObservation {
  readonly ir: GenerationIR;
  readonly installation: SiteInstallation;
  readonly request: SiteRequest;
  readonly plan: SitePlan;
  readonly geometry: SiteGeometry;
  readonly contact: CourseContact;
}
export type CourseResult =
  | {
      readonly kind: "Witness";
      readonly stations: readonly Cell[];
      /** Inclusive station indexes for the required authored portion. */
      readonly entry: number;
      readonly exit: number;
      readonly supportFaces: number;
    }
  | {
      readonly kind: "Unresolved";
      readonly stage: "source" | "plan" | "route" | "support";
      readonly reason: ProjectionFault["reason"];
    };

/** Observe only. This is neither a registered requirement nor admission,
 * restore authority, a clearance sweep or a claim that every route uses it.
 * @param goal - Directed portion of one named hard road.
 * @param evidence - Independent complete readbacks of the same survey.
 * @returns An actual simple walk over the ordered portion, or no proof. */
export function observeCoursePassage(
  goal: CoursePassage,
  evidence: CourseObservation,
): CourseResult {
  let stage: Extract<CourseResult, { kind: "Unresolved" }>["stage"] = "source";
  try {
    const { ir, installation, request, plan, geometry, contact } = evidence;
    ensure(ir.catalog === installation.metadata.lock);
    const slice = directedSlice(goal, ir, request);
    stage = "plan";
    ensure(verifySite(request, plan, installation.stock), "RejectedAssignment");
    stage = "route";
    const { route, offset } = itinerary(goal, slice, request, plan);
    stage = "support";
    const faces = supportFaces(plan, route, geometry, contact, installation.stock.roadProfile);
    return {
      kind: "Witness",
      stations: route.map((i) => cell(i, plan.size)),
      entry: offset,
      exit: offset + slice.length - 1,
      supportFaces: faces,
    };
  } catch (error) {
    return {
      kind: "Unresolved",
      stage,
      reason: error instanceof ProjectionFault ? error.reason : "Unsupported",
    };
  }
}

export { promenadeSitePack } from "./demand";
export { courseGeometryDigest } from "./digest";
export type { CourseLease, CourseJob, CourseReader } from "./activation";
