import type { VehicleChassis } from "../fabrication/chassis";
import { steeringColumn, seatPorts } from "./boarding";
import { glasshouse } from "./cabin";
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
import { wishbone } from "./layout";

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
  // Rotating a transverse section through theta projects at most 2.03
  // half widths times sin(theta) beyond the original YZ disk (the kingpin
  // is inboard of the tyre). Share the available arch clearance with jounce
  // and keep the final 16% for finite tessellation and assembly tolerances.
  const limit = Math.min(Math.PI / 6, Math.asin(Math.min(1, (d.gap * 0.49) / (1.015 * d.tyre))));
  for (const [axle, z] of [
    ["front", d.front],
    ["rear", d.rear],
  ] as const)
    for (const side of [-1, 1]) {
      const id = axle + (side < 0 ? "Left" : "Right");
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
      const upright = [id + ".spindle", id + ".caliper"].filter((part) => stock.includes(part));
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
        0.25,
        (Math.PI / 2 - rest) / 2,
        Math.asin(Math.min(1, (rise + d.gap * 0.35) / radius)) - rest,
      );
      const stroke = reach * Math.sin(radians) + rise * (Math.cos(radians) - 1);
      wheels.push({ station: id, x: hub[0], z: hub[2], radius: d.r, stroke });
      const travel: MechanismOutput[] = hinge([swing, ...arms], mount, [0, 0, side], radians);
      // The second, equal and opposite rotation keeps the wheel upright as
      // its centre follows the suspension arc. Two real pivots remain fixed
      // and the outboard endpoint meets the moving spindle at every angle.
      const level = axle === "front" ? [carrier] : [carrier, ...upright];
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
        const knuckle = [parent, ...upright];
        steer.push(...hinge(knuckle, joint, [0, 1, 0], 2 * limit));
        for (const part of knuckle) links.push({ part, parent: carrier, frame: true });
      }
      for (const part of rotating) links.push({ part, parent, frame: true });
    }
  const column = steeringColumn(car);
  if (steer.length && stock.includes(column.part)) {
    // Rotate about the actual column centreline, not the global Z axis.
    // A 14:1 hand-wheel/rack ratio is a visual linkage, not steering physics.
    steer.push(...hinge([column.part], column.hub, column.axis, -28 * limit));
  }
  const chassis: VehicleChassis = {
    halfWidth: d.half,
    halfLength: d.nose,
    height: car.p.height,
    maxSteer: limit,
    wheels,
    seats: seatPorts(car, glasshouse(car), stock, limit),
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
