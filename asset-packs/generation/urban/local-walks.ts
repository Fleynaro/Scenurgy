import { dice } from "../core";
import { laneEnvelope } from "../core/era";
import type { District, Run, SurveyInput } from "./district";
import { address, heading, interpolate, offset } from "./metric";
import { regionalAsphalt } from "./street-finish";
import type { StreetLink } from "./types";

/** @param input - Same global context resolver for road, public walk and lot.
 * @param district - Wholly generated modern street family, not a Director stroke.
 * @param run - Full station, before taps or page/LOD cuts.
 * @param east - Positive local grid direction. @param line - Constant row/column.
 * @returns Actual signed walking widths. Choose a programme for the street,
 * not for every fragment. Do not move parcels, poles or physical sockets.
 * A compact settlement can have a shared low-speed lane. In larger blocks,
 * even a detached home may already own a lowered crossing or formal through
 * walk: keep both 1.4 m landings. Never infer optional sides on an artery. */
export function localWalks(input: SurveyInput, district: District, run: Run,
  east: boolean, line: number): StreetLink["walks"] {
  const { width, a, b } = run;
  const read = input.contextAt;
  if (!read || (width !== 4.8 && width !== 6.4 && width !== 8.8)) return;
  const center = interpolate(a, b, 0.5), c = read(center);
  if (!regionalAsphalt(c) || c.urbanDetail === 0 || (c.urbanRelief ?? 0) > 0) return;
  if (input.protectedLand?.(laneEnvelope(a, b, width / 2, 0.5))) return;
  const yaw = heading(a, b), edge = width / 2;
  // An explicit mixed-region or historical seam takes the old, common fit.
  for (const q of [a, b, offset(center, yaw, -edge, 0), offset(center, yaw, edge, 0)]) {
    const site = read(q);
    if (!regionalAsphalt(site) || site.urbanDetail === 0 || (site.urbanRelief ?? 0) > 0) return;
  }
  const key = address(district.zone.id, "footway", east ? "east" : "north", line);
  const pick = (name: string) => dice(input.map.seed, key + name);
  const frontage = (side: number) => {
    const bank = read(offset(center, yaw, side * (edge + 6), 0));
    return 0.52 * (bank.density ?? district.density) + 0.28 * (bank.centrality ?? 0.36) +
      0.2 * (bank.cost ?? 0.5);
  };
  const lhs = frontage(-1), rhs = frontage(1);
  const first = c.walkLeftDemand ?? lhs, second = c.walkRightDemand ?? rhs;
  const favourLeft = first === second ? pick(":bank") < 0.5 : first > second;
  const banks = (wide: number, narrow: number) =>
    favourLeft ? [wide, narrow] as const : [narrow, wide] as const;
  const strong = Math.max(first, second), weak = Math.min(first, second);
  const step = (metres: number) => Math.round(20 * metres) / 20;
  if (width === 8.8) {
    // Keep two complete walks and at least 2.50 m per motor lane. Unlike
    // edge paint, these are signed measured widths, even through junctions.
    const fit = (demand: number | undefined, preferred: boolean) => demand === undefined
      ? preferred ? 1.6 + pick(":avenue") * 0.2 : 1.4
      : 1.4 + demand * 0.25;
    const left = step(fit(c.walkLeftDemand, favourLeft));
    const right = step(fit(c.walkRightDemand, !favourLeft));
    if (left + right > 3.3) return favourLeft ? [step(3.3 - right), right] : [left, step(3.3 - left)];
    return [left, right];
  }
  if (width === 6.4) {
    // A compact high street still needs a continuous pedestrian spine.
    // The secondary side is optional on lightly occupied frontage.
    const primary = step(1.16 + strong * 0.35);
    const auto = favourLeft ? c.walkRightDemand : c.walkLeftDemand;
    const other = (auto === undefined ? weak > 0.14 + pick(":market") * 0.36 : auto > 0)
      ? step(1.01 + weak * 0.2) : 0;
    return banks(primary, other);
  }
  // At 4.8 m two usable pavements would consume the van envelope. Between
  // private yards, use one surveyed strip or the full shared access lane.
  const forced = c.walkLeftDemand !== undefined || c.walkRightDemand !== undefined;
  if (forced ? strong === 0 : strong < 0.18 + 0.53 * pick(":lane")) return [0, 0];
  return banks(step(1.05 + 0.25 * strong), 0);
}
