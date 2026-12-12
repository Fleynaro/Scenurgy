import type { Vec3 } from "@scenurgy/contracts";
import type { BodyKind, CargoKind, TruckParameters } from "./parameters";

/** Each axle has one transverse centreline. The relative lift is measured
 * from the grounded centreline, never from the deck or suspension bracket. */
export interface Axle {
  /** Negative longitudinal station (m). */ readonly z: number;
  /** Separation between the lowest tread and the road (m). */ readonly lift: number;
  /** A second tyre on each end of this axle. */ readonly dual: boolean;
  /** Transmission terminates here. */ readonly drive: boolean;
  /** Steering linkage, independent of torque. */ readonly steer: boolean;
}

/** Unit-local dimensions in metres before the one common scale. The nose
 * datum is the centre of the front edge projected onto the road. */
export interface Unit {
  /** Zero for the motor vehicle, one-based for followers. */ readonly index: number;
  /** Prefix for part IDs. */ readonly id: string;
  /** World position of the local nose prior to scaling. */ readonly origin: Vec3;
  /** Absolute right-handed Y rotation in radians. */ readonly yaw: number;
  /** Envelope across the two outer tyres including inset. */ readonly width: number;
  /** Frame span from nose to rear. */ readonly length: number;
  /** Road tangent to hub height. */ readonly radius: number;
  /** Admitted single tyre section. */ readonly tyreWidth: number;
  /** Frame top and module seating plane. */ readonly deck: number;
  /** Nominal lower edge of the frame. */ readonly clearance: number;
  /** Ordered front to rear. */ readonly axles: readonly Axle[];
  /** Cab stock before mirrors. */ readonly cabWidth: number;
  /** Length including the bonnet. */ readonly cabLength: number;
  /** Roof height above the seating plane. */ readonly cabHeight: number;
  /** Longitudinal bonnet projection. */ readonly hood: number;
  /** Installed equipment or clear fifth wheel. */ readonly bodyKind: BodyKind;
  /** Forward end of equipment, local Z. */ readonly bodyFront: number;
  /** Entire mounting bed. */ readonly bodyLength: number;
  /** Transverse stock before fittings. */ readonly bodyWidth: number;
  /** Nominal equipment height above the deck. */ readonly bodyHeight: number;
  /** Nominal payload, used by open beds only. */ readonly cargo: CargoKind;
  /** Local pin Z, negative on semis and positive on drawbars. */ readonly pin: number;
  /** Length to keep clear below a semi's frame. */ readonly overlap: number;
  /** Retracted legs, when fitted, at one shared Z. */ readonly legZ: number | undefined;
  /** Z of the rear socket or fifth wheel in this unit's frame. */ readonly socket: number;
  /** Interface type at the front of this unit. */ readonly coupling: "none" | "semi" | "drawbar";
}
/** @param yaw - Positive angle turns +Z towards +X.
 * @param v - Local direction. @returns Rotated vector with no translation. */
export function rotate(yaw: number, [x, y, z]: Vec3): Vec3 {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [x * c + z * s, y, z * c - x * s];
}
/** @param d - Unit whose front reference point defines translation.
 * @param point - Coordinates in the unit frame. @returns Unscaled assembly coordinates. */
export function place(d: Unit, point: Vec3): Vec3 {
  const [x, y, z] = rotate(d.yaw, point);
  return [x + d.origin[0], y + d.origin[1], z + d.origin[2]];
}
/** @param p - Validated nominal controls.
 * @param d - Preceding unit. @returns Rear exclusion distance beyond its
 * frame. Tipping about a transverse hinge moves the upper edge rearward
 * by height × sin(angle), in addition to the fixed door and light hardware. */
function rear(p: TruckParameters, d: Unit) {
  const angle = d.bodyKind === "dump" ? p.dumpTilt : d.bodyKind === "tow" ? p.towTilt : 0;
  return 0.4 + (d.bodyHeight + 0.25) * Math.sin((angle * Math.PI) / 180);
}

/** @param p - Flat canonical controls.
 * @returns The rigid and zero, one or two followers. Every follower is
 * independently articulated around the preceding socket. No cumulative
 * rotations or lengths are inferred from a rendered mesh. */
export function layout(p: TruckParameters): readonly Unit[] {
  const units: Unit[] = [];
  const semi = p.trailerCount > 0 && p.bodyKind === "none" && p.trailerKind === "semi";
  for (let index = 0; index <= p.trailerCount; index++) {
    const prev = units.at(-1),
      first = index === 1,
      fifth = first && semi;
    const coupling = !prev ? "none" : fifth ? "semi" : "drawbar";
    const radius = prev ? p.trailerRadius : p.radius;
    const width = p.width;
    const count = !prev ? p.axles : first ? p.trailerAxles : p.secondAxles;
    // Multi-axle full trailers use one steerable dolly at the front. A single
    // central axle and a semi have no leading bogie. At least one rear axle
    // always stays on the road, even with two steering axles requested.
    const frontCount = prev ? (fifth || count === 1 ? 0 : 1) : Math.min(p.steerAxles, count - 1);
    const dual = prev ? p.trailerDual : p.dual;
    // Leave a 40% central tunnel plus room for the dual spacer and inset.
    const tyreWidth = Math.min(p.tyreWidth, (0.3 * width - 0.04) / (dual ? 2 : 1));
    const lift = !prev && p.liftAxle && count - frontCount > p.drivenAxles ? p.liftHeight : 0;
    const deck = Math.max(
      p.clearance + 0.5,
      2 * radius + lift + 0.16,
      fifth && prev ? prev.deck + 0.46 : 0,
    );
    const hood =
      prev || p.cabStyle === "cabover" || p.cabStyle === "forward"
        ? 0
        : p.cabStyle === "snub"
          ? Math.min(0.85, p.hoodLength)
          : p.hoodLength;
    // Two access rows claim more longitudinal space. A berth needs a
    // separate rear bay, independent of how long the bonnet is.
    const cabLength = prev
      ? 0
      : Math.max(
          p.cabLength,
          hood +
            (p.doors === "four" && p.sleeper ? 3.2 : p.doors === "four" || p.sleeper ? 2.4 : 1.45),
        );
    const cabWidth = prev ? 0 : (width * p.cabWidth) / 100;
    const bodyKind = !prev ? p.bodyKind : first ? p.trailerBody : p.secondBody;
    const bodyWidth = (width * (prev ? p.trailerWidth : p.bodyWidth)) / 100;
    const bodyHeight = !prev ? p.bodyHeight : first ? p.trailerHeight : p.secondHeight;
    const bodyFront = prev ? 0 : -cabLength - p.cabGap;
    const pitch = Math.max(p.axleSpacing, 2 * radius + 0.16);
    const setback = prev ? radius + 0.2 : Math.max(p.frontOverhang, radius + 0.12);
    const behind = radius + 0.24;
    const angle = ((first ? p.trailerAngle : p.secondAngle) * Math.PI) / 180;
    // A corner of a rotated drawbar trailer can sweep towards its parent by
    // halfWidth × sin(angle). A shaft of length g only separates the frames
    // by g × cos(angle) along the parent's axis. Reserve the full swept corner
    // including outriggers. The pivot itself remains on the previous frame.
    const halfSpan = bodyWidth / 2 + (bodyKind === "crane" ? 0.65 : 0.18);
    const pin = !prev
      ? 0
      : fifth
        ? -p.kingpin
        : Math.max(
            p.hitchGap,
            (rear(p, prev) + 0.16 + halfSpan * Math.abs(Math.sin(angle))) / Math.cos(angle),
          );
    const yaw = prev ? prev.yaw + angle : 0;
    const [sx, , sz] = prev ? place(prev, [0, 0, prev.socket]) : [0, 0, 0];
    const [px, , pz] = rotate(yaw, [0, 0, pin]);
    // Behind the fifth wheel keep the tractor's rear bogie under the plate.
    // The diagonal clearance accounts for corner sweep even with a short cab.
    const fifthTail = Math.max(1.1, (prev?.radius ?? radius) + 0.38);
    const swing = Math.hypot(p.kingpin, (width * p.trailerWidth) / 200 + 0.65);
    const overlap = fifth ? p.kingpin + Math.hypot(fifthTail, width / 2 + 0.16) + 0.18 : 0;
    const legZ = fifth && p.landingLegs ? -overlap - 0.22 : undefined;
    const minimumFront = fifth ? overlap + 0.55 + radius : setback;
    const minimum = minimumFront + (count - 1) * pitch + behind;
    const requested = prev
      ? first
        ? p.trailerLength
        : p.secondLength
      : bodyKind === "none"
        ? cabLength + Math.max(p.tractorTail, semi ? swing + fifthTail + 0.35 : 0)
        : -bodyFront + p.bodyLength;
    const length = Math.max(requested, minimum);
    const slack = length - minimum;
    const axles = Array.from({ length: count }, (_, i): Axle => {
      // Slide the rear bogie only. Individual axles on a common walking beam
      // must stay exactly one pitch apart as wheelbase changes.
      const shift =
        i < frontCount
          ? 0
          : slack * (prev ? (fifth ? 0.88 : count === 1 ? 0.59 : 0.94) : p.wheelbase / 100);
      return {
        z: -(minimumFront + i * pitch + shift),
        lift: i === frontCount ? lift : 0,
        dual: dual && i >= frontCount,
        drive: !prev && i >= count - p.drivenAxles,
        steer: i < frontCount,
      };
    });
    units.push({
      index,
      id: prev ? "trailer" + String(index) : "truck",
      origin: [sx - px, 0, sz - pz],
      yaw,
      width,
      length,
      radius,
      tyreWidth,
      deck,
      clearance: p.clearance,
      axles,
      cabWidth,
      cabLength,
      cabHeight: prev ? 0 : p.cabHeight,
      hood,
      bodyKind,
      bodyFront,
      bodyLength: length + bodyFront,
      bodyWidth,
      bodyHeight,
      cargo: !prev ? p.cargo : first ? p.trailerCargo : p.secondCargo,
      pin,
      overlap,
      legZ,
      // Seat the tow eye aft of the rear crossmember. Its 160 mm jaw and
      // 40 mm mounting plate occupy this stand-off, leaving the eye free
      // to swivel. The semi saddle sits on the tractor instead.
      socket: !prev && semi ? -length + fifthTail : -length - 0.2,
      coupling,
    });
  }
  return units;
}
