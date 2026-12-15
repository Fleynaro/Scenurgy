import type { Context } from "../contracts";
import { dice } from "../core";

export type IndustryProgramme = "thermal" | "refinery";

/** Immutable facts from a surveyed lease. These are scene-composition bounds,
 * not a model or code of practice for the design of real facilities. */
export type IndustryLease = Readonly<{
  id: string;
  width: number;
  depth: number;
  dry: boolean;
  terrainRelief: number;
  access: "none" | "local-service" | "collector";
  use: "industrial" | "outskirts" | "other";
  /** Area of the owning settlement, not the selected page/chunk. */
  settlementArea: number;
  distanceFromHomes: number;
  /** Strength of the local industry assignment, independent of cost. */
  industry: number;
}>;

type Intent = "auto" | IndustryProgramme;

/** Filter first, choose after. Locale is deliberately absent from admission;
 * builders apply it to the accepted lease, never to the probability of a plant.
 * A low industrial intensity or a compatible but unsuccessful seed leaves the
 * lease empty. The address must be canonical across all page requests. */
export function chooseIndustry(
  lease: IndustryLease,
  seed: number,
  context: Pick<Context, "era">,
  intent: Intent = "auto",
): IndustryProgramme | undefined {
  const {
    width,
    depth,
    terrainRelief,
    settlementArea,
    industry,
    distanceFromHomes,
  } = lease;
  if (
    (context.era && context.era !== "modern") ||
    !lease.dry ||
    lease.use === "other" ||
    lease.access === "none" ||
    ![
      width,
      depth,
      terrainRelief,
      settlementArea,
      industry,
      distanceFromHomes,
    ].every(Number.isFinite) ||
    terrainRelief < 0 ||
    terrainRelief > 4.5 ||
    industry < 0 ||
    industry > 1 ||
    settlementArea < 0
  )
    return;
  const thermal = width >= 82 && depth >= 68 && distanceFromHomes >= 26;
  const refinery =
    width >= 103 &&
    depth >= 103 &&
    lease.access === "collector" &&
    distanceFromHomes >= 80;
  if (intent !== "auto")
    return (intent === "thermal" ? thermal : refinery) ? intent : undefined;
  if (industry < 0.45 || settlementArea < 360_000) return;
  const eligibleRefinery =
    refinery && settlementArea >= 1_500_000 && industry >= 0.67;
  const pick = dice(
    seed,
    JSON.stringify(["industrial-lease", lease.id, "programme"]),
  );
  // A large fit does not imply refining. Leave a stable window for an
  // ordinary industrial lot instead of turning every fit into a landmark.
  if (eligibleRefinery && pick < 0.28 * industry) return "refinery";
  if (thermal && pick >= 0.35 && pick < 0.35 + 0.36 * industry)
    return "thermal";
  return undefined;
}
