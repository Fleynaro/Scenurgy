import { canonicalJson, parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import type { WorldJournal } from "@scenurgy/world";
import type { SiteInstallation } from "../../specialists/site/installation";
import type { RoadBearingRequest } from "../bearing";
import type {
  GroundedDistrictChoice,
  GroundedDistrictRequest,
  GroundedDistrictSurvey,
} from "../grounded-district";
import { frame } from "./catalog";
import type { LiteralRoadObservation } from "./stock";

type District = Extract<GroundedDistrictChoice, { kind: "Proposed" }>;
type Lane = GroundedDistrictRequest["corridors"][number]["lane"];
type Travel = GroundedDistrictRequest["required"][number];
interface Footprint {
  readonly fromM: Vec3;
  readonly toMm: Vec3;
  readonly landingEndMm: Vec3;
  readonly widthMm: number;
  readonly landingThicknessMm: number;
  readonly headroomMm: number;
  readonly bedM: number;
}
interface Station {
  readonly id: DurableId;
  readonly atMm: Vec3;
}
interface SupportedLane {
  readonly lane: Lane;
  readonly grounding: { readonly minCount: number; readonly maxGapMm: number };
}

/** Compact exact *request*, never a publication, occupancy assertion, geometry blob or grant. */
export interface FixedGradePlan {
  readonly source: DurableId;
  readonly literal: Footprint;
  readonly exit: DurableId;
  readonly destination: DurableId;
  readonly profile: {
    readonly widthMm: number;
    readonly headroomMm: number;
    readonly thicknessMm: number;
    readonly gradePermille: number;
  };
  readonly stations: readonly Station[];
  readonly corridors: readonly SupportedLane[];
  readonly required: readonly Travel[];
  readonly forbidden: readonly Travel[];
  /** Actual selected registrations, not alternative feet or cached verified soil. */
  readonly feet: readonly RoadBearingRequest[];
  /** Only this exact opt-in adds the lower-traffic census and apron break.
   * Absence uses the historical separated-half-space proof, including when
   * an old opaque review string looks like a newer nomination. */
  readonly clearance?: "retained-pavement/v1";
}

export interface FixedGradeReader {
  /** Exact checked-in declaration version. Change the catalog pin when interpreting historic input differently. */
  readonly version: "site-indexed-grade/v2";
  read(
    journal: WorldJournal,
    kit: SiteInstallation,
    snapshot: GenerationSnapshot,
    plan: FixedGradePlan,
    prior: readonly DurableId[],
    lifted: readonly DurableId[],
    signal: AbortSignal,
  ): Promise<
    | {
        readonly source: LiteralRoadObservation;
        readonly survey: GroundedDistrictSurvey;
      }
    | undefined
  >;
}

const record = (x: unknown): x is Record<string, unknown> =>
  x !== null && typeof x === "object" && !Array.isArray(x);
const exact = (x: unknown, keys: readonly string[]): x is Record<string, unknown> =>
  record(x) && Object.keys(x).length === keys.length && keys.every((k) => Object.hasOwn(x, k));
const mm = (x: unknown) =>
  typeof x === "number" && Number.isSafeInteger(x) && Math.abs(x) <= 64000 && x % 125 === 0;
const metre = (x: unknown) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 64;
const triple = (x: unknown, coord: (v: unknown) => boolean): x is Vec3 =>
  Array.isArray(x) && x.length === 3 && x.every(coord);
const positive = (x: unknown, hi: number): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x > 0 && x <= hi;
const id = (x: unknown): x is DurableId =>
  typeof x === "string" && parseDurableId(x, "/gradejoin/v2/owner") === x;
const rows = (x: unknown, n: number): x is readonly unknown[] => Array.isArray(x) && x.length <= n;
const path = (x: unknown): x is Travel =>
  exact(x, ["from", "to"]) && id(x.from) && id(x.to) && x.from !== x.to;
const stop = (x: unknown): x is Station =>
  exact(x, ["id", "atMm"]) && id(x.id) && triple(x.atMm, mm);
const lane = (x: unknown): x is SupportedLane =>
  exact(x, ["lane", "grounding"]) &&
  exact(x.lane, ["id", "from", "to", "mode", "traffic"]) &&
  id(x.lane.id) &&
  id(x.lane.from) &&
  id(x.lane.to) &&
  x.lane.from !== x.lane.to &&
  (x.lane.mode === "level" || x.lane.mode === "ramp") &&
  (x.lane.traffic === "forward" || x.lane.traffic === "both") &&
  exact(x.grounding, ["minCount", "maxGapMm"]) &&
  positive(x.grounding.minCount, 12) &&
  positive(x.grounding.maxGapMm, 128000);
const foot = (x: unknown): x is RoadBearingRequest =>
  exact(x, [
    "id",
    "frame",
    "kind",
    "deckId",
    "foundationId",
    "fromMm",
    "toMm",
    "groundMm",
    "widthMm",
  ]) &&
  x.frame === frame &&
  x.kind === "column" &&
  id(x.id) &&
  id(x.deckId) &&
  id(x.foundationId) &&
  triple(x.fromMm, mm) &&
  triple(x.toMm, mm) &&
  mm(x.groundMm) &&
  mm(x.widthMm) &&
  positive(x.widthMm, 16000);
const uniq = (values: readonly DurableId[]) => new Set(values).size === values.length;

/** Decode only the finite supported v2 physical language. Exact shapes/files are still remeasured. */
export function decodeFixedGradePlan(x: unknown): FixedGradePlan | undefined {
  const includesClearance = record(x) && Object.hasOwn(x, "clearance");
  if (
    !exact(x, [
      "source",
      "literal",
      "exit",
      "destination",
      "profile",
      "stations",
      "corridors",
      "required",
      "forbidden",
      "feet",
      ...(includesClearance ? ["clearance"] : []),
    ])
  )
    return;
  const {
    source,
    literal,
    exit,
    destination,
    profile,
    stations,
    corridors,
    required,
    forbidden,
    feet,
    clearance,
  } = x;
  if (
    (includesClearance && clearance !== "retained-pavement/v1") ||
    !id(source) ||
    !id(exit) ||
    !id(destination) ||
    exit === destination ||
    !exact(literal, [
      "fromM",
      "toMm",
      "landingEndMm",
      "widthMm",
      "landingThicknessMm",
      "headroomMm",
      "bedM",
    ]) ||
    !triple(literal.fromM, metre) ||
    !triple(literal.toMm, mm) ||
    !triple(literal.landingEndMm, mm) ||
    !positive(literal.widthMm, 16000) ||
    !positive(literal.landingThicknessMm, 4000) ||
    !positive(literal.headroomMm, 16000) ||
    typeof literal.bedM !== "number" ||
    !metre(literal.bedM) ||
    !exact(profile, ["widthMm", "headroomMm", "thicknessMm", "gradePermille"]) ||
    !positive(profile.widthMm, 16000) ||
    profile.widthMm !== literal.widthMm ||
    !positive(profile.headroomMm, 16000) ||
    profile.headroomMm < literal.headroomMm ||
    !positive(profile.thicknessMm, 4000) ||
    !positive(profile.gradePermille, 1000) ||
    !rows(stations, 16) ||
    !stations.every(stop) ||
    !rows(corridors, 8) ||
    !corridors.every(lane) ||
    !rows(feet, 12) ||
    !feet.every(foot) ||
    !rows(required, 16) ||
    !required.every(path) ||
    !rows(forbidden, 14) ||
    !forbidden.every(path) ||
    required.length + forbidden.length > 29 ||
    !corridors.length ||
    !feet.length
  )
    return;
  const owners = corridors.map(({ lane }) => lane.id);
  const stationIds = new Set(stations.map(({ id }) => id));
  if (
    (stationIds.size !== stations.length ||
      !stationIds.has(exit) ||
      !stationIds.has(destination) ||
      !uniq([...owners, ...feet.map(({ id }) => id), source]) ||
      [...corridors.map(({ lane }) => lane), ...required, ...forbidden].some(
        ({ from, to }) => !stationIds.has(from) || !stationIds.has(to),
      ),
    feet.some(({ foundationId, deckId }) => foundationId !== source || !owners.includes(deckId)))
  )
    return;
  return {
    source,
    literal: {
      fromM: literal.fromM,
      toMm: literal.toMm,
      landingEndMm: literal.landingEndMm,
      widthMm: literal.widthMm,
      landingThicknessMm: literal.landingThicknessMm,
      headroomMm: literal.headroomMm,
      bedM: literal.bedM,
    },
    exit,
    destination,
    profile: {
      widthMm: profile.widthMm,
      headroomMm: profile.headroomMm,
      thicknessMm: profile.thicknessMm,
      gradePermille: profile.gradePermille,
    },
    stations,
    corridors,
    required,
    forbidden,
    feet,
    ...(clearance === "retained-pavement/v1" && { clearance }),
  };
}

/** Capture the selected measured stock of an already verified proposal; no mesh buffers. */
export function captureFixedGradePlan(
  source: DurableId,
  observed: LiteralRoadObservation,
  exit: DurableId,
  destination: DurableId,
  district: GroundedDistrictRequest,
  chosen: District,
  clearance?: FixedGradePlan["clearance"],
) {
  if (
    district.bedPins?.length ||
    district.junctionBedPins?.length ||
    district.junctionGrounding?.length ||
    chosen.beds.length ||
    chosen.junctionBeds.length ||
    !observed.obstacles ||
    observed.obstacles.length
  )
    return undefined;
  const { fromM, toMm, landingEndMm, widthMm, landingThicknessMm, headroomMm, bedM } = observed;
  const exactStations = new Map(chosen.value.network.stops.map((s) => [s.id, s]));
  const exactLanes = new Map(chosen.value.network.links.map((s) => [s.id, s]));
  return decodeFixedGradePlan({
    source,
    literal: { fromM, toMm, landingEndMm, widthMm, landingThicknessMm, headroomMm, bedM },
    exit,
    destination,
    profile: {
      widthMm: district.widthMm,
      headroomMm: district.headroomMm,
      thicknessMm: district.thicknessMm,
      gradePermille: district.gradePermille,
    },
    stations: district.stations.map(({ id }) => exactStations.get(id)),
    corridors: district.corridors.map(({ lane, grounding }) =>
      exactLanes.has(lane.id) ? { lane, grounding } : null,
    ),
    required: district.required,
    forbidden: district.forbidden ?? [],
    feet: chosen.supports.flatMap(({ proof }) => proof.bearings.map(({ request }) => request)),
    ...(clearance !== undefined && { clearance }),
  });
}

/** Reuse the ordinary grounded solver with precisely one selected candidate per station and foot. */
export function fixedGradeDistrict(plan: FixedGradePlan): GroundedDistrictRequest {
  return {
    frame,
    ...plan.profile,
    stations: plan.stations.map(({ id, atMm }) => ({ id, candidates: [{ atMm, cost: 0 }] })),
    corridors: plan.corridors.map((c) => ({ ...c, required: true, cost: 0 })),
    junctions: [],
    required: plan.required,
    forbidden: plan.forbidden,
    topologyLimit: 1,
    placementLimit: 64,
  };
}

export function exactRecordedPlan(raw: unknown) {
  const plan = decodeFixedGradePlan(raw);
  return plan && canonicalJson(raw) === canonicalJson(plan) ? plan : undefined;
}
