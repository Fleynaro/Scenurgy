import type { V } from "../fabrication/panels";
import type { GalleryValues } from "@scenurgy/asset-sdk";
import { defaults, parameters, type MotorcycleParameters } from "./parameters";

/** @param degrees - Positive rake tips the crown towards the rider.
 * @returns Radians for construction in the vertical YZ plane. */
export const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** A wheel is positioned by the centre of the axle, not a mesh pivot. */
export interface Wheel {
  /** Occurrence name, unchanged when a third contact is added. */ readonly id: string;
  /** Axle centre in unscaled, right-handed metres: Y up, Z forward. */ readonly at: V;
  /** Radius including the outside tread. */ readonly r: number;
  /** Cross-section half width, in metres. */ readonly w: number;
  /** Radius where rubber seats on the alloy bead. */ readonly rim: number;
  /** Axial offset to the suspension outside the calliper. */ readonly leg: number;
}

/** @param id - Stable path below the root. @param x - Axle lateral position.
 * @param z - Axle station. @param r - Outer radius in m. @param width - Full
 * section in mm. @param ratio - Bead / radius in %. @param leg - Fork OD in mm.
 * @returns Wheel envelope. Division by 2,000 converts a diameter in mm to
 * radius in metres. Reserve 45 mm for disc, calliper and running tolerance. */
function axle(
  id: string,
  x: number,
  z: number,
  r: number,
  width: number,
  ratio: number,
  leg: number,
): Wheel {
  const w = width / 2000;
  return { id, at: [x, r, z], r, w, rim: (r * ratio) / 100, leg: w + 0.045 + leg / 2000 };
}

/** @param p - Checked sparse request after default expansion.
 * @returns Unscaled attachment datums shared by all LODs. Axle clearances
 * are resolved before the engine and body. Changing the visual controls,
 * surface seed or mesh detail must not move these mounting points. */
export function layout(p: MotorcycleParameters) {
  const f = p.frontRadius,
    r = p.rearRadius,
    gap = p.guardGap / 1000;
  // Highest front guard leaves space for a 35 mm bracket plus the lower
  // clamp. The rake is measured from vertical: dz = dy * tan(angle).
  const seat = Math.max(p.seatHeight, 2 * r + gap + 0.115, p.clearance + 0.41);
  const crown = Math.max(
    p.neckHeight,
    2 * f + gap + (p.frontGuard === "high" ? 0.245 : 0.11),
    seat - 0.04,
  );
  const reach = (crown - f) * Math.tan(rad(p.rake));
  // Start with 40 mm air to each swept tyre and at least 400 mm between
  // them for crankcases. Keep the steering post ahead of the midpoint by
  // 160 mm even with a tall chopper fork. Both are geometric lower bounds.
  const pitch = Math.max(p.wheelbase, r + f + 0.48, 2 * (reach + 0.16));
  const half = pitch / 2;
  const front = axle("front", 0, half, f, p.frontWidth, p.frontRim, p.legSize);
  const rear = axle("rear", 0, -half, r, p.rearWidth, p.rearRim, 38);
  const neck = half - reach,
    back = -half + r + 0.04,
    ahead = half - f - 0.04;
  // Leave a narrow radiator corridor at the front. A step-through carries
  // its engine further aft to clear the central footboard; no tank preference
  // is reset simply because that frame was selected.
  const bay = ahead - back,
    step = p.frame === "stepThrough";
  const crank = back + bay * (step ? 0.26 : 0.47);
  const lower = p.clearance + 0.025;
  const upper = step ? Math.min(seat - 0.085, lower + 0.315) : Math.min(seat - 0.045, lower + 0.55);
  const rider = -half + pitch * 0.295;
  const seatFront = rider + p.seatLength / 2,
    seatBack = rider - p.seatLength / 2;
  // The rear datum is the last point of the painted tail. Reserve a
  // 210 mm passenger pad and a short end cap when a pillion is requested.
  // Also reserve an incline rather than letting a short, tall fastback
  // fold vertically at the rider. A rise of H needs at least 1.45 H
  // horizontal projection, plus 85 mm for the rounded lamp cap.
  const tail = Math.min(
    -half - p.tailLength,
    seatBack - Math.max(p.passenger ? 0.245 : 0.075, 0.085 + p.tailRise * 1.45),
  );
  const tailTop = seat + p.tailRise;
  const tankBack = seatFront - 0.035,
    tankFront = Math.max(neck + 0.035, tankBack + 0.24);
  const fair = p.fairing !== "open" && p.fairing !== "cheeks";
  // Keep the lamp in front of the steering head. When the nose drops,
  // the tyre crown still wins. The high fender has a separate support.
  const nose = neck + (fair ? p.noseReach : 0.115);
  const lamp = Math.max(
    crown - (fair ? p.noseDrop : 0.055),
    2 * f + gap + 0.09 + (p.frontGuard === "high" ? 0.105 : 0),
  );
  // Side boxes and high pipes must fit beside one another. The pod starts
  // outside both, even on a wide boxer or a narrow wheel.
  const pipe = Math.max(rear.leg + 0.047, p.engineWidth / 2 + 0.03) + p.canDiameter / 2000;
  const luggage = Math.max(
    rear.leg + 0.045,
    p.seatWidth / 2 + 0.048,
    p.engine !== "electric" && p.exhaust === "high" ? pipe + p.canDiameter / 2000 + 0.025 : 0,
  );
  const side = p.sidecar === "left" ? -1 : 1;
  const offset = Math.max(
    p.engineWidth / 2 + 0.25,
    p.fairingWidth / 2 + 0.075,
    p.barWidth / 2 + 0.05,
    p.luggage === "none" ? 0 : luggage + p.caseWidth + 0.045,
    pipe + p.canDiameter / 2000 + 0.04,
  );
  const podX = side * (offset + p.podWidth / 2);
  // The outrigger shares the rear tyre profile, not its large drive hub.
  // A small forward lead relative to the rear axle is deliberate.
  const third =
    p.sidecar === "none"
      ? undefined
      : axle(
          "sideWheel",
          podX + side * (p.podWidth / 2 + rear.w + 0.085),
          -half + 0.19 * pitch,
          r,
          p.rearWidth,
          p.rearRim,
          38,
        );
  return {
    id: "bike",
    origin: [0, 0, 0] as V,
    yaw: 0,
    pitch,
    front,
    rear,
    third,
    gap,
    neck,
    crown,
    seat,
    upper,
    lower,
    step,
    back,
    ahead,
    bay,
    crank,
    rider,
    seatFront,
    seatBack,
    tail,
    tailTop,
    tankBack,
    tankFront,
    fair,
    nose,
    lamp,
    pipe,
    luggage,
    side,
    podX,
  };
}
/** The shared frame has no dependency on presets, UI or mutable scene state. */
export type Layout = ReturnType<typeof layout>;

/** @param d - Authored frame before assembly scaling.
 * @returns Centre of the crankcase and the transmission's transverse input
 * shaft. Sharing the casting datum keeps the pulley centred on the gearbox. */
export function gearboxAxis(d: Layout): V {
  return [0, d.lower + (d.upper - d.lower) * 0.305, d.crank];
}

/** @param values - Checked Models pins. Ignore only fields external to the
 * fabrication ledger (e.g. LOD). @returns Disposable ride setup overrides,
 * never an edit to a preset. A stretched display frame may put the grips
 * beyond a rider's reach. Fit real parts before building so the rendered
 * controls, contact sockets and steering axis still agree. */
export function fitDriveMotorcycle(values: GalleryValues): GalleryValues {
  const p = parameters(
    Object.fromEntries(Object.entries(values).filter(([key]) => Object.hasOwn(defaults, key))),
  );
  const d = layout(p);
  // One side of a 129 mm grip follows 19% of pullback, the other stays
  // at full pullback. Reserve 200 mm for motion of the far hand at lock.
  const span = 0.905;
  const reach = 0.72;
  const pullback = Math.min(
    0.34,
    Math.max(p.pullback, Math.ceil((100 * (d.neck - d.rider - reach)) / span) / 100),
  );
  const over = d.neck - d.rider - span * pullback - reach;
  // Only after reaching the final handlebar detent move the steering head:
  // a rake r retracts it by (crownY − hubY) tan(r). The wheelbase stays put.
  const rake =
    over <= 0
      ? p.rake
      : Math.min(
          48,
          Math.ceil(Math.atan(Math.tan(rad(p.rake)) + over / (d.crown - d.front.r)) / rad(1)),
        );
  // A boot rests at its ball, approximately 90 mm ahead of the ankle.
  // Reserve lateral room to straddle the engine on extended forward pegs.
  const forward = d.ahead - 0.09 - d.rider;
  return {
    stand: "none",
    ...(pullback !== p.pullback && { pullback }),
    ...(rake !== p.rake && { rake }),
    ...(p.footrest === "forward" && forward > 0.79 && { footrest: "boards" }),
  };
}
