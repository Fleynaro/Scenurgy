import type { Context, PageInput, ResolveRequest, Surface } from "../contracts";
import { dice } from "../core";
import { panelDoors, regionalOffer, regionalSkyline } from "../resolver/regional";
import { courtTrees } from "./garden";
import type { Parcel } from "./frontage";
import { corners, offset } from "./metric";
import { clearWalk, type Kind, type Slot } from "./pockets";
import { restDepth, restLayout, restProfile, restWidth, spineWidth } from "./pair-rest";
import { cornerPanelCourt } from "./panel-corner";
import { reserveCourtProgramme, type CourtProgramme } from "./reserved-courtyard";

import { screenedPanelCourt } from "./screened-court";

const shellWidth = 13.4;
const shellLength = 22.6;

function eligible(c: Context, lot: Parcel) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    (c.density ?? lot.density) >= 0.59 && c.urbanDetail !== 0 &&
    (c.industry ?? 0) < 0.45 && (c.centrality ?? lot.centerScore) < 0.78;
}

/** @param lot - Admitted residential land and a retained grade-level walk.
 * @param input - Exact authored site masks for this version.
 * @param rise - Same deck elevation as the native sidewalk.
 * @param request - The one stock transform also used for native and horizon.
 * @returns Two facing, independently owned stair sections around a pedestrian
 * lane. This layout replaces a single frontage only when both bars and every
 * approach fit; it never dispatches a spare building behind a failed lease. */
export function panelPair(
  lot: Parcel,
  input: PageInput,
  rise: number,
  request: (slot: Slot, kind: Kind) => ResolveRequest,
  surface?: Surface,
): Slot[] | undefined {
  const { id, at, yaw, width, pavingWidth, depth } = lot;
  if (!lot.panelPairFront || width < 30.5 || depth < 28 ||
      lot.court || lot.ribbon || lot.village ||
      lot.bench || lot.exposed || lot.urbanity < 0.82 ||
      lot.returns.length > 0 || !eligible(lot.context, lot)) return;
  // This pattern belongs to panel neighbourhoods rather than every town
  // centre. Different banks can share a campaign, never a house seed.
  const seed = input.map.seed;
  const draw = (tag: string) => dice(seed, id + ":paired-panel:" + tag);
  const campaign = dice(seed, `${lot.corridor}:${String(lot.block)}:paired-panel`);
  const mirror = draw("entry") > 0.5 ? 1 : -1;
  const spineX = mirror * Math.min(0.5, Math.max(0, (width - 30) / 4));
  const plan = surface && reserveCourtProgramme(lot, input, surface, rise, spineWidth, spineX);
  if (plan) {
    const fitted = surveyedPair(lot, input, rise, request, draw, mirror, spineX, plan);
    if (fitted) return fitted;
  }
  if (campaign > (lot.townGrain === "estate" ? 0.92 : 0.65) || draw("lease") > 0.84) {
    const corner = cornerPanelCourt(lot, input, rise, request);
    if (corner) return corner;
    return surface && screenedPanelCourt(lot, input, surface, rise, request);
  }
  const sides = surveyedPair(lot, input, rise, request, draw, mirror, spineX);
  // A deep, sheltered court is a distinct district program. Keep existing
  // explicit destinations and signed motor leases; choose between the two
  // dry pedestrian geometries before resolving any native building stock.
  const screen = surface && (!sides || (lot.depth > lot.width && draw("screened-form") < .47))
    ? screenedPanelCourt(lot, input, surface, rise, request) : undefined;
  return screen ?? sides;
}

function surveyedPair(
  lot: Parcel,
  input: PageInput,
  rise: number,
  request: (slot: Slot, kind: Kind) => ResolveRequest,
  draw: (tag: string) => number,
  mirror: number,
  spineX: number,
  plan?: CourtProgramme,
): Slot[] | undefined {
  const { id, at, yaw, width, pavingWidth, depth } = lot;
  const front = depth / 2;
  const back = -front;
  const street = front + lot.verge + lot.kerbReach;
  const crooked = draw("stagger") > 0.47;
  const outerGap = (width - 2 * shellWidth - spineWidth) / 2;
  if (Math.abs(spineX) + 0.22 > outerGap) return;
  const gap = spineWidth / 2;
  const slots: Slot[] = [];
  const backs: [number, number] = [0, 0];
  const stop = plan?.rear ?? back + 3.4;
  function piece(tag: string, x: number, z: number, w: number, d: number, options: readonly Kind[]) {
    if (w < 1 || d < 1) return;
    const pos = offset(at, yaw, x, z);
    const border = corners(pos, yaw, w, d);
    if ([pos, ...border].some((p) => !eligible(input.contextAt(p), lot)) ||
        input.protectedLand?.(border)) return;
    return { id: id + ":panel-court:" + tag, at: pos, width: w, depth: d, options } satisfies Slot;
  }
  function paving(tag: string, x: number, z: number, w: number, d: number) {
    const p = piece(tag, x, z, w, d, [{ classId: "public-paving", params: { width: w, depth: d, rise } }]);
    if (p) slots.push(tag.startsWith("spur") ? { ...p, entrySpur: true } : p);
    return !!p;
  }
  // Preserve the adjoining continuous street footway; the narrow T arm
  // leaves soil for screen planting instead of infilling the whole lawn.
  if (!paving("street", 0, street - clearWalk / 2, pavingWidth, clearWalk) ||
      !paving("walk", spineX, plan ? (street - clearWalk + stop) / 2 : (street - clearWalk + back + 3.4) / 2,
        spineWidth, plan ? street - clearWalk - stop : street - clearWalk - back - 3.4)) return;
  for (const side of [-1, 1] as const) {
    const lift = side === mirror && draw("height") > 0.21;
    // The new public programme requires a proven native walk-up entrance.
    // Leave mixed lift-slab wings to the unchanged original panel layout.
    if (plan && lift) return;
    const pitch = lift ? 3.2 : 3.25;
    const core = lift ? 3.05 : 2.85;
    const bodyDepth = lift ? 10 : 9.4;
    const span = 2 * (2 * pitch + core);
    const building = {
      ...regionalOffer(lift ? "lift-slab" : "walk-up"),
      params: {
        sections: 2, bays: 1, coreWidth: core, bayWidth: pitch,
        depth: bodyDepth, floors: lift ? (draw("lift-storeys") > 0.54 ? 9 : 8) : 4 + Number(draw("old-storeys") > 0.27),
        ...(lift ? { annexDepth: 0, stagger: 0, coreStep: -0.28, plinth: 0.44, porchDepth: 1.24 } : { plinth: 0.4, canopyDepth: 1.24 }),
      },
    } satisfies Kind;
    const x = spineX + side * (gap + shellWidth / 2);
    const z = plan ? plan.wingZ : crooked ? side * mirror * Math.min(2.3, (depth - shellLength) * 0.37) : 0;
    if (plan && z - shellLength / 2 < plan.front + 0.38) return;
    const b = piece("block" + String(side), x, z, shellWidth, shellLength, [building]);
    if (!b) return;
    const turn = -side * Math.PI / 2;
    const apartment: Slot = { ...b, turn, step: rise, perpendicular: true };
    const stock = request(apartment, building);
    const survey = regionalSkyline(stock);
    const doors = panelDoors(stock);
    if (!survey || !doors?.length || Math.abs(Number(survey.width) - span) > 0.00001) return;
    // Use the *whole* certified section, not only its measured walls:
    // the shell includes end cornices, projecting eaves and stair roofs.
    backs[side === -1 ? 0 : 1] = z - shellLength / 2;
    slots.push(apartment);
    if (!paving("foundation" + String(side), x, z, bodyDepth + 0.38, span + 0.42))
      return;
    for (const [i, door] of doors.entries()) {
      // From the building wall (next to the raised base) to the spine.
      // Lowest stair treads extend over this spur, never over a grass gap.
      const toe = door.approach[1] - 0.55;
      const inner = gap;
      const outer = Math.abs(x - spineX) - bodyDepth / 2 - 0.19;
      if (Math.abs(x - spineX) - toe < inner + 0.15 || outer - inner < 1)
        return;
      const axis = z + side * door.approach[0];
      const w = Math.max(1.62, Math.min(2.25, door.stairWidth));
      if (!paving("spur" + String(side) + "-" + String(i),
        spineX + side * (inner + outer) / 2, axis, outer - inner, w)) return;
    }
    // Small in-ground groves occupy the frontage mouth, not the footway.
    // Their local boughs cannot overhang the roofs or contact any porch.
    const edge = z + span / 2 + 0.9;
    // A broad habit and a narrower one share a plan, not one repeated
    // silhouette. Grow only into a verified gap up to the street edge.
    const crown = Math.min(side === mirror ? 7.8 : 6.4, street - clearWalk - edge - 0.2);
    if (crown >= 3.6) {
      const t = piece("grove" + String(side), x + (draw("tree-shift" + String(side)) - 0.5) * 2.3,
        edge + 0.5 * crown, crown, crown,
        // A reserved rear moves the wing forward, preserving its original
        // planting socket with a smaller native crown on that shorter bank.
        courtTrees((draw("tree") > 0.49) === (side === mirror), (plan ? 0.28 : 0.37) * crown, true));
      if (t) slots.push(t);
    }
  }
  if (plan) return [...slots, ...plan.stock];

  // The only new ground lease is the measured 3.4 m tail of this very
  // lot. Where a stagger delays the free side, the curve starts later.
  // Keep the old lane and all door approaches exactly as surveyed.
  const detail = lot.context.urbanDetail ?? 1;
  if (detail < 0.55) return slots;
  const z = stop - restDepth / 2;
  const side = Math.abs(backs[0] - backs[1]) <= 0.01
    ? (draw("rest-bank") < 0.5 ? -1 : 1)
    : backs[0] > backs[1] ? -1 : 1;
  const edge = backs[side === -1 ? 0 : 1];
  const opening = Math.max(0, Math.ceil((stop - edge + 0.22) / restDepth * 100) / 100);
  if (opening > 0.7) return slots;
  const apron = piece("rest", spineX, z, restWidth, restDepth, [{
    classId: "public-paving", params: { layout: restLayout, width: restWidth,
      depth: restDepth, rise, side, opening },
  }]);
  if (!apron) return slots;
  slots.push(apron);
  // A compact bench occupies an off-axis bay if the true curved section
  // admits all four corners. Otherwise grow a shaded court end instead
  // of compensating for an unfit seat by narrowing the path throat.
  const useSeat = opening < 0.4 && (drawerPrefersSeat() || Math.abs(backs[0] - backs[1]) > 2.8);
  if (useSeat) {
    // This is the whole bearing bay, not the depth of a seat pan. It
    // must exceed the shared metre-scale claim threshold in piece().
    // Include the two bracketing native rows: the boundary between
    // their vertices is straight, so all four bay corners are supported.
    const t = 0.6, d = 1.04, w = 1.92;
    const floor = Math.floor(12 * (t - d / (2 * restDepth)));
    const ceil = Math.ceil(12 * (t + d / (2 * restDepth)));
    const intervals = Array.from({ length: ceil - floor + 1 },
      (_, i) => restProfile((i + floor) / 12, side, opening));
    const left = Math.max(...intervals.map(([l]) => l)) + 0.07,
      right = Math.min(...intervals.map(([, r]) => r)) - 0.07;
    if (right - left > w) {
      const fit = piece("rest-seat", spineX + (left + right) / 2, stop - restDepth * t, w, d, [{
        classId: "bench", params: { places: 3, gap: 0, width: 0.54, shell: "wood", armEnds: false, armStep: 0 },
      }]);
      if (fit) slots.push({ ...fit, step: rise, streetside: "square" });
    }
  }
  function drawerPrefersSeat() {
    return draw("rest-use") < 0.49 + 0.23 * (lot.context.cost ?? 0.43);
  }
  // The wider wall recess can receive a low native hedge. Stagger
  // patches within the signed yard; don't put roots on the ground mesh.
  // On a staggered section, shelter the end seat from the open back of
  // the estate. Stay beyond the existing two shrub sockets, outside the
  // entire wing (including its eaves), and inside this very parcel.
  const shade = Math.min(6.4, edge - back - 0.44);
  if (shade >= 4.1) {
    const tree = piece("shelter", spineX + side * (4.37 + shade / 2),
      back + 0.19 + shade / 2, shade, shade, courtTrees(true, 0.36 * shade, true));
    if (tree) slots.push(tree);
  }
  const covered = (lot.context.winter ?? 0) > 0.45 || (lot.context.snow ?? 0) > 0.65;
  if (!covered) {
    const x = spineX + side * 3.23;
    for (const [i, backset] of [0.83, 2.38].entries()) {
      const bed = 1.33;
      const root = stop - backset;
      if (root + bed / 2 > edge - 0.13 || root - bed / 2 < back + 0.1) continue;
      const shrub = piece("rest-border" + String(i), x + (i ? 0.26 * side : 0), root, bed, bed, [{
        classId: "shrub", params: { height: (useSeat ? 0.59 : 0.83) + i * 0.08,
          radius: 0.47, depth: 0.88, canes: 7, forks: 3, leaves: 8,
          density: 0.9, flowers: draw("rest-bloom") > 0.71 ? 0.25 : 0.02, berries: 0,
          leaf: i ? 0x647d42 : 0x466b37, fresh: i ? 0xbdc178 : 0x93a460 },
      }]);
      if (shrub) slots.push({ ...shrub, streetside: "square" });
    }
  }
  return slots;
}
