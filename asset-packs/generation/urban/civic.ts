import { dice, segmentDistance } from "../core";
import type { Feature } from "../contracts";
import type { Parcel } from "./frontage";
import { groundUse } from "./garden";
import { collectorWidth } from "./interchange";
import type { Kind } from "./pockets";

/**
 * @param lot - An at-grade frontage with its full uncut street address.
 * @param seed - The map seed, never an observer or job number.
 * @param features - At-grade transport access; elevated tracks do not turn a lane into a destination.
 * @returns A local shop, a public hall on a collector, or no override.
 *
 * Reserve one spur of a two-block walk, one bank of the street and one
 * frontage station. Missing sites stay vacant in the programme rather than
 * moving a landmark to another owner when a later page comes online. The
 * planning layer only pins use, not a gallery example or a native provider.
 */
export function civicFrontage(
  lot: Parcel,
  seed: number,
  features: readonly Feature[] = [],
): Kind | undefined {
  if (
    lot.village ||
    lot.court ||
    lot.exposed ||
    !lot.kerbReach ||
    lot.context.era === "medieval" ||
    lot.width < 25 ||
    lot.depth < 24 ||
    lot.urbanity < 0.8 ||
    lot.density <= 0.5 ||
    lot.centerScore < 0.22
  )
    return;
  // A short independent business can occupy a terminal lot of an
  // existing trade corridor. Retain height diversity by leaving most
  // shop leases under the ordinary office or apartment stock.
  const use = groundUse(lot, "commercial", seed);
  if (
    lot.station === 0 &&
    (use === "retail" || use === "hospitality") &&
    dice(seed, lot.id + ":single-tenant") < 0.38
  ) {
    const hall = use === "retail" && lot.width >= 29 && dice(seed, lot.id + ":market") < 0.42;
    // Keep the end-of-row rent test and all pre-existing parks. Only a
    // full depth trading plot can pay a three-metre paved loop on FOUR
    // sides in addition to its internal cross passage. Do not promote a
    // small store because a deck happens to pass above it.
    const detail = lot.context.urbanDetail ?? 1;
    if (
      use === "retail" &&
      lot.width >= 29 &&
      lot.depth >= 25 &&
      lot.pavingWidth >= lot.width &&
      detail > 0 &&
      !lot.bench
    ) {
      const link = features.some(
        (f) =>
          f.kind === "line" &&
          f.role === "tram" &&
          !(f.height ?? 0) &&
          f.points.some((pt, i) => {
            const a = f.points[i - 1];
            return !!a && segmentDistance(lot.at, a, pt) < 94;
          }),
      );
      const collector = lot.roadWidth >= collectorWidth;
      const catchment = link && (hall || (collector && lot.centerScore > 0.54));
      const regional = hall && collector && lot.centerScore > 0.65;
      if ((catchment || regional) && dice(seed, lot.id + ":open-trade") < detail) {
        // A compact central valley on shallower plots, a glazed chimney
        // over the crossing when the side galleries run deep enough.
        const long = lot.depth > lot.width + 2;
        return {
          classId: "commercial",
          params: {
            purpose: "market",
            groundUse: "retail",
            floors: 1,
            marketRoof: long ? "monitor" : "butterfly",
            marketGoods: long ? "fresh" : collector ? "craft" : "mixed",
            width: Math.floor((lot.width - 6) * 10) / 10,
            depth: Math.floor((lot.depth - 6) * 10) / 10,
          },
        };
      }
    }
    return {
      classId: "commercial",
      params: {
        purpose: hall ? "market" : "shop",
        groundUse: use,
        floors: 1 + Math.floor(2 * dice(seed, lot.id + ":attic")),
      },
    };
  }
  if (lot.roadWidth < collectorWidth) return;
  const pair = Math.floor(lot.block / 2);
  const pick = (key: string) => dice(seed, lot.corridor + ":civic:" + String(pair) + ":" + key);
  // The signed outward normal distinguishes opposite banks of the same
  // shared road. Oblique streets need no cardinal-direction classification.
  const bank = Math.sin(lot.yaw) + Math.cos(lot.yaw) > 0;
  const chosenBank = pick("bank") < 0.5;
  if (
    lot.block !== pair * 2 + Math.floor(pick("block") * 2) ||
    bank !== chosenBank ||
    lot.station !== Math.floor(lot.count * pick("station"))
  )
    return;
  const programme = pick("programme");
  // A dedicated civic circus can only take a wide, deep, walkable collector
  // frontage already elected for a rare public programme. Keep the foyer
  // and rings well inside the measured property; native fit is final.
  const permanentCircus =
    (lot.context.era === undefined || lot.context.era === "modern") &&
    (lot.context.urbanDetail ?? 1) > 0.25 &&
    !lot.bench && lot.width >= 29 && lot.depth >= 29 &&
    lot.pavingWidth >= lot.width && lot.centerScore > 0.48 && lot.density >= 0.65;
  if (permanentCircus && pick("circus") < 0.075) {
    return { classId: "circus", providerId: "buildings.circus" };
  }
  const purpose =
    programme < 0.35
      ? "museum"
      : programme < 0.62
        ? "library"
        : programme < 0.82
          ? "exhibition"
          : "theatre";
  return {
    classId: "commercial",
    params: {
      purpose,
      groundUse: "lobby",
      floors: 2 + Math.floor(pick("galleries") * (purpose === "library" ? 4 : 2)),
    },
  };
}

/** @param candidate - Locally assigned or pinned programme.
 * @returns True for infrequent public halls. The stock cache can afford a
 * wider supplier pool for these without multiplying ordinary tower variants. */
export function isLandmark(candidate: Kind): boolean {
  return candidate.classId === "circus" || (
    candidate.classId === "commercial" &&
    ["museum", "exhibition", "library", "theatre"].includes(String(candidate.params?.purpose))
  );
}
