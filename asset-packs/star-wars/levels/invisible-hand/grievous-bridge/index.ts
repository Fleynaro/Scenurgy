import { buildGrievousFittings } from "./fittings";
import { buildGrievousStructure } from "./structure";

/** Both entry points consume the same room-local survey. Never append the old
 * bridge: its roof and panes would occlude the windows of the fitted room. */
export function buildGrievousBridge(lod: 0 | 1 | 2) {
  return { meshes: [...buildGrievousStructure(lod), ...buildGrievousFittings(lod)] };
}
