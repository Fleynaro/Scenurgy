import { canonicalHash, decodeBoundedJson, freezeData } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import { exactGroundProof, roadBearingVersion } from "./bearing";
import type { BearingCandidate } from "./bearing-chain";
import { proposeGroundedDistrictRoads } from "./grounded-district";
import type {
  GroundedDistrictChoice,
  GroundedDistrictRequest,
  GroundedDistrictSurvey,
} from "./grounded-district";
import { planarRoadDeckVersion } from "./planar-deck";

type Found = Extract<GroundedDistrictChoice, { kind: "Proposed" }>;
type Mesh = RoadNetworkDemand["links"][number]["mesh"];
type PhysicalPlacement = Found["supports"][number]["proof"]["bearings"][number];
const stock = [planarRoadDeckVersion, roadBearingVersion] as const;
const version = "settlement:road-choice/v1";
const fineVersion = "settlement:road-choice/v2";
const wireLimit = {
  maxBytes: 96 * 1024,
  maxDepth: 12,
  maxNodes: 12000,
  maxArrayItems: 128,
  maxObjectFields: 24,
} as const;
const compareId = <T extends { readonly id: string }>(a: T, b: T) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const name = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 192;
const hash = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/u.test(v);
const point = (v: unknown): v is Vec3 =>
  Array.isArray(v) && v.length === 3 && v.every((x) => Number.isSafeInteger(x));
const names = (v: unknown): v is readonly string[] =>
  Array.isArray(v) && v.length <= 64 && v.every(name) && new Set(v).size === v.length;

function mapRows<T>(raw: unknown, max: number, accepts: (v: unknown) => v is T) {
  if (!Array.isArray(raw) || raw.length > max) return undefined;
  const map = new Map<string, T>();
  for (const row of raw as readonly unknown[]) {
    if (!Array.isArray(row) || row.length !== 2) return undefined;
    const key: unknown = row[0],
      values: unknown = row[1];
    if (!name(key) || map.has(key) || !accepts(values)) return undefined;
    map.set(key, values);
  }
  return map;
}

async function meshPin(mesh: Mesh) {
  // Render and contact indices have separate ownership and winding. Never flatten them into a
  // bounding box, an unordered vertex cloud or a screenshot. These are bounded stock meshes.
  return canonicalHash(
    [mesh.geometry, mesh.collision].map((m) => ({
      positions: Array.from(m.positions, (x) => (Object.is(x, -0) ? "-0" : x)),
      indices: [...m.indices],
    })),
  );
}

/** Both digests are picked by the host from the original World instruction and immutable
 * retained survey. A caller cannot choose a new scope by editing the transported record. */
export interface RoadChoiceScope {
  readonly intent: string;
  readonly survey: string;
}

async function describe(choice: Found, scope: RoadChoiceScope) {
  const { network, evidence } = choice.value;
  const lanes = [...network.links].sort(compareId);
  const pads = [...(network.junctions ?? [])].sort(compareId);
  const beds = (src: Found["beds"]) =>
    src
      .map(({ road, bed }) => ({ id: road, bed }))
      .sort(compareId)
      .map(({ id, bed }) => [id, bed] as const);
  const lanesUp = choice.supports
    .map(({ lane, proof }) => ({ id: lane, bearings: proof.bearings }))
    .sort(compareId);
  const padsUp = choice.junctionSupports
    .map(({ junction, proof }) => ({ id: junction, bearings: proof.bearings }))
    .sort(compareId);
  const picked = (
    rows: { readonly id: DurableId; readonly bearings: readonly PhysicalPlacement[] }[],
  ) => rows.map(({ id, bearings }) => [id, bearings.map(({ request }) => request.id)] as const);
  const columns = [...lanesUp, ...padsUp].flatMap((row) => row.bearings);
  // A recovery packet does not retain geometry or allow arbitrarily long chains to be hashed.
  if (columns.length > 64) return undefined;
  // Capture the small logical graph and scope in the same synchronous turn as both
  // mesh streams. The SHA jobs yield, while an editor may reuse its original arrays.
  const fineFoundations = columns
    .filter(({ request }) => request.foundationProof === exactGroundProof)
    .map(({ request }) => request.id)
    .sort();
  const record = {
    version: fineFoundations.length ? fineVersion : version,
    // The envelope and generated stock versions remain independent. A v1
    // layout is byte identical and never acquires this explicit new evidence.
    ...(fineFoundations.length && { fineFoundations }),
    stock,
    scope,
    stops: [...network.stops].sort(compareId).map(({ id, atMm }) => [id, [...atMm]] as const),
    pads: pads.map(({ id, demand }) => [id, [...demand.centreMm]] as const),
    lanes: lanes.map(({ id }) => id),
    laneBeds: beds(choice.beds),
    padBeds: beds(choice.junctionBeds),
    laneSupports: picked(lanesUp),
    padSupports: picked(padsUp),
  };
  const topology = {
    frame: network.frame,
    width: network.widthMm,
    ceiling: network.headroomMm,
    grade: network.gradePermille,
    required: network.required.map(({ from, to }) => ({ from, to })),
    // Bind the negative policy just as tightly as required paths. Omitting an empty
    // policy preserves the v1 digest of all previously recorded choices.
    ...(network.forbidden?.length
      ? { forbidden: network.forbidden.map(({ from, to }) => ({ from, to })) }
      : {}),
    paths: evidence.paths.map((path) => [...path]),
    lanes: lanes.map(({ id, from, to, mode, traffic }) => ({ id, from, to, mode, traffic })),
    junctions: pads.map(({ id, demand }) => ({ id, demand: structuredClone(demand) })),
  };
  const surfaceHashes = Promise.all(
    [...lanes, ...pads].map(async ({ id, mesh }) => [id, await meshPin(mesh)]),
  );
  const bearingHashes = Promise.all(
    columns.map(async ({ request, stock }) => [structuredClone(request), await meshPin(stock)]),
  );
  const [surfaces, bearings] = await Promise.all([surfaceHashes, bearingHashes]);
  return {
    ...record,
    witness: await canonicalHash({ ...topology, surfaces, bearings }),
  };
}

/** Detached cold record for an already independently verified choice. The writer must retain
 * its digest under the existing World authority; the reader never trusts a record's own digest. */
export async function captureRoadChoice(choice: Found, scope: RoadChoiceScope) {
  const { intent, survey } = scope;
  if (!hash(intent) || !hash(survey)) return undefined;
  const record = await describe(choice, { intent, survey });
  if (!record) return undefined;
  return freezeData({ record, digest: await canonicalHash(record, wireLimit) });
}

function pinCandidates(
  requested: readonly string[] | undefined,
  candidates: readonly BearingCandidate[],
  fine: ReadonlySet<string>,
) {
  if (!requested || candidates.length > 64) return [];
  const ids = new Set(requested);
  if (
    candidates.some(({ pinned, request }) => pinned && !ids.has(request.id)) ||
    new Set(candidates.map(({ request }) => request.id)).size !== candidates.length
  )
    return [];
  const chosen = candidates.filter(({ request }) => ids.has(request.id));
  if (
    chosen.length !== ids.size ||
    new Set(chosen.map(({ request }) => request.id)).size !== ids.size ||
    chosen.some(
      ({ request }) => (request.foundationProof === exactGroundProof) !== fine.has(request.id),
    )
  )
    return [];
  return chosen.map((c) => ({ ...c, pinned: true }));
}

/** Recover only the original admitted stops, selected topology and exact physical suppliers.
 * A nearby valid alternative is not this choice. The same native admission remains separate. */
export async function recoverRoadChoice(
  wire: string,
  expectedDigest: string,
  source: GroundedDistrictRequest,
  scope: RoadChoiceScope,
  survey: GroundedDistrictSurvey,
  signal?: AbortSignal,
): Promise<Found | undefined> {
  signal?.throwIfAborted();
  const { intent, survey: surveyDigest } = scope;
  if (!hash(expectedDigest) || !hash(intent) || !hash(surveyDigest)) return undefined;
  let raw: unknown;
  try {
    raw = decodeBoundedJson(wire, wireLimit);
    if ((await canonicalHash(raw, wireLimit)) !== expectedDigest) return undefined;
  } catch (error) {
    if (error instanceof Error) return undefined;
    throw error;
  }
  signal?.throwIfAborted();
  if (
    !isRecord(raw) ||
    (raw.version !== version && raw.version !== fineVersion) ||
    !isRecord(raw.scope) ||
    raw.scope.intent !== intent ||
    raw.scope.survey !== surveyDigest ||
    !Array.isArray(raw.stock) ||
    raw.stock.length !== 2 ||
    raw.stock[0] !== stock[0] ||
    raw.stock[1] !== stock[1] ||
    !hash(raw.witness) ||
    !names(raw.lanes) ||
    raw.lanes.length > 12
  )
    return undefined;

  const fine = new Set<string>();
  if (raw.version === fineVersion) {
    if (!names(raw.fineFoundations) || !raw.fineFoundations.length) return;
    for (const id of raw.fineFoundations) fine.add(id);
  } else if (Object.hasOwn(raw, "fineFoundations")) return;
  const stops = mapRows(raw.stops, 24, point),
    pads = mapRows(raw.pads, 4, point);
  const laneBeds = mapRows(raw.laneBeds, 12, name),
    padBeds = mapRows(raw.padBeds, 4, name);
  const laneSupports = mapRows(raw.laneSupports, 12, names),
    padSupports = mapRows(raw.padSupports, 4, names);
  if (!stops || !pads || !laneBeds || !padBeds || !laneSupports || !padSupports) return undefined;
  const choosePoint = (
    domain: GroundedDistrictRequest["stations"][number],
    selected: Vec3 | undefined,
  ) =>
    selected === undefined
      ? []
      : domain.candidates.filter(({ atMm }) => atMm.every((n, i) => n === selected[i]));
  const stations = source.stations.map((s) => ({
    ...s,
    candidates: choosePoint(s, stops.get(s.id)),
  }));
  const junctions = source.junctions.map((s) => ({
    ...s,
    candidates: choosePoint(s, pads.get(s.id)),
  }));
  if ([...stations, ...junctions].some(({ candidates }) => candidates.length !== 1))
    return undefined;
  const lanes = new Set(raw.lanes);
  const corridors = source.corridors.filter(({ lane }) => lanes.has(lane.id));
  if (
    corridors.length !== lanes.size ||
    source.corridors.some(({ lane, required }) => required && !lanes.has(lane.id))
  )
    return undefined;

  // Do not turn an over-budget catalog into an eligible fake by filtering before checking length.
  const pinBed = <T extends { readonly id: DurableId }>(
    choices: readonly T[],
    chosen: string | undefined,
  ) => (choices.length > 8 ? choices : choices.filter(({ id }) => id === chosen));
  const withPins: GroundedDistrictSurvey = {
    ...survey,
    beds: (lane, draft) => pinBed(survey.beds(lane, draft), laneBeds.get(lane.id)),
    junctionBeds: (pad, draft) =>
      pinBed(survey.junctionBeds?.(pad, draft) ?? [], padBeds.get(pad.id)),
    candidates: (lane, draft) =>
      pinCandidates(laneSupports.get(lane.id), survey.candidates(lane, draft), fine),
    junctionCandidates: (pad, draft) =>
      pinCandidates(padSupports.get(pad.id), survey.junctionCandidates?.(pad, draft) ?? [], fine),
  };
  const result = proposeGroundedDistrictRoads(
    {
      ...source,
      stations,
      junctions,
      topologyLimit: 1,
      corridors: corridors.map((c) => ({ ...c, required: true })),
    },
    withPins,
    signal,
  );
  if (result.kind !== "Proposed") return undefined;
  const measured = await captureRoadChoice(result, { intent, survey: surveyDigest });
  signal?.throwIfAborted();
  return measured?.digest === expectedDigest ? result : undefined;
}
