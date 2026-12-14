import { buildSiteGeometry, siteRoot, type SiteGeometry } from "@scenurgy/settlement-pack";
import type { DurableId } from "@scenurgy/contracts";
import type { AssetBinding, WorldHistoryReader, WorldJournal } from "@scenurgy/world";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { buildRoadBearing, measureBearingSeat } from "@scenurgy/settlement-pack/transport/bearing";
import type { BearingCandidate } from "@scenurgy/settlement-pack/transport/bearing-chain";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import {
  fixedGradeDistrict,
  restoreRecordedLiteralElevation,
  type FixedGradePlan,
  type FixedGradeReader,
  type IndexedSiteGradeNomination,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { siteOutputBytes } from "../../compute/site/packet";
import { readSiteSurfaces } from "../../rendering/site/physical-surfaces";
import {
  measureRoadClearance,
  observeRoadObstructions,
  type RoadClearanceProfile,
} from "../../rendering/site/transport/clearance";
import { withRoadClearanceEvidence } from "../../rendering/site/transport/clearance-policy";
import type { GroundedDistrictSurvey } from "@scenurgy/settlement-pack/transport/grounded-district";
import { splitRoadSheets, splitWetCourse } from "../../rendering/site/transport/streams";

type OpticsCapture = ReturnType<WorldJournal["snapshot"]> & {
  readonly signal: AbortSignal;
  readonly kit: SiteInstallation;
  readonly wedge: DurableId;
  original?: { readonly near: SiteGeometry; readonly source: DurableId; readonly frame: DurableId };
};
const opticalReads = new WeakMap<WorldJournal, OpticsCapture>();

/** Recover the exact recorded grade and its complete original near page in one
 * read. The original output is the very geometry the installed resolver just
 * checked physically. Keep it private until the entire archived grade matches.
 * This is not a cache and imposes no wire field or new writer/grant. */
export async function readIndexedGradeView(
  journal: WorldJournal,
  kit: SiteInstallation,
  wedge: DurableId,
  signal: AbortSignal,
  mode: "archive" | "active-root" = "archive",
) {
  signal.throwIfAborted();
  const capture: OpticsCapture = { ...journal.snapshot(), signal, kit, wedge };
  const current = () =>
    !signal.aborted && journal.head() === capture.head && journal.read() === capture.view;
  if ((mode === "archive") !== !!capture.head.parent || opticalReads.has(journal)) return;
  opticalReads.set(journal, capture);
  try {
    const grade = await restoreRecordedLiteralElevation(journal, kit, wedge, signal);
    const original = capture.original;
    if (
      grade &&
      original &&
      current() &&
      grade.observation.pavement.id === original.source &&
      grade.observation.soil.id === original.source &&
      grade.observation.pavement.frame === original.frame &&
      grade.observation.soil.frame === original.frame
    )
      return { grade, original: original.near, current };
    return undefined;
  } finally {
    opticalReads.delete(journal);
  }
}

/** @param journal - Original verified Site World. @param kit - Exact linked stock.
 * @param current - The enclosing operation's head, view and lifetime fence.
 * @param signal - Shared read cancellation. @param includeSiteOwners - Used
 * only by a host that independently checks the complete known Site inventory;
 * old terminal/grade operations retain their terrain-only policy.
 * @returns One complete index-based
 * Site read for both terminal and grade proof, never a permission or an
 * inferred empty inventory. Caller authenticates original owner and occupancy. */
export async function readIndexedRoadSite(
  journal: WorldHistoryReader,
  kit: SiteInstallation,
  current: () => boolean,
  signal: AbortSignal,
  includeSiteOwners = false,
  includeWetCourse = false,
) {
  if (!current()) return;
  const read = await restoreSite(
    journal,
    undefined,
    kit,
    undefined,
    includeSiteOwners ? { detail: "near", maxBytes: siteOutputBytes, signal } : undefined,
  );
  const { plan, request, readback } = read;
  if (!current() || (!includeSiteOwners && plan.placed.length)) return;
  const near = buildSiteGeometry(
    plan,
    "near",
    0,
    plan.size,
    { firstSurface: 0, maxBytes: siteOutputBytes },
    kit.stock,
  );
  if (near.nextSurface !== undefined || (!includeSiteOwners && near.owners.length)) return;
  if (includeSiteOwners) {
    if (!readback) return;
    // Preserve true native collision and optical classifications on ordinary
    // Site fixtures before the support reader surveys the unobstructed collar.
    const verified = readback.open(request, plan, kit.metadata.lock, "near", signal);
    verified.accept(0, near);
    verified.finish(near);
  }
  const surfaces = await readSiteSurfaces(near, plan, signal, undefined, siteOutputBytes);
  const roots = surfaces?.contacts.filter(({ owner }) => owner === null) ?? [];
  const body = roots[0];
  if (!surfaces || !body || roots.length !== 1 || !current()) return;
  const wet = includeWetCourse ? splitWetCourse(near, body, signal) : undefined;
  const obstructions = observeRoadObstructions(near, surfaces.contacts, signal, !!wet);
  const sheets = splitRoadSheets(near, body);
  if (!sheets || !obstructions || typeof obstructions === "string") return;
  // Only an independently verified populated survey can expose its
  // typed geography and the exact same contact that produced the sheets.
  // No copied renderer bounds or field sampled at a different head.
  const district =
    plan.districts?.length && includeSiteOwners ? { request, contact: body } : undefined;
  return { plan, near, obstructions, sheets, wet, ...(district && { district }) };
}

export type IndexedRoadTraffic = Pick<
  NonNullable<Awaited<ReturnType<typeof readIndexedRoadSite>>>,
  "plan" | "sheets" | "obstructions"
>;

/** Read measured traffic from the actual verified original streams, shared
 * by the advisory ranker and the independent exact grade solver. The
 * ranker cannot publish these ephemeral boxes or replace the selected read. */
export function measureGradeTraffic(
  site: IndexedRoadTraffic,
  carrier: AssetBinding,
  window: RoadClearanceProfile,
) {
  const { plan, sheets, obstructions } = site;
  return measureRoadClearance(
    {
      frame: carrier.frame,
      survey: carrier.recipe.digest,
      pitch: plan.cellSize,
      sideCells: plan.size,
      pages: [{ owner: carrier.owner, delta: [0, 0], ...sheets, obstructions }],
    },
    window,
  );
}

/** @param journal - Live or exact recovered Site. @param kit - Current
 * compiled installation. @param captured - Immutable transaction snapshot.
 * @param fixed - One bounded physical request: newly nominated feet can omit
 * their ground plane; a fixed replay must reproduce the selected planes.
 * @param prior - Complete retained owners. @param lifted - Exact append roles.
 * @param signal - Shared measurement lifetime. @returns Fully re-observed
 * source, exact feet and clearance data. It provides no mutation authority. */
export async function measureIndexedGrade(
  journal: WorldJournal,
  kit: SiteInstallation,
  captured: ReturnType<WorldJournal["snapshot"]>,
  fixed: FixedGradePlan | IndexedSiteGradeNomination,
  prior: readonly DurableId[],
  lifted: readonly DurableId[],
  signal: AbortSignal,
) {
  const { head, view } = captured;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  if (!current()) return;
  const [terrain, extra] = view.byType(siteRoot, undefined, 2);
  const carrier = view.asset(fixed.source);
  if (
    !terrain ||
    extra ||
    terrain.id !== fixed.source ||
    terrain.status !== "live" ||
    !carrier ||
    carrier.recipe.catalog !== head.catalog
  )
    return;
  const frame = carrier.frame;
  const append = new Set(lifted);
  const allowed = new Set(prior);
  const occupied = view.occupancy(frame, 15);
  const completePrior = occupied.assets.length === allowed.size;
  const completeAppended = occupied.assets.length === allowed.size + append.size;
  if (
    occupied.reservations.length ||
    !(completePrior || completeAppended) ||
    occupied.assets.some(
      ({ owner }) => !allowed.has(owner) && !(completeAppended && append.has(owner)),
    ) ||
    prior.some((id) => !occupied.assets.some(({ owner }) => owner === id))
  )
    return;

  const verified = await readIndexedRoadSite(journal, kit, current, signal);
  if (!verified) return;
  const { plan, near, obstructions, sheets } = verified;
  const origin = fixed.literal;
  const soil = { id: fixed.source, frame, kind: "soil" as const, ...sheets.ground };

  // Observe the complete corridor plus both end collars and all requested
  // support bodies. Only independently measured disjointness lets a full
  // obstruction census become an empty list for the exact physical proof.
  // A broad projected obstacle is not silently dropped by making it height-only.
  let left = Infinity,
    right = -Infinity,
    rear = Infinity,
    front = -Infinity;
  const bounds = (x: number, z: number, radius: number) => {
    left = Math.min(left, x - radius);
    right = Math.max(right, x + radius);
    rear = Math.min(rear, z - radius);
    front = Math.max(front, z + radius);
  };
  // Literal endpoint collars are one eighth of a metre before/after the stations.
  const width = 0.125 + fixed.profile.widthMm / 2000;
  bounds(origin.fromM[0], origin.fromM[2], width);
  bounds(origin.toMm[0] / 1000, origin.toMm[2] / 1000, width);
  bounds(origin.landingEndMm[0] / 1000, origin.landingEndMm[2] / 1000, width);
  for (const {
    atMm: [x, , z],
  } of fixed.stations)
    bounds(x / 1000, z / 1000, width);

  const byLane = new Map<string, BearingCandidate[]>();
  const feet: FixedGradePlan["feet"][number][] = [];
  for (const foot of fixed.feet) {
    signal.throwIfAborted();
    const crop = extractBearingSource(foot, soil);
    if (crop.kind !== "Patch") return;
    const measured = measureBearingSeat(foot, crop.foundation, signal);
    if (
      measured.kind !== "Measured" ||
      ("groundMm" in foot && measured.request.groundMm !== foot.groundMm)
    )
      return;
    const request = measured.request;
    feet.push(request);
    const stock = buildRoadBearing(request);
    for (const mesh of [stock.geometry, stock.collision])
      for (const index of mesh.indices) {
        const x = mesh.positions[3 * index],
          z = mesh.positions[3 * index + 2];
        if (x === undefined || z === undefined) return;
        bounds(x, z, 0);
      }
    const registered = byLane.get(foot.deckId) ?? [];
    registered.push({ request, foundation: crop.foundation, cost: 0, pinned: true });
    byLane.set(foot.deckId, registered);
  }
  const radius = (plan.size * plan.cellSize) / 2;
  if (
    !current() ||
    left < -radius ||
    right > radius ||
    rear < -radius ||
    front > radius ||
    obstructions.some(
      ({ span }) =>
        span.min[0] <= right && span.max[0] >= left && span.min[2] <= front && span.max[2] >= rear,
    )
  )
    return;
  const selected = { ...fixed, feet };
  let survey: GroundedDistrictSurvey = {
    admits: () => current(),
    beds: () => [],
    candidates: ({ id }) => byLane.get(id) ?? [],
  };
  if (selected.clearance === "retained-pavement/v1") {
    // Protect the full new envelope (deck, ramp and real footings), but
    // do not inflate the original rim into a collision with its own splice.
    // The pack independently demands an actual empty paving break up to
    // and including the selected landing boundary on both indexed streams.
    const { toMm, landingEndMm } = origin;
    const minMm: [number, number] = [Math.floor(left * 1000), Math.floor(rear * 1000)];
    const maxMm: [number, number] = [Math.ceil(right * 1000), Math.ceil(front * 1000)];
    if (toMm[0] !== landingEndMm[0]) {
      if (toMm[0] < landingEndMm[0]) minMm[0] = landingEndMm[0];
      else maxMm[0] = landingEndMm[0];
    } else if (toMm[2] < landingEndMm[2]) minMm[1] = landingEndMm[2];
    else maxMm[1] = landingEndMm[2];
    const window = { minMm, maxMm };
    const coverage = measureGradeTraffic(verified, carrier, {
      ...window,
      headroomMm: selected.profile.headroomMm,
    });
    if (coverage.kind !== "Measured" || !coverage.regions.some(({ kind }) => kind === "Pavement"))
      return;
    const protectedSurvey = withRoadClearanceEvidence(
      coverage,
      current,
      fixedGradeDistrict(selected),
      survey,
      window,
      signal,
    );
    if (protectedSurvey.kind !== "Prepared") return;
    survey = protectedSurvey.survey;
  }

  const optics = opticalReads.get(journal);
  if (
    optics?.signal === signal &&
    optics.head === head &&
    optics.view === view &&
    optics.kit === kit &&
    prior[1] === optics.wedge
  )
    optics.original = { near, frame, source: carrier.owner };
  return {
    fixed: selected,
    source: {
      ...origin,
      pavement: { id: fixed.source, frame, ...sheets.path },
      soil,
      obstacles: [],
    },
    survey,
  };
}

/** Resolve the retained exact plan without running any fresh-placement
 * defaults or searching for a new footing. The edition keeps its version. */
export const indexedGradeReader: FixedGradeReader = Object.freeze<FixedGradeReader>({
  version: "site-indexed-grade/v2",
  read: measureIndexedGrade,
});
