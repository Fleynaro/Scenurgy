import { RouteSkin } from "../core/skin";
import type { RoutePath } from "../core/index";
import { Pavement } from "./paving";
import { exposurePalette, roadExposure, type RoadSurfaceLook } from "./exposure";
export { wetAsphalt, type RoadSurfaceLook } from "./exposure";
export { priorityTableLength, type PriorityTableEnd } from "./priority-table";
import { markings } from "./markings";
import { roadPalette, roadPorts, roadSettings } from "./section";
import type { RoadEdits } from "./section";
export {
  admitRoad,
  checkRoadJoin,
  courses,
  roadFields,
  roadPalette,
  roadPorts,
  roadSection,
  roadSettings,
} from "./section";
export type { RoadEdits, RoadSettings } from "./section";

/**
 * @param path - Centre line and vertical profile, metres and degrees.
 * @param edits - Independent scalar cross-section and finish choices.
 * @param lod - Requested representation only.
 * @param signal - Optional cancellation fence.
 * @param profile - Explicit vertical planar slab option for an indexed grade junction.
 * The default keeps all historical normal-depth roadway geometry and recipe bytes.
 * @returns One native build, shared until the final choice of seal or observation.
 */
function assemble(
  path: RoutePath,
  edits: RoadEdits = {},
  lod: 0 | 1 | 2 = 0,
  signal?: AbortSignal,
  profile?: "vertical-planar",
  look?: RoadSurfaceLook,
) {
  signal?.throwIfAborted();
  const p = roadSettings(edits),
    ports = roadPorts(path, p);
  const exposure = roadExposure(look);
  const skin = new RouteSkin("roadway", lod, exposurePalette(roadPalette(p), exposure));
  const road = new Pavement(
    skin,
    "run",
    path,
    p,
    profile === "vertical-planar" ? true : undefined,
    exposure,
  );
  const damaged = road.build();
  markings(road);
  return {
    skin,
    ports,
    damaged,
    inputs: { path, p, ...(profile && { profile }) },
  };
}

/** @param path - Native centre line and vertical profile, metres and degrees.
 * @param edits - Independent section and finish controls. @param lod - Resident detail.
 * @param signal - Cooperative cancel. @param profile - Optional vertical planar grade.
 * @returns Actual indexed draws, contact and sockets, not an SDK receipt. */
export function projectRoadway(
  path: RoutePath,
  edits: RoadEdits = {},
  lod: 0 | 1 | 2 = 0,
  signal?: AbortSignal,
  profile?: "vertical-planar",
  look?: RoadSurfaceLook,
) {
  const { skin, ports, damaged } = assemble(path, edits, lod, signal, profile, look);
  return { ...skin.project(signal), ports, damaged };
}

/** @param path - Native centre line and vertical profile, metres and degrees.
 * @param edits - Independent section and finish controls. @param lod - Resident detail.
 * @param signal - Cooperative cancel. @param profile - Optional vertical planar grade.
 * @returns The same native construction with a sealed, validated recipe. */
export async function buildRoadway(
  path: RoutePath,
  edits: RoadEdits = {},
  lod: 0 | 1 | 2 = 0,
  signal?: AbortSignal,
  profile?: "vertical-planar",
) {
  const { skin, inputs, ports, damaged } = assemble(path, edits, lod, signal, profile);
  const out = await skin.build(ports, inputs, signal);
  return { ...out, ports, damaged };
}
export {
  buildInterchange,
  projectInterchange,
  offerRoundabout,
  offerChannelizedTurn,
  junctionPavedFootprint,
  planNetwork,
  readNetwork,
  measuredWidth,
} from "./interchange";
export type { RoadNetwork, RoadNode, RoadLink } from "./interchange";
export { raisedRailMotorPartition, raisedRailRoadEnvelope } from "./interchange/motor-bands";
export type { RaisedRailMotorPartition } from "./interchange/motor-bands";
export { diamond, market, orbital, roundabout } from "./interchange/examples";
export { turningRings, turnHeadEnd, turnHeadLateralMax, type TurnEnd, type TurnHead } from "./turn-head";

export { dividedCrossing, type DividedCrossing } from "./interchange/divided-crossing";

export { minimumRefugeRoad, type RefugeEnd } from "./refuge-crossing";
export { projectTurnBay, turnBaySection, turnBayWidthAt, type TurnBay } from "./turn-bay";
