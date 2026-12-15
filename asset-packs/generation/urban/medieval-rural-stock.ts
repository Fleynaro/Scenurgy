import { ruralProfile, toft } from "@scenurgy/rural-stock-pack/croft/profile";
import type { ContextAt, Surface } from "../contracts";
import { dice } from "../core/geometry";
import type { Parcel } from "./frontage";
import { corners, offset } from "./metric";
import type { Slot } from "./pockets";

/** @param lot - Claimed parcel, never a permission to expand it.
 * @param surface - Actual ground field and water geometry at the lane.
 * @param contextAt - Resolved owner constraints at the bearings.
 * @returns Whether a whole working grant fits after the shared frontage
 * clearance. Test the ingress as well as the rear and both sides. Water
 * and severe grades are not invitations to invent a raised platform. */
export function ruralBearing(lot: Parcel, surface: Surface, contextAt: ContextAt) {
  const length = lot.verge + lot.depth;
  const centre = offset(lot.at, lot.yaw, 0, lot.verge * 0.5);
  const loop = corners(centre, lot.yaw, lot.width, length);
  const profile = surface.bearing?.(loop);
  if (
    !profile ||
    !Number.isFinite(profile.min + profile.max) ||
    profile.min > profile.max ||
    profile.max - profile.min > 0.075 ||
    profile.min < 4.95 ||
    profile.max > 5.05
  )
    return false;
  const bound = Math.hypot(lot.width, length) / 2;
  if (
    !(surface.wetDistance(centre) > bound) ||
    !((surface.seaDistance?.(centre) ?? Infinity) > bound)
  )
    return false;
  for (const z of [-length * 0.5, 0, length * 0.5]) {
    for (const x of [-lot.width * 0.5, 0, lot.width * 0.5]) {
      const at = offset(centre, lot.yaw, x, z),
        context = contextAt(at);
      if (
        context.era !== "medieval" ||
        context.tradition !== "rural-croft" ||
        context.density === 0 ||
        surface.waterAt(at) !== undefined
      )
        return false;
    }
  }
  return true;
}

/** @param lot - A pre-cleared, dry village frontage. Local +Z goes from
 * the back field to the cart lane. @param seed - World seed, not page owner.
 * @returns Independent commissions. Soil and courtyard are one near-ground
 * kit; the longhouse and optional byre do not share a fake solid box with
 * either the gateway or the separate draw well. */
export function ruralRow(lot: Parcel, seed: number): Slot[] {
  const { width, yaw, id, context } = lot;
  const depth = lot.depth + lot.verge;
  if (
    context.era !== "medieval" ||
    context.tradition !== "rural-croft" ||
    context.density === 0 ||
    lot.density <= 0 ||
    lot.court ||
    lot.bench ||
    lot.green ||
    lot.roadWidth < 3 ||
    width < 12 ||
    width > 44 ||
    depth < 15 ||
    depth > 48
  )
    return [];
  const centre = offset(lot.at, yaw, 0, lot.verge / 2);
  const layoutSeed = Math.floor(dice(seed, id + ":toft") * 0x7fffffff);
  const params = { width, depth, layoutSeed };
  const p = ruralProfile({ kind: "croft", params, seed, detail: context.urbanDetail ?? 1 });
  const layout = toft(p);
  // The grade is constant only after the public terrain/bearing check.
  // One anchor makes an entrance and the terminating cross-path agree even
  // when they have different owner pages at a signed boundary.
  const slots: Slot[] = [
    { id: id + ":garth", at: centre, width, depth, y: 5, options: [{ classId: "croft", params }] },
  ];
  for (const unit of [layout.house, layout.byre]) {
    if (!unit) continue;
    const main = unit === layout.house;
    const child = main ? id : id + ":byre";
    slots.push({
      id: child,
      at: offset(centre, yaw, unit.x, unit.z),
      width: unit.width,
      depth: unit.depth,
      y: 5.06,
      options: [
        {
          classId: main ? "longhouse" : "byre",
          params: {
            width: unit.width,
            depth: unit.depth,
            doorRight: unit.doorRight,
            layoutSeed: main ? layoutSeed : layoutSeed ^ 0x1fff,
          },
        },
      ],
    });
  }
  const point = layout.fixture;
  if (point) {
    const trough = point.classId === "stock-trough";
    slots.push({
      id: id + ":water",
      at: offset(centre, yaw, point.x, point.z),
      width: trough ? 2.74 : 3.1,
      depth: trough ? 1.38 : 2.9,
      y: 5.06,
      options: [
        trough
          ? {
              classId: "stock-trough",
              params: {
                length: 2.1,
                width: 0.79,
                hoops: 0,
                basin: "stone",
                base: "stone",
                plumbing: false,
                lip: false,
                plug: false,
              },
            }
          : {
              classId: "draw-well",
              params: {
                bore: 1.02,
                wall: 0.21,
                stock: "wood",
                cover: "wood",
                canopy: true,
                overhang: 0.18,
              },
            },
      ],
    });
  }
  return slots;
}
