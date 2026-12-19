import type { Context, PageInput } from "../contracts";
import { dice } from "../core/geometry";
import type { Parcel } from "./frontage";
import { walkFrame } from "./grove-loop";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";

type Room = "sand" | "social";
const allowed = (c: Context) =>
  c.region === "russia" &&
  (c.era ?? "modern") === "modern" &&
  (c.landUse === undefined || c.landUse === "residential" || c.landUse === "mixed") &&
  (c.urbanDetail ?? 1) >= 0.52 &&
  c.parkPaths !== 0 &&
  (c.industry ?? 0) < 0.45 &&
  (c.density ?? 0.7) > 0.49;

/** Centimetres are not rounded to page axes. The new surface is the rear
 * part of the central bed, sharing the ENTIRE rear edge with the public
 * return path. Neither side path nor a single metre of driveway is moved. */
export function walkRoomShape(width: number, depth: number, kind: unknown) {
  if ((kind !== "sand" && kind !== "social") || width < 24 || depth < 22) return;
  const { bed, start, run } = walkFrame(width, depth);
  const reach = Math.min(6.7, run * 0.29);
  return { width: bed * 2, start, reach, end: start + reach };
}

/** Fit one companion bay to a housing walk rather than promoting all
 * park lawns. A curved alley retains its established geometry/planting;
 * stock is exchanged only inside the exact certified median segment. */
export function walkResidents(lot: Parcel, input: PageInput, stock: readonly Slot[], step: number) {
  if (
    !input.softDistricts ||
    (lot.districtBias !== "panel" && !lot.court) ||
    !allowed(lot.context) ||
    lot.exposed ||
    lot.returns.length ||
    lot.village ||
    lot.courtLink ||
    lot.bench ||
    lot.ribbon ||
    lot.quayAccess
  )
    return;
  const kind: Room =
    dice(input.map.seed, lot.id + ":household-walk-room") < 0.52 ? "sand" : "social";
  const shape = walkRoomShape(lot.pavingWidth, lot.depth, kind);
  if (!shape) return;
  const { width, start, reach, end } = shape,
    at = (x: number, z: number) => offset(lot.at, lot.yaw, x, z);
  const box = corners(at(0, start + reach / 2), lot.yaw, width, reach);
  if (
    input.protectedLand?.(box) ||
    input.landUseOverlap?.(box, ["industrial", "service"]) ||
    ![...box, at(0, start + reach / 2)].every((p) => allowed(input.contextAt(p)))
  )
    return;
  // The straight walk's original median is divided into distinct nursery
  // cells. Keep all other planting and the rear bench/service furniture.
  const next = stock.filter((s) => {
    const v = relative(lot.at, lot.yaw, s.at);
    return !(
      Math.abs(v.x) < 0.001 &&
      v.z + s.depth / 2 > start &&
      v.z - s.depth / 2 < end &&
      (s.options[0]?.classId === "tree" || s.options[0]?.classId === "shrub")
    );
  });
  const put = (tag: string, x: number, z: number, w: number, d: number, what: Kind, turn = 0) => {
    next.push({
      id: lot.id + ":walk-room:" + tag,
      at: at(x, z),
      width: w,
      depth: d,
      options: [what],
      step,
      turn,
      streetside: "square",
    });
  };
  // Two lateral furniture strips leave a continuous central corridor wider
  // than 1.5 m, connected directly to the existing full-width crosswalk.
  const hand = dice(input.map.seed, lot.id + ":walk-room-bank") > 0.5 ? 1 : -1;
  const x = hand * (width / 2 - 1.6),
    mid = start + reach * 0.52;
  if (kind === "sand") {
    // Long sites also admit a separate longitudinal slide bay. The short
    // chute has open arrival/exit within this floor, not the through walk.
    const large = width >= 8 && reach >= 6.15;
    put("sand", x, large ? start + 1.6 : mid, 2.4, 2.3, {
      classId: "sandpit",
      params: {
        width: 1.9,
        depth: 1.7,
        rim: 0.24,
        planks: 2,
        paired: true,
        ledge: 0.16,
        fill: 0.62,
        wear: 0.36,
      },
    });
    put(
      "carer",
      large ? x : -x,
      large ? end - 1.6 : mid,
      2.6,
      1.3,
      { classId: "bench", params: { shell: "wood", places: 2, armEnds: true, gap: 0 } },
      ((large ? -hand : hand) * Math.PI) / 2,
    );
    if (large)
      put("slide", -x, mid, 2.1, 4.9, {
        classId: "play-slide",
        providerId: "public-space.play-slide",
        params: {
          width: 0.58,
          deck: 0.9,
          run: 1.75,
          ladder: 0.45,
          rungs: 4,
          rail: 0.53,
          timberDeck: true,
          wear: 0.2,
        },
      });
  } else {
    for (const sign of [-1, 1])
      put(
        "seat" + sign,
        x * sign,
        mid,
        2.6,
        1.3,
        { classId: "bench", params: { shell: "wood", places: 2, armEnds: true, gap: 0 } },
        (-hand * sign * Math.PI) / 2,
      );
    put("flowers", x, start + 0.75, 1.4, 0.85, {
      classId: "planter",
      params: {
        width: 1.12,
        depth: 0.66,
        height: 0.32,
        round: false,
        wall: "wood",
        ribs: 0,
        bands: 1,
        density: 0.54,
        clumps: 5,
        spread: 0.08,
        growth: 0.28,
        flowering: 0.28,
        drop: 0.17,
      },
    });
  }
  return { kind, stock: next };
}
