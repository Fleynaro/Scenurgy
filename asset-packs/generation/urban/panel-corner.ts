import type { Context, PageInput, ResolveRequest } from "../contracts";
import { dice } from "../core";
import { panelDoors, regionalOffer, regionalSkyline } from "../resolver/regional";
import type { Parcel } from "./frontage";
import { corners, offset } from "./metric";
import { clearWalk, type Kind, type Slot } from "./pockets";
import { spineWidth } from "./pair-rest";

export type QuarterRequest = (slot: Slot, kind: Kind) => ResolveRequest;

const headWidth = 11.6;
const headDepth = 13.4;
const wingWidth = 13.4;
const wingLength = 22.6;
const foundationEdge = 0.19;

function eligible(c: Context, lot: Parcel) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    (c.density ?? lot.density) >= 0.59 && (c.centrality ?? lot.centerScore) < 0.78 &&
    (c.urbanDetail ?? 1) > 0 && (c.industry ?? 0) < 0.45;
}

/** @param lot - A checked postwar frontage not claimed by a parallel
 * arrangement. @param request - The same stock address used by native and
 * horizon projection. @returns An L enclosing a real inward-facing court,
 * or none if even one doorway cannot reach the retained public apron.
 * Survey both envelopes and each independent approach before claiming any
 * of them. Optional parking, civic ground and through streets keep priority. */
export function cornerPanelCourt(
  lot: Parcel, input: PageInput, rise: number, request: QuarterRequest,
): Slot[] | undefined {
  const { at, yaw, width, depth } = lot;
  if (lot.driveFront || lot.courtLink || lot.recreation || lot.returns.length ||
      width < headWidth + wingWidth + spineWidth + 0.92 || depth < 28) return;
  const draw = (pin: string) => dice(input.map.seed, lot.id + ":corner-court:" + pin);
  if (draw("campaign") > (lot.townGrain === "estate" ? 0.86 : 0.71)) return;
  const hand = draw("hand") < 0.5 ? -1 : 1;
  // Solve across the lot in signed X coordinates; mirror the certified
  // solution as a whole, not individual modules or step projections.
  const headX = -width / 2 + headWidth / 2 + 0.36;
  const wingX = width / 2 - wingWidth / 2 - 0.36;
  const street = depth / 2 + lot.verge + lot.kerbReach;
  const headZ = depth / 2 - headDepth / 2 - 0.38;
  const wingZ = draw("wing-setback") > 0.52 ? -0.68 : 0.24;
  const rear = -depth / 2 + 2.6;
  const margin = (wingX - wingWidth / 2) - (headX + headWidth / 2);
  const spine = (wingX - wingWidth / 2 + headX + headWidth / 2) / 2;
  const left = spine - spineWidth / 2, right = spine + spineWidth / 2;
  if (margin < spineWidth + 0.22 || Math.abs(wingZ) + wingLength / 2 > depth / 2 - 0.35) return;
  const id = lot.id + ":corner-court:";
  const slots: Slot[] = [];
  function place(key: string, x: number, z: number, w: number, d: number, options: readonly Kind[]) {
    if (Math.min(w, d) < 1 || (key !== "street" && Math.abs(x) + w / 2 > width / 2 + 0.0001) ||
        z - d / 2 < -depth / 2 - 0.0001 || z + d / 2 > street + 0.0001) return;
    const pivot = offset(at, yaw, hand * x, z);
    const loop = corners(pivot, yaw, w, d);
    if ([pivot, ...loop].some(p => !eligible(input.contextAt(p), lot)) || input.protectedLand?.(loop))
      return;
    return { id: id + key, at: pivot, width: w, depth: d, options } satisfies Slot;
  }
  function pave(key: string, x: number, z: number, w: number, d: number, entrySpur?: true) {
    // A straight return course is one flush, bearing strip. An ordinary
    // frontage would put a raised kerb on every narrow arm, leaving a
    // missing walk plane immediately before the native sidewalk seam.
    const slot = place(key, x, z, w, d,
      [{ classId: "public-paving", params: { width: w, depth: d, rise, side: 1, skew: 0 } }]);
    if (!slot) return false;
    slots.push({ ...slot, ...(entrySpur && { entrySpur }) });
    return true;
  }
  // Two materially different silhouettes: one short street wall and a
  // longer wing. All doors face inward, and the side without a building
  // remains the actual opening even when a side wall is mirrored.
  const across = { ...regionalOffer("walk-up"), params: {
    sections: 1, bays: 1, bayWidth: 3.2, coreWidth: 2.95, depth: 9.4,
    floors: draw("head-height") < 0.62 ? 4 : 5, plinth: 0.40, canopyDepth: 1.24,
  }} satisfies Kind;
  const lift = draw("wing-height") > 0.25;
  const wingPitch = lift ? 3.2 : 3.25, wingCore = lift ? 3.05 : 2.85;
  const along = { ...regionalOffer(lift ? "lift-slab" : "walk-up"), params: {
    sections: 2, bays: 1, bayWidth: wingPitch, coreWidth: wingCore,
    depth: lift ? 10 : 9.4, floors: lift ? (draw("lift-grade") < 0.65 ? 8 : 9) : 5,
    ...(lift ? { annexDepth: 0, stagger: 0, coreStep: -0.28, plinth: 0.44, porchDepth: 1.24 }
      : { plinth: 0.40, canopyDepth: 1.24 }),
  }} satisfies Kind;
  const a = place("head",headX,headZ,headWidth,headDepth,[across]);
  const b = place("wing",wingX,wingZ,wingWidth,wingLength,[along]);
  if (!a || !b) return;
  const head: Slot = { ...a, step: rise, turn: Math.PI, horizonMass: true };
  const wing: Slot = { ...b, step: rise, turn: -hand * Math.PI / 2, perpendicular: true };
  const headR = request(head,across), wingR = request(wing,along);
  const headSky = regionalSkyline(headR), wingSky = regionalSkyline(wingR);
  const frontDoor = panelDoors(headR), wingDoors = panelDoors(wingR);
  if (!headSky || !wingSky || frontDoor?.length !== 1 || wingDoors?.length !== 2 ||
      !frontDoor[0] || Math.abs(frontDoor[0].approach[0]) > 0.0001) return;
  const headSpan = Number(headSky.width), wingSpan = Number(wingSky.width);
  if (headSpan > headWidth - 0.65 || wingSpan > wingLength - 0.65) return;
  slots.push(head, wing);
  const publicEdge = street - clearWalk;
  if (!pave("street",0,street-clearWalk/2,lot.pavingWidth,clearWalk) ||
      !pave("walk",spine,(rear+publicEdge)/2,spineWidth,publicEdge-rear) ||
      !pave("bearing-head",headX,headZ,headSpan+0.42,across.params.depth+2*foundationEdge) ||
      !pave("bearing-wing",wingX,wingZ,along.params.depth+2*foundationEdge,wingSpan+0.42)) return;
  const wingFoot = wingX - along.params.depth / 2 - foundationEdge;
  for (const [i, door] of wingDoors.entries()) {
    const z = wingZ + hand * door.approach[0];
    const toe = wingX - (door.approach[1] - 0.55);
    const w = Math.max(1.62, Math.min(2.25, door.stairWidth));
    if (toe < right + 0.15 || wingFoot <= right + 1 ||
        z - w / 2 < rear || z + w / 2 > publicEdge ||
        !pave("wing-spur."+String(i),(right+wingFoot)/2,z,wingFoot-right,w,true))
      return;
  }
  // The head's entrance opens into the cross-arm through a short stub,
  // not onto a road or through an adjoining façade. Tread, stub, cross
  // and spine are disjoint supporting courses of the same finished grade.
  const headFoot = headZ - across.params.depth / 2 - foundationEdge;
  const headToe = headZ - (frontDoor[0].approach[1] - 0.55);
  const neck = Math.max(clearWalk,Math.min(2.16,frontDoor[0].stairWidth));
  const crossZ = Math.min(headToe - 0.76, headFoot - 2.08) - 0.2;
  const rowBack = crossZ + clearWalk / 2;
  const x0 = headX - neck / 2;
  if (crossZ - clearWalk / 2 < rear || headFoot - rowBack < 1 || left - x0 < 1 ||
      !pave("head-spur",headX,(rowBack+headFoot)/2,neck,headFoot-rowBack,true) ||
      !pave("cross",(x0+left)/2,crossZ,left-x0,clearWalk))
    return;
  return slots;
}
