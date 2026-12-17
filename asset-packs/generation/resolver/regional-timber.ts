import type { ResolveRequest, Values } from "../contracts";

type Plan = Readonly<{ width: number; depth: number; floors: number }>;

/**
 * @param request - A dwelling already selected by the regional land-use plan.
 * @param plan - Existing timber supplier and its original wall dimensions.
 * @param draw - Labelled supplier samples shared with the skyline.
 * @returns A coherent roof, wall and window section, never a new parcel.
 *
 * A compact village and an urban homestead use the same centre-door survey.
 * The latter may already pin its depth and entrance axis to match the garden
 * and fence. Never replace those, a custom roof, or an authored facade.
 */
export function timberProgramme(
  request: ResolveRequest,
  plan: Plan,
  draw: (key: string) => number,
): Values {
  const { context: c, frontage, maxWidth, maxDepth, params } = request;
  if (frontage !== "private" || c?.region !== "russia" ||
      (c.era !== undefined && c.era !== "modern") ||
      c.landUse === "industrial" || c.landUse === "service" ||
      (c.urbanDetail ?? 1) <= 0 || maxWidth === undefined || maxDepth === undefined ||
      (params && Object.keys(params).some(k => k !== "depth" && k !== "doorPosition")) ||
      (params?.doorPosition !== undefined && params.doorPosition !== 0.5)) return {};
  const { width, floors } = plan;
  const depth = Number(params?.depth ?? plan.depth);
  // Eaves and covered entry stay inside the old construction envelope.
  // The native mesh remains the authority for actual admission.
  if (!(depth >= 6 && depth + 3 <= maxDepth && width + 1.4 <= maxWidth)) return {};

  const course = Math.floor(draw("rafter-batch") * 5);
  const longWall = depth >= 9;
  if (floors === 2) {
    // A mixed house has two different bearing courses. Its lower storey is
    // masonry even when whitewashed, with a boarded upper dwelling. Two
    // flues stay west of the ridge and clear both descending hip ends:
    // at the shortest 6 m plan the inner ridge still spans > 3 m.
    const lime = draw("masonry-care") < 0.26 + 0.42 * (c.cost ?? 0.44);
    return {
      lower: lime ? "plaster" : "brick", lowerColour: lime ? 0xd6c9ae : 0xa86548,
      cut: "lap", footing: "brick", storeyHeight: 3.05,
      arch: 0.72, openingHeight: 1.58, openingWidth: 1.14, sill: 0.69,
      returns: longWall ? 4 : 3, rear: 3, shutters: 0.12,
      hip: 0.51 + 0.01 * course, pitch: 29 + course, roof: "standing",
      attic: 0, dormer: 0, flues: 2, stackOffset: 0.31,
    };
  }

  // Deep private houses may use the roof volume for a loft. An occupied
  // loft gets real cheek walls and a shed on the east slope, two small
  // openings at each gable, and a single flue on the opposite slope. The
  // supplier varies with the district; seasonal paint never moves a wall.
  const loft = depth >= 8 && draw("loft-conversion") <
    0.27 + 0.26 * (c.cost ?? 0.44) + (longWall ? 0.11 : 0);
  if (loft) return {
    storeyHeight: 2.85, pitch: 39 + course, dormer: 1, attic: 2,
    roof: "standing", apron: 0.32, returns: longWall ? 4 : 3, rear: 3,
    openingHeight: 1.48, openingWidth: 1.12, stackOffset: 0.32,
  };

  // Keep the working cottage low. The gable light serves an unheated attic;
  // there is no false second floor or side wing across the garden path.
  return {
    storeyHeight: 2.7, pitch: 27 + course, attic: 1, dormer: 0,
    roof: "corrugated", apron: 0.18, returns: longWall ? 3 : 2,
    openingHeight: 1.27, openingWidth: 0.94, sill: 0.79,
    chimneyHeight: 0.86, stackOffset: 0.22,
  };
}
