import { canonicalJson, parseSymbol } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { readFaces } from "@scenurgy/generation/routes/mesh";
import type { Face, Point } from "@scenurgy/generation/routes/mesh";
import { inspectRouteStrip } from "@scenurgy/generation/routes/strip";
import {
  buildHallUpperPassage,
  hallShellProfile,
  hallUpperPassageVersion,
  measureHallUpperPassage,
} from "../../hall-shell";
import type { HallUpperPassageRequest } from "../../hall-shell";
import { measuredEnvelope, stripAt } from "./parts";
import type { PartPose, PartProvider, PartReadback } from "./parts";
import { hallRouteProfile } from "./storey-route";
import type { HallRouteLayer } from "./storey-route";
import { gapSquared, levelDatum } from "./survey";
import type { ConstructionSurvey } from "./survey";

const shell = hallShellProfile,
  route = hallRouteProfile;
const building = { length: shell.planDepthMm, width: shell.planWidthMm };

/** @param centreMm - Lateral displacement from the entrance datum.
 * @returns An aperture with the stock entrance profile. Retaining one
 * lattice unit on each flank keeps the facade piers positive. */
function exit(centreMm: number) {
  const half = shell.entryWidthMm / 2;
  if (
    !Number.isSafeInteger(centreMm) ||
    centreMm % shell.anchorQuantumMm ||
    Math.abs(centreMm) + half + shell.anchorQuantumMm > shell.planWidthMm / 2
  )
    return;
  return { centreMm, widthMm: shell.entryWidthMm, heightMm: shell.entryHeightMm };
}

/** @param at - West threshold, in a measured survey. @param offset - Pinned
 * upper door displacement. @param survey - Shared grid and every water claim.
 * @param signal - Cancellation fence. @returns A datum only after the entire
 * foundation has the same dry support, not just the stair landing. */
function design(at: PartPose, offset: number, survey: ConstructionSurvey, signal: AbortSignal) {
  const upperExit = exit(offset);
  const pad = stripAt(at, building.length, building.width);
  if (
    !upperExit ||
    !survey.grid.protectedComplete ||
    survey.grid.protected.some((wet) => gapSquared(wet, pad) === 0)
  )
    return;
  const level = levelDatum(survey, pad, signal);
  if (level === undefined) return;
  // The common terrace finish is 125 mm above the actual ground surface.
  const pose = { frame: survey.grid.frame, westMm: at.x, centerZmm: at.z, floorMm: level + 125 };
  return { pose, upperExit };
}

/** @param request - A registered shell placement with a displaced exit.
 * @param mesh - Actual materialization, never a logical port claim.
 * @param others - Already placed adjacent owners, in the same physical frame.
 * @param signal - Bounded survey fence.
 * @returns The measured departure and all turns between the certified
 * landing and the physical aperture. The endpoint alone cannot certify this
 * route: a solid rolled into the middle of either leg must block the whole
 * transition even if the stair and the doorway are both open.
 *
 * The ascent ends east of the well. In its half-mm basis cover a transverse
 * swept strip at that station, then a longitudinal one to the actual exit.
 * Both legs contain the complete turn square; no diagonal corner cutting.
 * Every footprint patch belongs to the shell, never to the adjacent roof. */
export function measureUpperWalk(
  request: HallUpperPassageRequest,
  mesh: HallRouteLayer,
  others: readonly HallRouteLayer[],
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (others.length > 8 || others.some((p) => p.frame !== request.frame)) return;
  const mouth = measureHallUpperPassage(request, mesh, signal);
  if (!mouth) return;
  const departure = mouth.at,
    landing: Vec3 = [
      request.westMm + route.finishX / 2,
      departure[1],
      request.centerZmm + route.stairZ / 2,
    ],
    turn: Vec3 = [landing[0], landing[1], departure[2]];
  const origin: Point = [2 * landing[0], 2 * landing[1], 2 * landing[2]];
  const dx = 2 * (departure[0] - landing[0]),
    dz = 2 * (departure[2] - landing[2]),
    r = route.halfWidth;
  if (dx < r || mouth.widthMm < r) return;
  const sections = [
    { x0: -r, x1: r, z0: Math.min(0, dz) - r, z1: Math.max(0, dz) + r, axis: 2 },
    { x0: -r, x1: dx, z0: dz - r, z1: dz + r, axis: 0 },
  ] as const;
  for (const stream of ["geometry", "collision"] as const) {
    const streams = new Map<string, readonly Face[]>();
    let count = 0;
    for (const [i, owner] of [mesh, ...others].entries()) {
      signal.throwIfAborted();
      const faces = readFaces(owner[stream], origin);
      if (typeof faces === "string" || (count += faces.length) > 16384) return;
      streams.set(String(i), faces);
    }
    for (const { x0, x1, z0, z1, axis } of sections) {
      const reason = inspectRouteStrip(streams, {
        support: {
          owner: "0",
          patch: { normal: 1, sign: 1, plane: 0, u: 0, v: 2, u0: x0, u1: x1, v0: z0, v1: z1 },
        },
        clearance: {
          min: [x0, 0, z0],
          max: [x1, route.height, z1],
          alongAxis: axis,
          omitUpperX: false,
        },
      });
      if (reason) return;
    }
  }
  return { landing, turn, mouth };
}

/** @param part - Reconstructed physical record. @param at - Accepted anchor.
 * @param offset - Installed architecture, not the part's self-description.
 * @param survey - Current land grant. @param signal - Cancellation fence.
 * @returns Whether the independently reproduced edition, complete bounds,
 * clearance, radii and lower/upper apertures still agree on both streams. */
export function fitsUpper(
  part: PartReadback,
  at: PartPose,
  offset: number,
  survey: ConstructionSurvey,
  signal: AbortSignal,
) {
  const d = design(at, offset, survey, signal);
  if (
    !d ||
    !part.mesh ||
    !part.pose ||
    part.upperExitOffsetMm !== offset ||
    part.run ||
    part.parcel ||
    canonicalJson(d.pose) !== canonicalJson(part.pose) ||
    part.floor !== d.pose.floorMm ||
    part.aperture?.width !== shell.entryWidthMm ||
    part.aperture.height !== shell.entryHeightMm ||
    part.aperture.reach !== 750 ||
    !measureUpperWalk({ ...d.pose, upperExit: d.upperExit }, part.mesh, [], signal)
  )
    return false;
  const actual = measuredEnvelope(part.mesh);
  return (
    actual.bottom === part.bottom &&
    actual.top === part.top &&
    canonicalJson(actual.footprint) === canonicalJson(part.footprint)
  );
}

/** @param part - Recovered enclosure, with the actual entered position.
 * @param others - Connected providers. @param signal - Cancellation fence.
 * @returns The through-floor walk and measured outward mouth, or refusal. */
export function upperDeparture(
  part: PartReadback,
  others: readonly HallRouteLayer[],
  signal: AbortSignal,
) {
  const upperExit = part.upperExitOffsetMm === undefined ? undefined : exit(part.upperExitOffsetMm);
  if (!upperExit || !part.pose || !part.mesh) return;
  return measureUpperWalk({ ...part.pose, upperExit }, part.mesh, others, signal);
}

/** @param namespace - Independent architectural publisher.
 * @param centreMm - Signed Z displacement of the upper opening, in the
 * shell's own frame. @returns An installable shelter, not its neighbours.
 * A role can request the shell, connect it later or use stock suppliers
 * for the approach and ascent. No provider here owns an external route. */
export function upperWalkProvider(namespace: string, centreMm: number): PartProvider {
  if (!exit(centreMm)) throw RangeError("Upper portal exceeds the facade");
  return {
    id: parseSymbol(namespace + ":gallery", ""),
    type: parseSymbol(namespace + ":ThroughHall", ""),
    label: "Two-storey shelter with displaced upper exit",
    interfaces: ["circulation:Shelter"],
    version: hallUpperPassageVersion + "/through-walk/v1",
    upperExitOffsetMm: centreMm,
    size: { ...building },
    cost: 3,
    ports: () => ({
      arrival: 0,
      foundation: 0,
      well: 0,
      departure: { x: building.length, z: centreMm },
    }),
    envelope(at) {
      const eave = shell.eaveOverhangMm;
      return stripAt(
        { x: at.x - eave, z: at.z },
        building.length + 2 * eave,
        building.width + 2 * eave,
      );
    },
    measure(at, _size, survey, signal) {
      const d = design(at, centreMm, survey, signal);
      if (!d) return;
      const request = { ...d.pose, upperExit: d.upperExit };
      const mesh = buildHallUpperPassage(request);
      if (!measureUpperWalk(request, mesh, [], signal)) return;
      return {
        ...measuredEnvelope(mesh),
        frame: mesh.frame,
        pose: d.pose,
        mesh,
        floor: d.pose.floorMm,
        upperExitOffsetMm: centreMm,
        aperture: { width: shell.entryWidthMm, height: shell.entryHeightMm, reach: 750 },
      };
    },
  };
}
