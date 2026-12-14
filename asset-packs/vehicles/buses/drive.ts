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
import type { Unit } from "./layout";
import { finishID } from "./materials";
import type { BusParameters } from "./parameters";
import { doorLeaves, frameSeal, swingRadians } from "./sides/doors";

/** @param p - Fitted bus options. @param d - Rigid unit. @param f - Real mounted hardware.
 * @param c - As-built occupancy sockets. @param lock - Signed wheel excursion in radians.
 * @returns Only furnished positions facing the actor solver's +Z. Sort by
 * forward station, not alphabetical ID: a double decker's upper saloon
 * cannot fill before we have searched the lower deck for real chairs. */
function boarding(p: BusParameters, d: Unit, f: RoadSurvey, c: AssetConstruction, lock: number) {
  const k = p.scale;
  const wheel = d.id + ".saloon0.cab.dash.wheel";
  if (!f.owners.has(wheel)) return [];
  const hub = f.at(wheel);
  const tilt = (p.wheelTilt * Math.PI) / 180;
  const seats: SeatPort[] = [];
  for (const port of c.attachments) {
    const driving = port.contract === "buses:driver";
    if (!driving && port.contract !== "buses:seat") continue;
    const base = port.part;
    const part = base + ".pan";
    if (!f.owners.has(part)) continue;
    const [x, y, z] = f.at(base);
    // Compare the actual pan and back. Mixed bays and inward or rearward
    // chairs do not grant an invented forward-facing position in the aisle.
    const back = f.at(base + ".back");
    if (back[2] >= z - 0.1 * k) continue;
    const deck = d.decks.find(
      (level) => Math.abs(level.floor * k + (driving ? 0.49 : p.cushionHeight) * k - y) < 1e-5,
    );
    if (!deck) continue;
    const support: MotionVec = [x, y, z - (driving ? 0.061 : 0.035) * k];
    const toeStop = driving
      ? f.offset + (d.front - 0.279) * k
      : Math.min(f.offset + d.front * k, support[2] + (p.seatPitch - p.seatDepth / 2 - 0.025) * k);
    const seat = {
      part,
      support,
      floor: deck.floor * k,
      ceiling: (deck.ceiling - 0.045) * k,
      toeStop,
    };
    if (driving)
      seats.push({
        ...seat,
        steering: {
          part: wheel,
          hub,
          radius: (p.wheelSize * k) / 2,
          up: [0, Math.sin(tilt), Math.cos(tilt)],
          lock,
        },
      });
    else seats.push(seat);
  }
  return seats.sort(
    (a, b) =>
      Number(!!b.steering) - Number(!!a.steering) ||
      a.floor - b.floor ||
      b.support[2] - a.support[2],
  );
}

/** @param p - As-built closed boarding mechanism. @param d - Actual section.
 * @param f - Draw ownership. @returns A failed jamb on a hinged leaf carries the
 * linked half with it. Pocket sliders only dent: do not invent a hinge axis. */
function boardingLeaves(p: BusParameters, d: Unit, f: RoadSurvey) {
  const result: RoadLeaf[] = [];
  const k = p.scale;
  if (p.doorOpen !== 0 || p.doorMechanism === "sliding" || p.doorMechanism === "split")
    return result;
  const count = doorLeaves(p);
  for (const door of d.doors) {
    const root = d.id + "." + (door.side < 0 ? "sideL" : "sideR") + ".door" + String(door.index);
    const z = f.offset + door.z * k;
    const reach = (door.width / 2 - frameSeal(p)) * k;
    const x = door.side * (d.width / 2 + 0.008) * k;
    const h = ((door.top - d.clearance) * k) / 2;
    const y = d.clearance * k + h;
    for (const hand of [-1, 1]) {
      const group = Array.from(
        { length: count / 2 },
        (_, i) => root + ".leaf" + String(hand < 0 ? i : count - 1 - i),
      );
      const parts = f.stock.filter(
        (id) => group.some((leaf) => within(id, leaf)) && !id.endsWith(".pivot"),
      );
      if (parts.length)
        result.push({
          parts,
          axis: [0, door.side, 0],
          pivot: [x, y, z + hand * reach],
          radians: -hand * 0.19 * swingRadians,
          outward: [door.side, 0, 0],
          centre: [x, y, z + (hand * reach) / 2],
          half: [0.085 * k, h, reach / 2],
          latch: [x, y, z],
          yield: 0.39,
          compliance: 0.35,
          fold: 0,
        });
    }
  }
  return result;
}

/** @param model - Stock bus with its real boarding joints and rolling axes.
 * @param p - Decoded design. @param d - Rigid section. @param geometry - Validated tree.
 * @returns Calibrated transit platform. Multi-section concertinas need
 * independently simulated bodies, not one unsteerable elongated collider. */
export function busDrive(
  model: GalleryModel,
  p: BusParameters,
  d: Unit,
  geometry: AssetConstruction,
) {
  const k = p.scale;
  const survey = roadSurvey(geometry, model, (d.length * k) / 2);
  const maxSteer = 0.665;
  const seats = boarding(p, d, survey, geometry, -17 * maxSteer);
  if (!seats.some((s) => s.steering)) return model;
  // Leave reserve for tyre sweep inside the arch, including full load.
  const stations = survey.contacts(
    d.axles.map((_, i) => ({
      id: d.id + ".frame.axle" + String(i),
      lift: 0,
      steer: i === 0 ? 1 : 0,
    })),
    k * Math.min(0.055, d.radius * 0.15),
  );
  const { stock, offset } = survey;
  // Mass is an empty-service approximation (floor area plus the additional
  // upper saloon framing). Large coaches accelerate less sharply than vans.
  const massKg = Math.max(
    2300,
    Math.min(85000, Math.round(d.length * d.width * (375 + 135 * (d.decks.length - 1)) * k ** 3)),
  );
  const burden = Math.min(1, massKg / 19000);
  return stagedRoadVehicle(model, {
    stations,
    seats,
    offset,
    halfLength: offset,
    halfWidth: (k * d.width) / 2,
    height: k * d.height,
    maxSteer,
    handling: {
      massKg,
      acceleration: 3.3 - 1.6 * burden,
      braking: 7.7 - 1.4 * burden,
      maxSpeed: 31 - 6 * burden,
      reverseSpeed: 4.7,
      grip: 0.91,
    },
    deformation: {
      panels: stock.filter((id) => !/^section0\.(frame|saloon\d+)(\.|$)/.test(id)),
      maxDepth: k * Math.min(0.56, d.width * 0.24),
      crushScale: 1.36,
      closures: boardingLeaves(p, d, survey),
    },
    finishDamage: roadFinish(
      stock,
      [finishID("body"), finishID("accent"), finishID("roof")],
      [finishID("head"), finishID("amber"), finishID("red")],
      [1, -1].map((sign) => {
        const face = d.id + (sign === 1 ? ".front" : ".rear");
        return {
          sign,
          lamps: [face + ".lampL", face + ".lampR", face + ".light"],
          apron: face + ".bumper",
        };
      }),
    ),
  });
}
