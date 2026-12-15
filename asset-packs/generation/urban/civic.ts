import { dice } from "../core";
import type { Parcel } from "./frontage";
import { groundUse } from "./garden";
import { collectorWidth } from "./interchange";
import type { Kind } from "./pockets";

/**
 * @param lot - An at-grade frontage with its full uncut street address.
 * @param seed - The map seed, never an observer or job number.
 * @returns A local shop, a public hall on a collector, or no override.
 *
 * Reserve one spur of a two-block walk, one bank of the street and one
 * frontage station. Missing sites stay vacant in the programme rather than
 * moving a landmark to another owner when a later page comes online. The
 * planning layer only pins use, not a gallery example or a native provider.
 */
export function civicFrontage(lot: Parcel, seed: number): Kind | undefined {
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
  return (
    candidate.classId === "commercial" &&
    ["museum", "exhibition", "library", "theatre"].includes(String(candidate.params?.purpose))
  );
}
