import { fuelYard } from "./fuel-yard";
import { dice } from "../core";
import type { Parcel } from "./frontage";
import { collectorWidth } from "./interchange";
import { offset } from "./metric";
import type { Slot } from "./pockets";

/**
 * @param lot - A dry, road-facing parcel selected before domestic gardens.
 * @param primary - Neighbourhood use, not the name of a builder.
 * @param seed - Map seed. @param step - Common sidewalk elevation.
 * @returns A complete alternative land programme, or no amendment.
 *
 * Dedicate one station per block side to possible service use. Nearby
 * junctions and ramp lots never gain driveways. A fuel apron and a work
 * zone own their whole frontage: no generic seating across these accesses.
 */
export function siteUse(
  lot: Parcel,
  primary: string,
  seed: number,
  step: number,
): Slot[] | undefined {
  const {
    id,
    width,
    depth,
    roadWidth,
    context,
    at,
    yaw,
    kerbReach,
    block,
    corridor,
    station,
    count,
  } = lot;
  const detail = context.urbanDetail ?? 1;
  if (
    !detail ||
    !step ||
    !kerbReach ||
    lot.court ||
    lot.exposed ||
    lot.village ||
    context.era === "medieval" ||
    lot.urbanity < 0.32 ||
    width < 19 ||
    depth < 18
  )
    return;
  const pick = (name: string) => dice(seed, id + ":site:" + name);
  const service =
    roadWidth >= collectorWidth &&
    (primary === "commercial" || primary === "industrial" || lot.density > 0.56);
  const phase = dice(seed, corridor + ":" + String(block) + ":utilities");
  const slots: Slot[] = [];
  // The lot already owns a pavement all the way to the kerb. Its return
  // and outer edges are unchanged when the business changes hands.
  const apron = lot.verge + kerbReach;
  if (
    service &&
    station === Math.floor(count * phase) &&
    depth >= 22 &&
    pick("fuel") < 0.29 * detail
  ) {
    const large = width >= 25 && pick("capacity") < 0.7;
    const islands = large ? 3 : 2;
    const palette = pick("network");
    slots.push({
      id,
      at,
      width,
      depth,
      // The new concrete slab is 12 cm thick. Its surface is lifted just
      // 15 mm above the paving for a continuous, z-fighting-free entrance.
      step: step - 0.105,
      options: [
        {
          classId: "filling-station",
          params: {
            islands,
            pitch: 6,
            kiosk: large || pick("store") > 0.22,
            pylon: true,
            signRight: station * 2 < count,
            paired: large || pick("speed") > 0.35,
            clearance: large ? 4.7 : 4.3,
            roofDepth: large ? 9 : 7.5,
            markings: true,
            barriers: true,
            blue: palette < 0.36 ? 0x135a79 : palette < 0.71 ? 0x27634a : 0x8c2723,
            warning: palette < 0.36 ? 0xf69235 : palette < 0.71 ? 0x9dbe48 : 0xffc955,
          },
        },
      ],
    });
    return slots.concat(fuelYard(lot, step, islands, detail));
  } else if (
    (primary === "apartment" || primary === "house") &&
    pick("redevelop") < detail * (primary === "apartment" ? 0.105 : 0.053)
  ) {
    const apartment = primary === "apartment" && width >= 22 && depth >= 22;
    const floors = apartment
      ? 4 + Math.floor(5 * pick("height"))
      : 2 + Math.floor(2 * pick("height"));
    const unfinished = (15 + Math.floor(65 * pick("stage"))) / 100;
    const storeyHeight = apartment ? 3.15 : 3;
    // Rear 1.0 m is clear along the wall. The front 5.8 m is a bounded
    // loading strip with a 4.4 m opening to the right of the mast.
    const shellDepth = depth - 6.8;
    const params = {
      floors,
      unfinished,
      storeyHeight,
      interior: false,
      annex: "none",
      roof: "flat",
      accentColour: 0xda7227,
      ...(apartment && {
        footprint: "bar",
        sections: 1,
        twist: 0,
        taper: 0,
        driftX: 0,
        driftZ: 0,
        wave: 0,
      }),
    };
    slots.push({
      id,
      at: offset(at, yaw, 0, -2.4),
      width: width - 2,
      depth: shellDepth,
      step,
      options: [{ classId: apartment ? "apartment" : "house", params }],
    });
    const craneX = width >= 25 ? -2 : -1;
    const reach = Math.min(19, Math.floor(width / 2 + craneX - 0.81));
    if (reach >= 8)
      slots.push({
        id: id + ":crane",
        at: offset(at, yaw, craneX, depth / 2 - 3.18),
        width: width + 2 * craneX - 1.32,
        depth: 4.48,
        step,
        options: [
          {
            classId: "tower-crane",
            params: {
              height: Math.max(12, Math.ceil(storeyHeight * floors + 3)),
              reach,
              counter: 4,
              mast: 1.45,
              trolley: (57 + 10 * Math.floor(4 * pick("load"))) / 100,
              fall: (22 + 10 * Math.floor(5 * pick("drop"))) / 100,
              trusses: Math.ceil(reach / 1.55),
              priority: pick("paint") > 0.25 ? 0xe2a62c : 0x8e2c2c,
              cage: apartment,
            },
          },
        ],
      });
    const enamel = pick("fence") < 0.46 ? 0x486560 : 0x516284;
    // At most five native bays per panel. Divide *before* deriving pitch:
    // long side fences must not be shortened to the last available bay.
    const hoarding = (tag: string, x: number, z: number, run: number, side = false) => {
      const panels = Math.ceil(run / 18),
        span = run / panels;
      const bays = Math.ceil(span / 3.45);
      const pitch = Math.floor((100 * (span - 0.29)) / bays) / 100;
      for (let k = 0; k < panels; k++) {
        const delta = (k + 0.5) * span - run / 2;
        slots.push({
          id: id + ":hoarding:" + tag + ":" + String(k),
          at: offset(at, yaw, x + (side ? 0 : delta), z + (side ? delta : 0)),
          width: side ? 0.6 : span,
          depth: side ? span : 0.6,
          turn: side ? Math.PI / 2 : 0,
          step,
          streetside: "local",
          options: [
            {
              classId: "fence",
              params: {
                survey: "[]",
                corner: 0,
                rise: 0,
                gate: false,
                opening: 0,
                bays,
                pitch,
                height: 2.1,
                postStock: "metal",
                picketStock: "metal",
                railStock: "metal",
                // Wide steel sheets replace six individual palings per
                // bay. They retain the same clear gate, sight barrier and
                // E-W run without ornamental caps or masonry courses.
                post: 0.15,
                postRound: false,
                capRise: 0,
                rails: 1,
                metal: enamel,
                arch: 0,
                pointed: 0,
                plinth: 0,
                courses: 1,
                blocks: 2,
                pickets: 1,
                fill: 1,
                damage: 0,
                variation: 0,
                medallions: 0,
                braces: false,
                trimRings: false,
              },
            },
          ],
        });
      }
    };
    const x = width / 2,
      z = depth / 2 - 0.39;
    const gate = 4.1;
    hoarding("back", 0, -z, width - 0.1);
    for (const s of [-1, 1]) {
      const lo = s < 0 ? -x + 0.05 : gate + 2.2,
        hi = s < 0 ? gate - 2.2 : x - 0.05;
      hoarding(s < 0 ? "front-left" : "front-right", (lo + hi) / 2, z, hi - lo);
      hoarding(s < 0 ? "left" : "right", s * (x - 0.39), 0, depth - 1.48, true);
    }
    slots.push({
      id: id + ":restriction",
      at: offset(at, yaw, gate - 2.95, z - 0.94),
      width: 1.09,
      depth: 1.14,
      step,
      streetside: "local",
      options: [{ classId: "traffic-sign", params: { symbol: "no-entry", clearance: 2.5 } }],
    });
  } else return;
  const length = depth + apron;
  slots.push({
    id: id + ":paving",
    at: offset(at, yaw, 0, apron / 2),
    width: lot.pavingWidth,
    depth: length,
    options: [
      { classId: "public-paving", params: { width: lot.pavingWidth, depth: length, rise: step } },
    ],
  });
  return slots;
}
