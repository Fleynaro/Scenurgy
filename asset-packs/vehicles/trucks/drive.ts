import type { AssetConstruction, GalleryModel, MotionVec } from "@scenurgy/asset-sdk";
import type { SeatPort } from "../fabrication/chassis";
import {
  roadSurvey,
  roadFinish,
  stagedRoadVehicle,
  type RoadLeaf,
  type RoadSurvey,
} from "../fabrication/road-frame";
import { within } from "../fabrication/showroom";
import { cabWheelRadius } from "./cab/interior";
import { drawing, type Drawing } from "./cab/profile";
import { layout, type Unit } from "./layout";
import { Truck } from "./mesh";
import { finishID } from "./materials";
import type { TruckParameters } from "./parameters";

/** @param p - Fitted cab. @param d - Resolved tractor. @param a - Shared wall chart.
 * @param f - Actual cushion and wheel origins in metres. @param lock - Signed wheel radians.
 * @returns Real pads. A two-person bench is one owner with two distinct
 * positions. Do not mount twice on one point, or on a bunk or central shifter. */
function boarding(p: TruckParameters, d: Unit, a: Drawing, f: RoadSurvey, lock: number) {
  const k = p.scale;
  const part = "truck.cab.dash.wheel";
  if (!f.owners.has(part)) return [];
  const hub = f.at(part);
  const bench = p.seatLayout === "bench";
  const front = bench ? "truck.cab.bench.pad" : "truck.cab.driver.pad";
  if (!f.owners.has(front)) return [];
  const [, y, z] = f.at(front);
  const half = a.half - a.inset - 0.083;
  // Same stops as cab/interior: dashboard wheel radius depends on the
  // available depth (setback), not the external bonnet length.
  const setback = (f.offset - z) / k - d.hood;
  const radius = k * cabWheelRadius(half, setback, k);
  const floor = (d.deck + 0.023) * k,
    ceiling = (a.roof - 0.055) * k;
  const toeStop = f.offset - (d.hood + 0.065) * k;
  // Keep the hip contact on the foam and in reach of the wheel. The 126 mm
  // pad is centred at its fabrication datum; unlike the saloon socket this
  // is NOT the cushion top. A hand grip and its seated IK use the same hub.
  const support: MotionVec = [
    hub[0],
    y + 0.063 * k,
    Math.min(z + 0.13 * k, hub[2] - Math.min(0.315, 0.315 * k)),
  ];
  if (ceiling - support[1] < 0.51 || toeStop - support[2] < 0.43) return [];
  const seats: SeatPort[] = [
    {
      part: front,
      support,
      floor,
      ceiling,
      toeStop,
      steering: { part, hub, lock, radius, up: [0, 0.8, 0.6] },
    },
  ];
  const occupant = (name: string, x: number, limit: number) => {
    const [, py, pz] = f.at(name);
    if (limit - pz < 0.44 || Math.abs(x) + 0.19 > half * k) return;
    seats.push({ part: name, support: [x, py + 0.063 * k, pz], floor, ceiling, toeStop: limit });
  };
  if (bench && Math.abs(hub[0]) > 0.22) occupant(front, -hub[0], toeStop);
  const passenger = "truck.cab.passenger.pad";
  if (f.owners.has(passenger)) {
    const x = f.at(passenger)[0];
    if (Math.abs(x - hub[0]) > 0.43) occupant(passenger, x, toeStop);
  }
  const crew = "truck.cab.crew.pad";
  if (f.owners.has(crew))
    for (const side of [-1, 1]) occupant(crew, side * 0.51 * half * k, z - 0.305 * k);
  return seats;
}

/** @param p - Fitted cab parameters. @param d - Chassis. @param a - Cab wall chart.
 * @param f - Centred construction. @returns Independent cab doors and bonnet
 * latch receivers. The sleeper wall, fixed fenders and ladder stay with the body. */
function closures(p: TruckParameters, d: Unit, a: Drawing, f: RoadSurvey) {
  const k = p.scale;
  const result: RoadLeaf[] = [];
  for (const side of [-1, 1]) {
    const wall = a.side(side);
    for (const front of [true, false]) {
      const root =
        "truck.cab." + (side < 0 ? "left" : "right") + (front ? ".frontDoor" : ".rearDoor");
      if (!f.owners.has(root)) continue;
      const start = front ? a.split : a.room,
        end = front ? 1 : a.split;
      const [x, y, z] = f.at(root + ".hinge0");
      const latch = wall(start, -0.36);
      const half = ((end - start) * a.sideLength * k) / 2;
      result.push({
        parts: f.stock.filter((id) => within(id, root) && !id.startsWith(root + ".hinge")),
        axis: [0, 1, 0],
        pivot: [x + side * 0.011 * k, y, z + 0.027 * k],
        radians: -side * 0.37,
        outward: [side, 0, 0],
        centre: [x, ((a.header + a.base) * k) / 2, f.offset + latch[2] * k + half],
        half: [0.18 * k, ((a.header - a.base) * k) / 2, half],
        latch: [x, latch[1] * k, f.offset + latch[2] * k],
        yield: 0.36,
        compliance: 0.64,
        fold: 0,
        belt: [(a.belt - 0.18) * k, a.belt * k],
      });
    }
  }
  if (d.hood && f.owners.has("truck.cab.hood")) {
    result.push({
      parts: f.stock.filter(
        (id) =>
          id === "truck.cab.hood" ||
          within(id, "truck.cab.hood.centre") ||
          /^truck\.cab\.hood\.(left|right)\.(vent|lock)(\.|$)/.test(id),
      ),
      axis: [1, 0, 0],
      pivot: [0, (a.belt - 0.022) * k, f.offset - (d.hood + 0.018) * k],
      radians: -0.22,
      outward: [0, 0, 1],
      centre: [0, a.base * k, f.offset],
      half: [a.noseX * k, 0.56 * k, 0.18 * k],
      latch: [0, a.noseY * k, f.offset],
      yield: 0.35,
      compliance: 0.78,
      fold: 0.6,
    });
  }
  return result;
}

/** @param model - Stock truck projection. @param p - Bound load and chassis recipe.
 * @param geometry - This build's validated part frames. @returns A drive survey
 * for rigid stock only. Steering fraction on an additional steering axle is
 * its Ackermann centre-line angle at full lock against the average rear bogie. */
export function truckDrive(model: GalleryModel, p: TruckParameters, geometry: AssetConstruction) {
  const [d, follower] = layout(p);
  if (!d || follower) return model;
  const k = p.scale;
  const survey = roadSurvey(geometry, model, (d.length * k) / 2);
  const a = drawing(new Truck(p, d));
  const maxSteer = 0.61;
  const seats = boarding(p, d, a, survey, -17 * maxSteer);
  if (!seats.length) return model;
  const fixed = d.axles.filter((a) => !a.steer && !a.lift);
  const rear = fixed.reduce((t, a) => t + a.z, 0) / fixed.length;
  const base = (d.axles[0]?.z ?? 0) - rear;
  const stations = survey.contacts(
    d.axles.map(({ z, lift, steer }, i) => ({
      id: d.id + ".chassis.axle" + String(i + 1),
      lift,
      steer: steer
        ? Math.min(1, Math.atan((Math.tan(maxSteer) * (z - rear)) / base) / maxSteer)
        : 0,
    })),
    k * Math.min(0.09, 0.16 * d.radius),
  );
  // A curb-weight approximation, not a payload simulation. The same compact
  // platform gains inertia as bed, loaded cargo and extra axles are attached.
  const area = d.width * d.length;
  const payload =
    d.bodyKind === "none" ? 0 : d.bodyWidth * d.bodyLength * (d.cargo === "empty" ? 140 : 330);
  const massKg = Math.min(
    90000,
    Math.max(1800, Math.round((area * 208 + payload + 480 * (d.axles.length - 2)) * k ** 3)),
  );
  const burden = Math.min(1, massKg / 22000);
  const body = d.bodyKind === "none" ? 0 : d.bodyHeight;
  const { stock, offset } = survey;
  return stagedRoadVehicle(model, {
    stations,
    seats,
    offset,
    halfLength: offset,
    halfWidth: (k * Math.max(d.width, d.cabWidth, body ? d.bodyWidth : 0)) / 2,
    height: k * (d.deck + Math.max(d.cabHeight, body)),
    maxSteer,
    handling: {
      massKg,
      acceleration: 3.85 - 2.2 * burden,
      braking: 8.1 - 1.6 * burden,
      maxSpeed: 32 - 8 * burden,
      reverseSpeed: 5.5,
      grip: 0.93,
    },
    deformation: {
      // Open cargo, occupants, steering and running gear are not painted
      // skin. The underlying mount and wheel wear have independent responses.
      panels: stock.filter(
        (id) =>
          !/^truck\.(chassis\.axle\d+|cab\.(dash|driver|passenger|bench|crew|berth|pedal\d+|floor|shift)|body\.cargo)(\.|$)/.test(
            id,
          ),
      ),
      maxDepth: k * Math.min(d.width * 0.28, 0.63),
      crushScale: 1.43,
      closures: closures(p, d, a, survey),
    },
    finishDamage: roadFinish(
      stock,
      [finishID("cab"), finishID("body"), finishID("accent")],
      [finishID("head"), finishID("amber"), finishID("red")],
      [
        {
          sign: 1,
          lamps: ["truck.cab.left.lamp", "truck.cab.right.lamp", "truck.cab.daylight"],
          apron: "truck.cab.bumper",
        },
        {
          sign: -1,
          lamps: ["truck.chassis.leftLamp", "truck.chassis.rightLamp"],
          apron: "truck.chassis.rearBar",
        },
      ],
    ),
  });
}
