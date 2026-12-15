import type { Asset, ResolveRequest, Values } from "../contracts";
import type { Parcel } from "./frontage";
import { offset } from "./metric";
import { clearWalk, type Slot } from "./pockets";

export const footingLayout = "residential-footing";

/** @param lot - A flat street address, after any separate drive reservation.
 * @param offer - The main lease, not a left-over alternative.
 * @param rise - Local sidewalk datum, relative to undisturbed soil.
 * @returns A through sidewalk and an independent building bed. The latter
 * shares the actual building request's owner, even at a page seam. A crop
 * at the road can therefore request the walk without meshing a remote house. */
export function residentialGround(
  lot: Parcel & { readonly courtAccess?: { readonly side: -1 | 1 } },
  offer: ResolveRequest,
  rise: number,
): Slot[] | undefined {
  const { context, at, depth, yaw, pavingWidth: width, id } = lot;
  if (offer.classId !== "apartment" || context.region !== "russia" ||
      (context.era !== undefined && context.era !== "modern") ||
      !lot.kerbReach || lot.court || lot.ribbon || lot.bench || lot.exposed ||
      lot.density <= 0.53 || context.urbanDetail === 0 ||
      (offer.providerId !== undefined && offer.providerId !== "russia.stalinka")) return;
  const apron = lot.verge + lot.kerbReach;
  return [
    {
      id: id + ":footing", at, width, depth,
      options: [{ classId: "public-paving", params: {
        width, depth, rise, ...(lot.courtAccess && { accessSide: lot.courtAccess.side }),
      } }],
    },
    {
      id: id + ":paving", at: offset(at, yaw, 0, (depth + apron) / 2),
      width, depth: apron,
      options: [{ classId: "public-paving", params: { width, depth: apron, rise } }],
    },
  ];
}

/** @param bed - The building portion only; the through walk is a separate lease.
 * @param native - The stock that actually passed mesh dimensions and local fit.
 * @returns The masonry supplier centres its own anchor on the bar + wing
 * envelope. The portal is on the bar axis, not at the envelope centre.
 * A substitute apartment uses its own conservative measured envelope;
 * unknown / failed alternatives never inherit a hole under their foundation. */
export function fittedGround(bed: ResolveRequest, native?: Asset): ResolveRequest {
  const { width, depth, rise, accessSide } = bed.params ?? {};
  if (typeof width !== "number" || typeof depth !== "number" || typeof rise !== "number") return bed;
  const bare = { ...bed, params: { width, depth, rise } };
  if (!native || native.frontYaw || !width || !depth || !rise || !bed.params) return bare;
  let span: number, run: number, wing = 0, leg = 0, facing = 0;
  if (native.providerId === "russia.stalinka" && native.params.sections === 1 && native.anchor) {
    const { x, z } = native.anchor;
    wing = 2 * Math.abs(x);
    leg = -2 * z;
    facing = Math.sign(x);
    span = (2 * Number(native.params.flankBays) + 1) * Number(native.params.bayWidth) + wing;
    run = Number(native.params.depth);
  } else if (native.providerId === "buildings.apartments" && !accessSide) {
    span = Math.min(Number(width), 2 * Math.max(-native.min.x, native.max.x));
    run = Math.min(Number(depth), 2 * Math.max(-native.min.z, native.max.z));
  } else return bare;
  const params = { ...bed.params, layout: footingLayout, span, run, wing, leg, facing };
  return footingCourses(params) ? { ...bed, params } : bare;
}

type Course = { id: string; x: number; z: number; width: number; depth: number };

/** @param p - Admitted metre recipe. +Z faces the through walk.
 * @returns Interior-disjoint rectangles, not a lawn over a stone pad.
 * Only the splash strip beside the masonry is raised. Rain can reach
 * native ground in the re-entrant corner, along both ends and at the rear. */
export function footingCourses(p: Values) {
  const { width, depth, run, span, wing, leg, facing, accessSide = 0 } = p;
  if (Object.keys(p).some((k) => ![
    "width", "depth", "rise", "layout", "span", "run", "wing", "leg", "facing", "accessSide",
  ].includes(k)) ||
      typeof width !== "number" || typeof depth !== "number" || typeof run !== "number" ||
      typeof span !== "number" || typeof wing !== "number" || typeof leg !== "number" ||
      (facing !== -1 && facing !== 0 && facing !== 1) ||
      !Number.isFinite(width + depth + run + span + wing + leg) ||
      span - wing < 6 || run < 5 || span > width || run + leg > depth ||
      (facing ? wing < 3 || leg < 0 : wing !== 0 || leg !== 0) ||
      (accessSide !== 0 && (!facing || accessSide !== -facing))) return;
  const row: Course[] = [];
  function slab(id: string, x0: number, x1: number, z0: number, z1: number) {
    if (x1 - x0 > 0.00001 && z1 - z0 > 0.00001)
      row.push({ id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0 });
  }

  const drip = 0.55;
  const half = Math.min(width / 2, span / 2 + drip);
  const beyond = Math.min(depth / 2, (run + leg) / 2 + drip);
  const back = Math.max(-depth / 2, (leg - run) / 2 - drip);
  const entry = -facing * wing / 2;
  slab("street-base", -half, half, back, beyond);
  // The stoop is wider than the door. It is centred on the single
  // entrance section; the attached corner pavilion has no second stair.
  slab("door-walk", entry - 1.65, entry + 1.65, beyond, depth / 2);
  const inner = span / 2 - wing - drip;
  if (leg > 0)
    slab("wing-base", facing < 0 ? -half : inner, facing < 0 ? -inner : half, -beyond, back);
  if (accessSide) {
    // Meet the pedestrian shoulder at the service bay, not a speculative
    // crossing in the middle of the road. The other end returns against
    // the inside face of the wing. Never overshoot a very shallow return.
    const centre = -depth / 2 + 3.2;
    const low = centre - clearWalk / 2, high = centre + clearWalk / 2;
    if (high >= back || !leg) return;
    if (low < -beyond) {
      // A short return reaches the pavement by a perpendicular spur
      // behind the end wall, rather than extending the entire slab.
      const x = facing * (inner + clearWalk / 2);
      slab("return-walk", x - clearWalk / 2, x + clearWalk / 2, low, -beyond);
    }
    slab("court-walk", facing < 0 ? -inner : -width / 2,
      facing < 0 ? width / 2 : inner, low, high);
  }
  return row;
}
