import type { ResolveRequest, Values } from "../contracts";
import { dice } from "../core/geometry";
import { panelDoors, walkUpRetail } from "../resolver/regional";
import type { Parcel } from "./frontage";
import { offset } from "./metric";
import { clearWalk, type Slot } from "./pockets";

// A through pedestrian walk (the same 1.90 m on local streets and
// pedestrian mews) and a 90 cm inside margin for handcart access.
// This is never advertised as a motor road, nor does it invite traffic
// to drive through a park or a courtyard wall.
export const shoulder = 0.9;
const half = 1.2;
const kerb = 0.12;

type Bay = { left: number; right: number; entrance: boolean };

/** @param width - Uncut and surveyed paving, not trimmed street stock.
 * @param axes - Symmetric pair of stair cores, or zero for a single core.
 * @param centreSpur - Retain a third opening between two outer cores.
 * @returns A full partition of the available width into lawns and paths.
 * Reject a request whose landing would need to be outside its tile. */
function bays(width: number, axes: number, centreSpur: boolean, shopAxis?: number): Bay[] | undefined {
  if (!Number.isFinite(width + axes) || axes < 0 || (axes && axes < half + 0.2) ||
      (centreSpur && axes < 2 * half + 0.2) ||
      axes + half >= width / 2 - 0.2) return;
  const plan: Bay[] = [];
  let left = -width / 2;
  const paths = centreSpur ? [-axes, 0, axes] : axes ? [-axes, axes] : [0];
  if (shopAxis !== undefined) {
    if (!Number.isFinite(shopAxis) || Math.abs(shopAxis) + half >= width / 2 - 0.2 ||
        paths.some(axis => Math.abs(axis - shopAxis) < 2 * half + 0.2)) return;
    paths.push(shopAxis);
    paths.sort((a, b) => a - b);
  }
  for (const x of paths) {
    plan.push({ left, right: x - half, entrance: false });
    plan.push({ left: x - half, right: x + half, entrance: true });
    left = x + half;
  }
  plan.push({ left, right: width / 2, entrance: false });
  return plan;
}

/** @param lot - Fully retained, level residential site.
 * @param r - Main building request, not a furnishing seed.
 * @param seed - Drawing seed. @param step - Raised common level.
 * @returns Parallel access and a completely separate optional rest bay.
 * No button, sign or commuter seat can claim a piece of the entrance.
 * Keep the standard clear apron on shallow or incompatible sites. */
export function panelCourt(lot: Parcel, r: ResolveRequest, seed: number, step: number) {
  const entries = panelDoors(r);
  if (!entries?.length || entries.length > 3 || !entries[0]) return;
  const [left, firstToe] = entries[0].approach;
  const axes = Math.abs(left);
  const centreSpur = entries.length === 3;
  if (centreSpur && (r.providerId !== "russia.khrushchyovka" || r.frontage !== "private" ||
      r.context?.region !== "russia" || entries.some(e => Math.abs(e.approach[1] - firstToe) > 0.0001))) return;
  const stations = centreSpur ? [-axes, 0, axes] : entries.length === 2 ? [-axes, axes] : [0];
  if ((entries.length > 1 && !axes) || entries.some((e, i) =>
    Math.abs(e.approach[0] - Number(stations[i])) > 0.0001)) return;
  const shopAxis = walkUpRetail(r)?.door;
  const plan = bays(lot.pavingWidth, axes, centreSpur, shopAxis);
  if (!plan) return;
  // Never place even shallow planting on top of an exterior tread.
  // Staggered façades share a straight, continuous construction line.
  const toe = Math.max(...entries.map((e) => e.approach[1]));
  const garden = lot.depth / 2 - toe;
  if (garden < 1.5) return;
  const paving = {
    layout: "slab-court", apron: lot.verge + lot.kerbReach,
    garden, axes, ...(centreSpur && { centreSpur }), ...(shopAxis !== undefined && { shopAxis }),
  } satisfies Values;
  const furniture: Slot[] = [];
  const room = garden - shoulder - kerb;
  const chance = (key: string) => dice(seed, lot.id + ":entrance:" + key);
  const rest = (lot.context.urbanDetail ?? 1) * (0.46 + 0.46 * (lot.context.cost ?? 0.48));
  const open = plan.filter((p) => !p.entrance && p.right - p.left >= 3.4);
  const bay = open[Math.floor(chance("bay") * open.length)];
  if (bay && room >= 1.72 && chance("seat") < rest) {
    furniture.push({
      id: lot.id + ":entrance-seat",
      at: offset(lot.at, lot.yaw, (bay.left + bay.right) / 2, toe + room - 0.88),
      width: 2.87, depth: 1.4, step, streetside: "square",
      options: [{ classId: "bench" }],
    });
  }
  return { paving, furniture };
}

// Compact lay-by at an *outer* stair only. The 60 cm grass shoulder
// and the 1.15 m open strip ahead are not part of the clear public walk.
export const restBay = { width: 3.5, depth: 1.95, wing: 4.1, release: 3.1, half } as const;

type Course = {
  id: string; width: number; depth: number; x: number; z: number;
  use: "pad" | "walk" | "grass" | "kerb" | "asphalt" | "rest";
  entrySpur?: true;
};

/** @param width - Width of pad. @param depth - Full length including apron.
 * @param apron - Public portion. @param garden - Setback to outermost toe.
 * @param axes - Distance to each entrance, zero for a single centred door.
 * @param trim - Fitted seat, rear release and measured ends of street-facing paving.
 * @param centreSpur - Cut a full-width third spur from turf and kerb, never on a skew terrace.
 * @returns Interior-disjoint slabs in native pad metres. The 12 cm kerb
 * itself is cut at each real stair, never placed over a continuous decal. */
export function panelTiles(
  width: number, depth: number, apron: number, garden: number, axes: number,
  trim?: { span: number; rear: number; walkLeft?: number; walkRight?: number; frontWalk?: number; restSide?: -1 | 1 },
  centreSpur = false,
  shopAxis?: number,
) {
  if (centreSpur && (trim?.walkLeft !== undefined || trim?.walkRight !== undefined ||
      trim?.frontWalk !== undefined || trim?.restSide !== undefined)) return;
  const plan = bays(width, axes, centreSpur, shopAxis);
  const { span, rear } = trim ?? { span: width, rear: 0 };
  if (!Number.isFinite(span + rear) ||
      span < Math.max(6, 2 * (axes + half)) || span > width ||
      rear < 0 || rear > (depth - apron) / 2 - 2) return;
  if (!plan || !Number.isFinite(apron + garden) || apron < 2.5 || apron > 7 ||
      garden < 1.5 || garden > (depth - apron) / 2 - 1) return;
  const leftEdge = trim?.walkLeft ?? width / 2, rightEdge = trim?.walkRight ?? width / 2;
  // All independent approach strips retain their complete clear width.
  if (!Number.isFinite(leftEdge + rightEdge) || Math.min(leftEdge, rightEdge) < axes + half + 0.2 ||
      Math.max(leftEdge, rightEdge) > width / 2) return;
  // A measured terrace can keep a public through walk on its street edge
  // instead of a second blind, asphalt-like band behind it. The accessible
  // lip and every door spur remain full width, including skew junctions.
  const reach = trim?.frontWalk;
  if (reach !== undefined && (trim?.walkLeft === undefined || trim.walkRight === undefined ||
      !Number.isFinite(reach) || reach < clearWalk || reach > apron + shoulder - 0.95)) return;
  const side = trim?.restSide;
  if (side !== undefined && (reach === undefined || (side !== 1 && side !== -1) ||
      (side > 0 ? rightEdge : leftEdge) - axes - half < restBay.wing ||
      apron + shoulder - reach < restBay.release)) return;
  const row: Course[] = [];
  const front = depth / 2 - apron;
  const toe = front - garden, lane = front - shoulder, walk = front + clearWalk;
  function add(use: Course["use"], left: number, right: number, lo: number, hi: number, entrySpur?: true) {
    row.push({ id: use + String(row.length), use, x: (left + right) / 2,
      z: (lo + hi) / 2, width: right - left, depth: hi - lo, ...(entrySpur && { entrySpur }) });
  }
  add("pad", -span / 2, span / 2, -depth / 2 + rear, toe);
  for (const { left, right, entrance } of plan) {
    if (entrance) add("walk", left, right, toe, lane, true);
    else {
      add("grass", left, right, toe, lane - kerb);
      // Keep the original grade break at the exact station. On a soft
      // verge this 12 cm cap is sod instead of a kerb between two lawns.
      add(reach === undefined ? "kerb" : "grass", left, right, lane - kerb, lane);
    }
  }
  if (reach !== undefined) {
    const join = depth / 2 - reach;
    for (const { left, right, entrance } of plan) {
      // Both stair bays fit inside the trimmed ends (validated above).
      // Only the outer lawns can narrow at a signed junction return.
      const a = Math.max(left, -leftEdge), b = Math.min(right, rightEdge);
      if (side && !entrance && (side > 0 ? right === width / 2 : left === -width / 2)) {
        // The spur and the new side turn meet for their full 1.95 m;
        // no second slab, step, rim or blind pathway lies on top.
        const start = side > 0 ? a : b - restBay.width, end = start + restBay.width;
        add("rest", start, end, lane, lane + restBay.depth);
        add("grass", start, end, lane + restBay.depth, join);
        add("grass", side > 0 ? end : a, side > 0 ? b : start, lane, join);
      } else add(entrance ? "walk" : "grass", a, b, lane, join, entrance || undefined);
    }
    add("walk", -leftEdge, rightEdge, join, depth / 2);
    return row;
  }
  add("asphalt", -leftEdge, rightEdge, lane, walk);
  add("walk", -leftEdge, rightEdge, walk, depth / 2);
  return row;
}
