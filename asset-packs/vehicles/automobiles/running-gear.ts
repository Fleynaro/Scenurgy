import { impactClosures } from "./impact-closures";
import type { VehicleChassis } from "../fabrication/chassis";
import { steeringColumn, seatPorts } from "./boarding";
import { plateMount } from "./fascia";
import { glasshouse } from "./cabin";
import { deck } from "./coachwork";
import type { Car } from "./mesh";
import type { GalleryModel, GalleryMotionParent } from "@scenurgy/asset-sdk";
import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import {
  installDrive,
  rollingControl,
  rollingSweep,
  steeringControl,
  type DriveControl,
} from "../fabrication/drive";
import { hinge, installedStock, within } from "../fabrication/showroom";
import { maxArmSwing, wishbone } from "./layout";
import { finishDamage } from "./finish-damage";

/** @param model - Native material batches and existing closure hinges.
 * @param car - The axle, arch, dashboard and hub datums of this car.
 * @returns Absolute drive calibrations and an ordered rigid chain per wheel.
 * The chassis is the reference frame, not a simulated moving rigid body.
 * All motion is supplied after building; no new geometry or World pins. */
export function carRunningGear(
  model: GalleryModel,
  car: Car,
): GalleryModel & { readonly chassis: VehicleChassis } {
  const { d } = car;
  const wheels: VehicleChassis["wheels"][number][] = [];
  const stock = installedStock(model);
  const links: GalleryMotionParent[] = [];
  const roll: MechanismOutput[] = [],
    steer: MechanismOutput[] = [];
  const springs: DriveControl[] = [];
  const limit = d.maxSteer;
  // One 14:1 steering linkage. Lock is a signed excursion from neutral;
  // the gallery hinge spans both stops, hence twice this excursion below.
  // Pass the unwrapped angle to the driver so each regrip has real travel.
  const columnLock = -14 * limit;
  for (const [axle, z] of [
    ["front", d.front],
    ["rear", d.rear],
  ] as const)
    for (const side of [-1, 1]) {
      const id = axle + (car.isLeft(side) ? "Left" : "Right");
      const { hub, joint, mount } = wishbone(d, side, z);
      const rotating = stock.filter(
        (part) =>
          within(part, id + ".tyre") ||
          within(part, id + ".rim") ||
          within(part, id + ".hub") ||
          part === id + ".rotor",
      );
      if (!rotating.length) continue;
      // +X is the common axle direction. A positive angle carries the top
      // of BOTH wheels toward +Z; mirroring one axis would drive it backwards.
      roll.push(...hinge(rotating, hub, [1, 0, 0], rollingSweep));
      const arms = [id + ".forwardArm", id + ".trailingArm"].filter((part) => stock.includes(part));
      const caliper = id + ".caliper";
      const swing = id + ".joint.swing",
        carrier = id + ".joint.carrier";
      const reach = Math.abs(joint[0] - mount[0]);
      const rise = joint[1] - mount[1];
      // Preserve the two actual arm bearings. Limit the angular excursion on
      // very wide, inset tyres: even the short link must stay before top dead
      // centre. Otherwise the inverse map would fold over at full compression.
      const radius = Math.hypot(reach, rise);
      const rest = Math.atan2(rise, reach);
      const radians = Math.min(
        maxArmSwing,
        (Math.PI / 2 - rest) / 2,
        Math.asin(Math.min(1, (rise + d.travel) / radius)) - rest,
      );
      const stroke = reach * Math.sin(radians) + rise * (Math.cos(radians) - 1);
      wheels.push({
        station: id,
        x: hub[0],
        z: hub[2],
        radius: d.r,
        stroke,
        // Lean the outboard assembly, never the wishbone or its fixed
        // pickup. The spindle centre remains on the suspension path.
        camber: {
          parts: stock.includes(caliper) ? [...rotating, caliper] : rotating,
          radians: side * 0.29,
        },
      });
      const travel: MechanismOutput[] = hinge([swing, ...arms], mount, [0, 0, side], radians);
      // The second, equal and opposite rotation keeps the wheel upright as
      // its centre follows the suspension arc. Two real pivots remain fixed
      // and the outboard endpoint meets the moving spindle at every angle.
      const level = [carrier];
      if (stock.includes(id + ".spindle")) level.push(id + ".spindle");
      if (axle === "rear" && stock.includes(caliper)) level.push(caliper);
      travel.push(...hinge(level, joint, [0, 0, side], -radians));
      for (const part of level) links.push({ part, parent: swing, frame: true });
      springs.push({
        path: ["suspension", id],
        id: "compress",
        label: "Wheel travel",
        initial: 0,
        durationTicks: 18,
        endpointLabels: ["Release", "Compress"],
        outputs: travel,
        drive: { kind: "compression", station: id, stroke, arm: { reach, rise, radians } },
      });
      let parent = carrier;
      if (axle === "front") {
        parent = id + ".joint.steer";
        // Centre the virtual kingpin on the physical contact station:
        // steering should not translate the hub fore/aft across the arch.
        const knuckle = stock.includes(caliper) ? [parent, caliper] : [parent];
        steer.push(...hinge(knuckle, hub, [0, 1, 0], 2 * limit));
        for (const part of knuckle) links.push({ part, parent: carrier, frame: true });
      }
      for (const part of rotating) links.push({ part, parent, frame: true });
    }
  const column = steeringColumn(car);
  if (steer.length && stock.includes(column.part)) {
    // Rotate about the actual column centreline, not the global Z axis.
    steer.push(...hinge([column.part], column.hub, column.axis, 2 * columnLock));
  }
  // The vehicle crash envelope also covers the air over the bonnet. Walkers
  // need a different shape. Sample the same glass stations as the body builder
  // regardless of render detail, then clip the shoulders at each successive
  // rise. Keep rigid contact after cosmetic dents and omit bolt-on roof trim.
  const canopy = glasshouse(car);
  const section = (h: number, top: number) => ({
    rear: canopy(0, 0, h)[2],
    front: canopy(0, 1, h)[2],
    halfWidth: canopy(1, 0.5, h)[0],
    top,
  });
  const chassis: VehicleChassis = {
    halfWidth: d.half,
    halfLength: d.nose,
    height: car.p.height,
    walkDecks: [
      { rear: -d.nose, front: d.nose, halfWidth: d.half, top: deck(car, 1, 0, 0.5)[1] },
      section(0.25, canopy(0, 0.5, 0.5)[1]),
      section(0.85, car.p.height),
    ],
    maxSteer: limit,
    wheels,
    finishDamage: finishDamage(stock, car),
    deformation: {
      // Keep the welded shell, closures, fascia, lamps, door lining and
      // jammed service bays together. The steering column and anchored
      // furniture never bend with a painted batch that happens to share
      // their finish. Wheel response is independently calibrated above.
      panels: stock.filter(
        (part) =>
          !wheels.some((wheel) => within(part, wheel.station)) &&
          !within(part, "cabin.dash") &&
          part !== "cabin.insideMirror" &&
          (!within(part, "cabin.interior") || /^cabin\.interior\.(left|right)Door/.test(part)) &&
          !/^cabin\.(front|rear)(Left|Right)Seat/.test(part),
      ),
      ...(car.p.plate && {
        pads: [-1, 1].map((end) => {
          const { centre, half } = plateMount(car, end);
          return { centre, half };
        }),
      }),
      maxDepth: Math.min(d.half * 0.64, d.nose * 0.29, car.p.height * 0.46),
      crushScale: 1.55,
      closures: impactClosures(model.mechanisms, car),
    },
    seats: seatPorts(car, canopy, stock, columnLock),
  };
  return {
    chassis,
    ...installDrive(
      model,
      [
        ...(roll.length ? [rollingControl(d.r, roll)] : []),
        ...(steer.length ? [steeringControl(steer)] : []),
        ...springs,
      ],
      links,
    ),
  };
}
