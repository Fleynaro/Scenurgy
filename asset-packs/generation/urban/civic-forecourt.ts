import type { ContextAt } from "../contracts";
import { owner } from "../core";
import { offset, relative } from "./metric";
import { clearWalk, doorHalfWidth, type Slot } from "./pockets";

/**
 * @param court - The certified hall's proposed paving, +Z toward the street.
 * @param seat - Edge bay on the shop side of this same slab, not the shop lease.
 * @param yaw - Local frame of the surveyed pair.
 * @param contextAt - Read the Director's controls at each installation separately.
 * @param draw - Stable per-address draws, independent of observer page and LOD.
 * @returns Optional public stock only. No new ground, frontage rights or curb cuts.
 * The sign of the edge bay mirrors the pocket without reversing the street-facing plaque.
 */
export function civicForecourt(
  court: Slot,
  seat: Slot,
  yaw: number,
  contextAt: ContextAt,
  draw: (tag: string) => number,
): Slot[] {
  const edge = relative(court.at, yaw, seat.at);
  const step = seat.step;
  // Keep the entire front and rear walks on the existing raised slab. The
  // 3.8 m survey box includes outstretched hands and all granite steps.
  const half = 1.9;
  const inner = doorHalfWidth + half;
  const outer = Math.abs(edge.x) - seat.width / 2 - clearWalk - half;
  const end = court.depth / 2 - clearWalk;
  if (!step || outer < inner || Math.abs(edge.z) + half > end ||
      Math.abs(edge.x) + seat.width / 2 > court.width / 2) return [];
  const page = owner(court.at);
  const side = Math.sign(edge.x);
  const station = side * (inner + (outer - inner) * (.35 + .30 * draw("meeting-offset")));
  const at = offset(court.at, yaw, station, edge.z);
  const site = contextAt(at);
  const detail = site.urbanDetail ?? 1;
  // Distance and material quality may simplify the plaque but never decide
  // whether this is an open square or a meeting place.
  if (detail < .6 || draw("meeting-place") >= .84 * detail) return [];
  const prefix = court.id + ":meeting:";
  const stone = draw("stone") < .35;
  const result: Slot[] = [{
    id: prefix + "statue", at, width: 2 * half, depth: 2 * half, step,
    tightCrop: true, streetside: "square",
    options: [{ classId: "statue", params: {
      width: 3.16, steps: 2 + Math.floor(3 * draw("steps")), rise: .15,
      drum: (110 + Math.floor(70 * draw("pedestal"))) / 100,
      round: draw("round") < .55, dedication: true,
      stature: (246 + Math.floor(73 * draw("stature"))) / 100,
      reading: draw("reading") < .48, staff: false, cloak: draw("drape") < .74,
      gesture: Math.floor(95 * draw("gesture")) / 100,
      figure: stone ? "stone" : "metal", metal: 0x37534c,
      stone: stone ? 0xbeb4a4 : 0x988d83, trim: 0x987247,
    }}],
  }];

  // Beds bookend the bench, not the sculpture. They remain a complete
  // seated lookout if a custom catalogue omits the figurative monument.
  // Leave 45 cm clear at both armrests and the full passing lane in front.
  const bedDepth = 3.2;
  const reach = seat.depth / 2 + .45 + bedDepth / 2;
  if (Math.abs(edge.z) + reach + bedDepth / 2 <= end && seat.width >= 1.4) {
    const bloom = draw("florist") < .5 ? 0xcb6959 : 0xe7be77;
    for (const sign of [-1, 1]) {
      const centre = offset(seat.at, yaw, 0, sign * reach);
      const c = contextAt(centre);
      // The seasonal troughs are removable. Keep the permanent plinth
      // and the unaltered bench on snow or in a locally cleared planting bed.
      if ((c.urbanDetail ?? 1) < .7 || c.plantCover === 0 ||
          (c.winter ?? 0) >= .5 || (c.snow ?? 0) > 0) continue;
      result.push({
        id: prefix + (sign > 0 ? "street-bed" : "hall-bed"),
        at: centre, width: 1.4, depth: bedDepth, turn: -side * Math.PI / 2,
        step, tightCrop: true, streetside: "square",
        options: [{ classId: "planter", params: {
          width: 2.76, depth: .94, height: .42, round: false, wall: "stone",
          taper: .94, bands: 1, clumps: 14, density: .84, spread: .15,
          growth: .46, flowering: .91, bloom,
        }}],
      });
    }
  }
  // An optional anchor may never invalidate the three mandatory supports.
  return result.filter(slot => {
    const p = owner(slot.at);
    return p.x === page.x && p.z === page.z;
  });
}
