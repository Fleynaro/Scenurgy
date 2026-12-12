import { RouteSkin } from "../core/skin";
import type { RoutePath } from "../core/index";
import { Pavement } from "./paving";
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
 * @returns Physical proxy and observed optical ranges from one running course.
 */
export async function buildRoadway(
  path: RoutePath,
  edits: RoadEdits = {},
  lod: 0 | 1 | 2 = 0,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const p = roadSettings(edits),
    ports = roadPorts(path, p);
  const skin = new RouteSkin("roadway", lod, roadPalette(p));
  const road = new Pavement(skin, "run", path, p);
  const damaged = road.build();
  markings(road);
  const out = await skin.build(ports, { path, p }, signal);
  return { ...out, ports, damaged };
}
export { buildInterchange, planNetwork, readNetwork, measuredWidth } from "./interchange";
export type { RoadNetwork, RoadNode, RoadLink } from "./interchange";
export { diamond, market, orbital } from "./interchange/examples";
