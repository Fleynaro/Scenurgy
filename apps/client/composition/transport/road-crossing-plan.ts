import {
  ContractFault,
  canonicalJson,
  freezeData,
  parseDurableId,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { GenerationIR, Vec3 } from "@scenurgy/contracts";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import { siteAuthority } from "@scenurgy/settlement-pack/specialists";
import {
  bearingPositions,
  type BearingPositions,
} from "@scenurgy/settlement-pack/transport/bearing-positions";
import type { BearingCandidate } from "@scenurgy/settlement-pack/transport/bearing-chain";
import {
  measureBearingSeat,
  type RoadBearingSurvey,
} from "@scenurgy/settlement-pack/transport/bearing";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type {
  GroundedDistrictRequest,
  GroundedDistrictSurvey,
} from "@scenurgy/settlement-pack/transport/grounded-district";
import type { GenerationSnapshot } from "@scenurgy/generation";
import type { inspectInstalledRoadOutlet, InstalledRoadOutlet } from "../road-sources";
import { withMeasuredRoadClearance } from "../../rendering/site/transport/clearance-policy";
import type { RoadClearanceProfile } from "../../rendering/site/transport/clearance";
import type { LayeredRoadPlan } from "../../rendering/site/transport/execute";
import type { TransportGrant } from "../../rendering/site/transport/publication";
import type { RoadRecoveryPorts } from "../../rendering/site/transport/road-group";
import { roadSourceLeaseCurrent, type RoadSource } from "../../rendering/site/transport/source";
import type { PrepareRoadSeats } from "../../compute/road-seats";
import type { RoadSeat } from "../../compute/road-seats/wire";

type Nomination = NonNullable<ReturnType<typeof inspectInstalledRoadOutlet>>;
type Window = Pick<RoadClearanceProfile, "minMm" | "maxMm">;
type Slot = TransportGrant["members"][number];
type Station = BearingPositions["start"];
type Foot = {
  readonly slot: Slot;
  readonly firstMm: number;
  readonly seat: Extract<
    ReturnType<typeof bearingPositions>,
    { kind: "Candidates" }
  >["alternatives"][number]["seat"];
};
type Foundation = RoadBearingSurvey["foundation"];
type Observation = { readonly foot: Foot; readonly foundation: Foundation };
type PreparedSeat = (foot: number, capMm: number) => RoadSeat;
export type CrossingCommand = Parameters<RoadRecoveryPorts["project"]>[0];
export interface CrossingProjection {
  readonly plan: LayeredRoadPlan;
  readonly window: Window;
  readonly foundationId: BearingPositions["foundationId"];
  readonly supports: readonly (readonly Foot[])[];
}

// Exact stock lattice and one narrow elevated deck envelope. This profile
// describes a static crossing, not a vehicle standard or load rating.
const quantumMm = 125;
const widthMm = 2500;
const footingMm = 1000;
const thicknessMm = 500;
const headroomMm = 3000;
const samplesPerSide = 4;
const extraHeightsMm = [0, 500, 1500, 3000] as const;
const floor = (n: number) => Math.floor(n / quantumMm) * quantumMm;
const ceil = (n: number) => Math.ceil(n / quantumMm) * quantumMm;
const nearest = (n: number) => Math.round(n / quantumMm) * quantumMm;
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);

/** Recovered input is checked again even though a new admission already narrows these literals. */
const supportsStaticCommit = ({
  extent,
  evidence,
}: {
  readonly extent: unknown;
  readonly evidence: unknown;
}) => extent === "declaredRoles" && evidence === "staticGeometry";

/** Recognize the registered operation, not a preset or pre-authored street layout.
 * This v1 writer supports only the full retained-Site selector scope and a
 * separate one-page grant; it must not discard a narrower hard spatial pin. */
export function crossingRequirement(ir: GenerationIR) {
  const [clause] = ir.constraints;
  if (
    ir.constraints.length !== 1 ||
    clause?.strength !== "hard" ||
    clause.expression.kind !== "call" ||
    clause.expression.op !== "roads:crossing" ||
    clause.expression.args.length !== 2 ||
    !supportsStaticCommit(ir.commit) ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    ir.entities.length ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length
  )
    return;
  const [port, grade] = clause.expression.args;
  if (
    port?.kind !== "literal" ||
    typeof port.value !== "string" ||
    !port.value.length ||
    grade?.kind !== "literal" ||
    typeof grade.value !== "number" ||
    !Number.isSafeInteger(grade.value) ||
    grade.value < 1 ||
    grade.value > 1000
  )
    return;
  return { port: port.value, grade: grade.value };
}

/** @param option - Issued outlet and original direction. @param nomination -
 * Its exact live page authority. @returns A necessary aperture for the existing
 * fixed span profile, or no projection. It does not observe pavement, supports
 * or clearance, and must never be used as physical feasibility evidence. */
export function crossingPageAperture(
  option: InstalledRoadOutlet,
  { pitch, datum, scope: source }: Nomination,
) {
  const pitchMm = pitch * 1000;
  const halfPageMm = Math.min(64000, floor((frontierSide * pitchMm) / 2));
  // The first exterior station is measured at its cell centre. The small
  // alignment to the stock lattice moves only proposed upper geometry, not
  // the signed surface. The retained road's canonical continuation is axial.
  const centre = ([0, 1] as const).map((axis) =>
    nearest(
      (option.at[axis] + option.out[axis] + 0.5 - (source.cell[axis] + 0.5) * frontierSide) *
        pitchMm,
    ),
  );
  const cross = option.out[0] === 0 ? 0 : 1,
    along = cross === 0 ? 1 : 0;
  const x = centre[cross],
    z = centre[along];
  if (x === undefined || z === undefined || !Number.isFinite(datum)) return;
  // Two survey spacings each side at most. Shrink to fit this single page
  // without moving the signed street or pretending the next page was granted.
  const halfSpan = Math.min(floor(2 * pitchMm), halfPageMm - Math.abs(x) - quantumMm),
    guard = ceil(pitchMm / 2);
  if (halfSpan - guard < footingMm || Math.abs(z) + widthMm / 2 > halfPageMm) return;
  return { cross, x, z, halfSpan, guard };
}

/** Generate a perpendicular dry-mouth span from the selected outlet rather than
 * from a list of stops. All candidate elevations and footing slots are derived
 * deterministically so recovery does not have to guess from the winning stock. */
export function projectCrossing(
  option: InstalledRoadOutlet,
  nomination: Nomination,
  { ir, intent, priorRevision }: CrossingCommand,
  { head }: GenerationSnapshot,
): CrossingProjection | undefined {
  const { kit, scope: source, datum } = nomination;
  const request = crossingRequirement(ir),
    pin = kit.metadata.packPin("roads");
  if (
    !request ||
    request.port !== option.port ||
    !pin ||
    ir.expectedRevision !== priorRevision ||
    source.sourceRevision > priorRevision ||
    source.world !== head.world ||
    source.timeline !== head.timeline ||
    source.catalog !== head.catalog ||
    intent.catalog !== source.catalog ||
    !same(ir.scope, siteAuthority(head, kit).scope)
  )
    return;
  const frame = parseDurableId(["road-page", ...source.cell].join(":"), ""),
    foundationId = parseDurableId(["frontier", ...source.cell].join(":"), "");
  const durable = (label: string) => parseDurableId("roads:" + intent.hash + ":" + label, "");
  const slot = (label: string, kind: Slot["kind"]): Slot => ({
    owner: durable(label),
    role: parseLocalId(label, ""),
    kind,
    provider: parseSymbol("roads:build." + kind, ""),
    output: parseSymbol(kind === "lane" ? "roads:Lane" : "roads:Bearing", ""),
  });

  const aperture = crossingPageAperture(option, nomination);
  if (!aperture) return;
  const { cross, x, z, halfSpan, guard } = aperture;
  const position = (v: number, y: number): Vec3 => (cross === 0 ? [v, y, z] : [z, y, v]);
  const low = position(x - halfSpan, 0),
    high = position(x + halfSpan, 0),
    lane = slot("span", "lane"),
    from = durable("first"),
    to = durable("last");
  // Nominate candidate surfaces above the original rim station datum. Only
  // the independent actual traffic/terrain receipt can accept a candidate.
  const nominalY = ceil(datum * 1000 + headroomMm + thicknessMm + quantumMm);
  const levels = extraHeightsMm
    .map((offset) => nominalY + offset)
    .filter((y) => Math.abs(y) <= 64000);
  if (!levels.length) return;
  const stations = (p: Station) =>
    levels.map((height, cost) => ({ atMm: [p[0], height, p[2]] as const, cost }));

  const run = 2 * halfSpan;
  const supports: CrossingProjection["supports"][number][] = [];
  for (const [side, bounds] of [
    ["first", { firstMm: 0, lastMm: halfSpan - guard }],
    ["last", { firstMm: halfSpan + guard, lastMm: run }],
  ] as const) {
    const profile = {
      widthMm: footingMm,
      lengthMm: footingMm,
      windows: [bounds],
      cap: samplesPerSide,
    };
    // On a level deck longitudinal congruence is independent of Y. Enumerate
    // only identities here; actual shoulder heights are not known until the crop.
    const choices = bearingPositions({
      ...profile,
      frame,
      deckId: lane.owner,
      foundationId,
      start: low,
      end: high,
    });
    if (choices.kind !== "Candidates") return;
    supports.push(
      choices.alternatives.map(({ seat, firstMm }, i) => ({
        slot: slot("foot." + side + "." + String(i), "bearing"),
        firstMm,
        seat,
      })),
    );
  }
  const [first, last] = supports;
  if (!first || !last) return;
  const assignments = first.flatMap((a) => last.map((b) => [lane.role, a.slot.role, b.slot.role]));
  const start = Math.min(low[0], high[0]),
    end = Math.max(low[0], high[0]),
    front = Math.min(low[2], high[2]),
    back = Math.max(low[2], high[2]);
  const halfWidth = widthMm / 2;
  const window =
    cross === 0
      ? { minMm: [start, front - halfWidth] as const, maxMm: [end, back + halfWidth] as const }
      : { minMm: [start - halfWidth, front] as const, maxMm: [end + halfWidth, back] as const };
  return freezeData({
    window,
    foundationId,
    supports,
    plan: {
      source,
      fence: {
        sourceOwner: source.owner,
        frame,
        continuity: ir.context.continuity,
        packageDigest: pin.digest,
        members: [lane, ...supports.flatMap((s) => s.map((r) => r.slot))],
        assignments,
      },
      demand: {
        frame,
        stations: [
          { id: from, candidates: stations(low) },
          { id: to, candidates: stations(high) },
        ],
        junctions: [],
        required: [{ from, to }],
        widthMm,
        headroomMm,
        thicknessMm,
        gradePermille: request.grade,
        topologyLimit: 1,
        // One spare visit distinguishes visiting every exact pair from a quota stop.
        placementLimit: levels.length ** 2 + levels.length + 1,
        corridors: [
          {
            lane: { id: lane.owner, from, to, mode: "level", traffic: "both" },
            required: true,
            cost: 0,
            // Neither single bank can support the opposite end within this
            // bound. The independent solver must use one of each granted slot.
            grounding: { minCount: 2, maxGapMm: halfSpan + guard - quantumMm },
          },
        ],
      },
    },
  });
}

/** @returns Whether an actual indexed triangle covers this point in plan.
 * The selected level must straddle real pavement in both streams, not merely
 * fit some dry ground elsewhere in the same page. The clearance port checks Y. */
function pavedAt(mesh: RouteMesh, xM: number, zM: number) {
  const orient = (ax: number, az: number, bx: number, bz: number) =>
    (bx - ax) * (zM - az) - (bz - az) * (xM - ax);
  const { positions, indices } = mesh;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * Number(indices[i]),
      b = 3 * Number(indices[i + 1]),
      c = 3 * Number(indices[i + 2]);
    const ax = Number(positions[a]),
      az = Number(positions[a + 2]),
      bx = Number(positions[b]),
      bz = Number(positions[b + 2]),
      cx = Number(positions[c]),
      cz = Number(positions[c + 2]);
    if ((bx - ax) * (cz - az) === (bz - az) * (cx - ax)) continue;
    const ab = orient(ax, az, bx, bz),
      bc = orient(bx, bz, cx, cz),
      ca = orient(cx, cz, ax, az);
    if ((ab >= 0 && bc >= 0 && ca >= 0) || (ab <= 0 && bc <= 0 && ca <= 0)) return true;
  }
  return false;
}

/** Read the existing pavement and only metered stock-foot crops. These
 * actual two-stream observations remain in the World host after preparation. */
function crossingObservations(
  projection: CrossingProjection,
  source: RoadSource,
  signal: AbortSignal,
): readonly Observation[] | undefined {
  const { window, supports, foundationId } = projection;
  if (source.landId !== foundationId || source.port !== projection.plan.source.port) return;
  const lower = source.surface(source.landId, "path");
  if (lower.kind === "Rejected" && lower.reason === "BudgetExceeded")
    throw new ContractFault("BudgetExceeded", "", "Lower pavement lookup exhausted");
  const centreX = (window.minMm[0] + window.maxMm[0]) / 2000,
    centreZ = (window.minMm[1] + window.maxMm[1]) / 2000;
  if (
    lower.kind !== "Surface" ||
    ![lower.geometry, lower.collision].every((part) => pavedAt(part, centreX, centreZ))
  )
    return undefined;

  // The crop depends only on XZ, not the height of its prospective column.
  // Up to eight disjoint candidate reads per issuance. Unreadable local crops
  // do not supply a seat and do not invalidate independently proven siblings.
  const observed: Observation[] = [];
  for (const side of supports) {
    const before = observed.length;
    for (const foot of side) {
      signal.throwIfAborted();
      const crop = source.bearing(foot.seat);
      if (crop.kind === "Patch") observed.push({ foot, foundation: crop.foundation });
      else if (crop.reason === "BudgetExceeded")
        throw new ContractFault("BudgetExceeded", "", "Road footing envelope exhausted");
    }
    if (observed.length === before) return undefined;
  }
  return observed;
}

/** Use auxiliary seats to visit existing stock candidates, never as proof.
 * The host's ordinary solver still checks the real geometry and collision. */
function crossingSurvey(
  projection: CrossingProjection,
  source: RoadSource,
  demand: GroundedDistrictRequest,
  signal: AbortSignal,
  observed: readonly Observation[],
  prepared?: PreparedSeat,
): GroundedDistrictSurvey | undefined {
  const measured = new Map<number, readonly BearingCandidate[]>();
  const checked = withMeasuredRoadClearance(
    source,
    demand,
    {
      admits: () => true,
      beds: () => [],
      candidates(lane, network) {
        const a = network.stops.find(({ id }) => id === lane.from)?.atMm,
          b = network.stops.find(({ id }) => id === lane.to)?.atMm;
        if (!a || !b || a[1] !== b[1]) return [];
        const y = a[1] - thicknessMm;
        const prior = measured.get(y);
        if (prior) return prior;
        const rows: BearingCandidate[] = [];
        const midpoint = Math.abs(a[0] - b[0]) / 2 + Math.abs(a[2] - b[2]) / 2;
        const atHeight = (p: Vec3): Vec3 => [p[0], y, p[2]];
        for (const [index, { foot, foundation }] of observed.entries()) {
          const request = {
            ...foot.seat,
            id: foot.slot.owner,
            fromMm: atHeight(foot.seat.fromMm),
            toMm: atHeight(foot.seat.toMm),
          };
          const ground = prepared?.(index, y);
          // The worker still prepares the old, fast numerical basis. A null
          // is not new authority: test only an unrepresentable original crop,
          // never a complete legacy refusal, unknown sample, or exhausted budget.
          const measured =
            ground === undefined || ground === null
              ? measureBearingSeat(
                  request,
                  foundation,
                  signal,
                  prepared ? "only-fine" : "allow-fine",
                )
              : undefined;
          if (
            ground === "BudgetExceeded" ||
            (measured?.kind === "Rejected" && measured.reason === "BudgetExceeded")
          )
            throw new ContractFault("BudgetExceeded", "", "Road seat envelope exhausted");
          const supported =
            typeof ground === "number"
              ? { ...request, groundMm: ground }
              : measured?.kind === "Measured"
                ? measured.request
                : undefined;
          if (supported)
            rows.push({
              request: supported,
              foundation,
              cost: Math.abs(foot.firstMm - midpoint),
            });
        }
        measured.set(y, rows);
        return rows;
      },
    },
    projection.window,
    signal,
  );
  if (checked.kind === "Prepared") return checked.survey;
  if (checked.reason === "BudgetExceeded")
    throw new ContractFault("BudgetExceeded", "", "Road clearance envelope exhausted");
  return undefined;
}

/** Independent read, used by F11 and cold recovery as well as headless solve.
 * It never consumes a residency or Worker result from the preceding trial. */
export function surveyCrossing(
  projection: CrossingProjection,
  source: RoadSource,
  demand: GroundedDistrictRequest,
  signal: AbortSignal,
) {
  const observed = crossingObservations(projection, source, signal);
  return observed && crossingSurvey(projection, source, demand, signal, observed);
}

/** Only the pure footing search borrows a Worker. The current signed source,
 * both cropped original streams and all clearance rules remain with the host. */
export async function prepareCrossingSurvey(
  projection: CrossingProjection,
  source: RoadSource,
  demand: GroundedDistrictRequest,
  signal: AbortSignal,
  prepare: PrepareRoadSeats,
): Promise<GroundedDistrictSurvey | undefined> {
  const observed = crossingObservations(projection, source, signal);
  const [from, to] = demand.stations;
  if (!observed || !from || !to || demand.stations.length !== 2) return;
  const endings = new Set(to.candidates.map(({ atMm }) => atMm[1]));
  const capsMm = [
    ...new Set(
      from.candidates
        .filter(({ atMm }) => endings.has(atMm[1]))
        .map(({ atMm }) => atMm[1] - demand.thicknessMm),
    ),
  ];
  if (!capsMm.length) return;
  const columns = new Map(capsMm.map((height, i) => [height, i]));
  // Certify source clearance before sending work. Neither the planner nor the
  // optional lookup can observe this closure until its complete reply arrives.
  const prepared: { rows?: Awaited<ReturnType<PrepareRoadSeats>> } = {};
  const survey = crossingSurvey(projection, source, demand, signal, observed, (index, height) => {
    const column = columns.get(height);
    const ground = column === undefined ? undefined : prepared.rows?.[index]?.[column];
    if (ground === undefined) throw Error("Missing prepared road seat");
    return ground;
  });
  if (!survey) return;
  const current = () => roadSourceLeaseCurrent(source);
  prepared.rows = await prepare(
    {
      catalog: source.catalog,
      survey: source.survey,
      capsMm,
      feet: observed.map(({ foot, foundation }) => ({
        seat: { ...foot.seat, id: foot.slot.owner },
        foundation,
      })),
    },
    signal,
    current,
  );
  signal.throwIfAborted();
  return current() ? survey : undefined;
}
