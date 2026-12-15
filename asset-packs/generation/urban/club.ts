import { dice } from "../core";
import { openUse } from "./garden";
import type { Parcel } from "./frontage";
import type { Kind } from "./pockets";
import { collectorWidth } from "./interchange";

/** An actual neighbour on this bank, not a park guessed from density or
 * inferred by comparing the contents of separately streamed pages. */
export interface WalkLink {
  /** Immutable address of the public garden. */ readonly to: string;
  /** Garden direction along the local frontage X axis. */ readonly sign: number;
  /** Determines how wide to leave the drop-off corner. */ readonly use: "play" | "walk";
}

/** @param lots - Accepted street plots, in uncut station order.
 * @param start - Beginning of a single street row. @param pitch - Metres between stations.
 * @param seed - Immutable seed of this district.
 *
 * A legible local walk requires the whole paved seam paid on BOTH sides.
 * A lost parcel can neither sponsor a public programme nor cause it to
 * slide to another site. Selecting only the even/odd pair prevents the
 * two neighbours of one playground from becoming twin sports clubs.
 * The shared edge is always within 22 m of either building centre:
 * both sides fit inside the existing 32 m site survey margin. Only the
 * central building changes, never ownership of a neighbouring prop.
 */
export function connectWalk(lots: Parcel[], start: number, pitch: number, seed: number) {
  if (pitch > 42) return;
  for (let i = start + 1; i < lots.length; i++) {
    const a = lots[i - 1],
      b = lots[i];
    if (
      !a ||
      !b ||
      a.station % 2 ||
      b.station !== a.station + 1 ||
      a.pavingWidth !== pitch ||
      b.pavingWidth !== pitch ||
      a.roadWidth >= collectorWidth ||
      !a.roadWidth ||
      a.bench ||
      b.bench ||
      !a.kerbReach ||
      !b.kerbReach ||
      a.exposed ||
      b.exposed ||
      a.context.urbanDetail === 0 ||
      b.context.urbanDetail === 0
    )
      continue;
    const first = openUse(a, seed),
      second = openUse(b, seed);
    const use = first ?? second;
    if ((first && second) || (use !== "walk" && use !== "play")) continue;
    const index = first ? i : i - 1;
    // Station numbers run from positive toward negative local X.
    lots[index] = {
      ...(first ? b : a),
      recreation: { to: (first ? a : b).id, sign: first ? 1 : -1, use },
    };
  }
}

/**
 * @param lot - Graded local frontage with a continuous link to a walk or playground.
 * @param seed - District seed. @param stock - Existing zoned use before replacement.
 * @returns A compact indoor playing hall on an uncommitted residential or
 * community lobby lot. Keep shops and industrial, rural and central tower
 * sites; the programme does not requisition a garden or displace a worksite.
 */
export function clubhouse(lot: Parcel, seed: number, stock: Kind): Kind | undefined {
  // Set aside 2 m on either end and 2.5 m front/back before applying
  // the building envelope, leaving room for roadside foot traffic. The
  // compact neighbourhood role targets the inner residential band; the
  // centre, edge and density bands below are planning policy, not scale
  // factors applied to the model.
  const link = lot.recreation;
  if (
    !link ||
    lot.village ||
    lot.court ||
    lot.exposed ||
    lot.bench ||
    lot.ribbon ||
    lot.roadWidth >= collectorWidth ||
    !lot.kerbReach ||
    lot.width < 27 ||
    lot.depth < 26 ||
    lot.density <= 0.53 ||
    lot.urbanity < 0.8 ||
    lot.centerScore < 0.11 ||
    lot.centerScore > 0.73 ||
    lot.context.era === "medieval" ||
    (stock.classId !== "apartment" && stock.classId !== "commercial") ||
    stock.params?.purpose !== undefined ||
    dice(seed, lot.id + ":recreation") >= (lot.context.urbanDetail ?? 1)
  )
    return;
  // The entry bar leans AWAY from the walk, leaving an open forecourt
  // at that corner. Long plots suit a vaulted practice hall, wide sites
  // have space for a parallel pair of daylight pitches.
  const vault = lot.depth >= lot.width - 1;
  return {
    classId: "commercial",
    params: {
      purpose: "sports",
      groundUse: "lobby",
      floors: 1,
      width: lot.width - 4,
      depth: lot.depth - 5,
      sportRoof: vault ? "vault" : "northlight",
      clubOffset: -link.sign * (0.63 + 0.33 * dice(seed, lot.id + ":club-side")),
      clubInset: link.use === "play" ? 0.58 : 0.7,
    },
  };
}
