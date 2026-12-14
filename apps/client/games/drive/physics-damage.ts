import { rackRatio, type DriveRig } from "./physics-contract";

interface XYZ {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** One plastic impact in the installed chassis basis, not in floating scene
 * coordinates. +Z nose, +Y up. Normal points into the vehicle. */
export interface DriveDamageHit extends XYZ {
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  /** Normal closing speed (m/s) before solver resolution. */
  readonly speed: number;
  /** Fraction of a full strike and suggested visual extent in metres. */
  readonly severity: number;
  readonly radius: number;
  readonly depth: number;
  /** Panel response may be stronger than the running-gear calibration.
   * Omit for direct visual stamps from a test or a future tool. */
  readonly bodywork?: {
    readonly severity: number;
    readonly radius: number;
    readonly depth: number;
  };
}

/** A new snapshot only on a damaging strike. No hit list, renderer state,
 * asset name, generative recipe or scene object crosses this boundary. */
export interface DriveDamage {
  /** Accumulated structural wear in [0,1]. */
  readonly total: number;
  /** Fraction of propulsive effort lost, capped to allow limping away. */
  readonly driveLoss: number;
  /** Signed front imbalance, a diagnostic only; the normalised rack stays driver-owned. */
  readonly steeringPull: number;
  /** Wear in [0,1], keyed by the installed wheel station, not mesh names. */
  readonly wheels: Readonly<Record<string, number>>;
}

const unit = (v: number) => Math.max(0, Math.min(1, v));
// Game calibration in m/s of normal closing speed. Keep the parking
// dead zone and hard-strike ceiling; raise the response between them.
const minimumImpactSpeed = 2;
const saturatedImpactSpeed = 22;
const mechanicalExponent = 1.35;
const bodyworkExponent = 1.08;

/** @param rig - Authored dimensions in metres.
 * @param point - Native point transformed back into the chassis.
 * @param inward - Unit direction in the same basis.
 * @param speed - Normal approach, not speedometer or tangential scrape.
 * @param released - A displaced obstacle dissipates less on the vehicle.
 * @returns A visual and mechanical stamp, or none below the yield threshold.
 * These are game response curves, not material test data. */
export function damageHit(
  rig: DriveRig,
  point: XYZ,
  inward: XYZ,
  speed: number,
  released: boolean,
): DriveDamageHit | undefined {
  if (
    !(speed > minimumImpactSpeed) ||
    !Number.isFinite(speed + point.x + point.y + point.z + inward.x + inward.y + inward.z)
  )
    return;
  const closure = unit((speed - minimumImpactSpeed) / (saturatedImpactSpeed - minimumImpactSpeed));
  const stockFactor = released ? 0.22 : 1;
  const severity = closure ** mechanicalExponent * stockFactor;
  const panelSeverity = closure ** bodyworkExponent * stockFactor;
  const polarRadius = (amount: number) =>
    Math.min(1.35, Math.max(0.32, rig.halfWidth * (0.38 + 0.76 * Math.sqrt(amount))));
  const depth = Math.min(0.4, rig.halfWidth * 0.42);
  // The sweep may report the surface a fraction of a tick ahead of the
  // body. Clamp that overshoot, without snapping side impacts to corners.
  return {
    x: Math.max(-rig.halfWidth, Math.min(rig.halfWidth, point.x)),
    y: Math.max(0, Math.min(rig.height, point.y)),
    z: Math.max(-rig.halfLength, Math.min(rig.halfLength, point.z)),
    nx: inward.x,
    ny: inward.y,
    nz: inward.z,
    speed,
    severity,
    radius: polarRadius(severity),
    depth: depth * severity,
    bodywork: {
      severity: panelSeverity,
      radius: polarRadius(panelSeverity),
      depth: depth * panelSeverity,
    },
  };
}

/** @param rig - Physical hub layout, including asymmetric axles.
 * @param previous - Prior immutable state; undefined means intact.
 * @param hit - Localised pulse. Only the strike path visits the hub layout.
 * @returns New fixed-size state. Repeated loading consumes a fraction of
 * the remaining capacity, so saturation cannot reverse previous damage. */
export function accumulateDamage(
  rig: DriveRig,
  previous: DriveDamage | undefined,
  hit: DriveDamageHit,
): DriveDamage {
  const wheels = Object.create(null) as Record<string, number>;
  let imbalance = 0,
    drag = 0;
  for (const wheel of rig.wheels) {
    const reach = hit.radius + wheel.radius;
    // A longitudinal strike can transmit load past the bumper overhang.
    // A side swipe has no reason to reach an axle this far down the body.
    const overhang = (rig.halfLength - Math.abs(wheel.z)) * Math.abs(hit.nz);
    const side = (wheel.x - hit.x) / reach,
      along = (wheel.z - hit.z) / (reach + overhang);
    const above = unit((hit.y - 2 * wheel.radius) / rig.height);
    const proximity = unit(1 - side * side - along * along) * (1 - 0.75 * above);
    const prior = previous?.wheels[wheel.station] ?? 0;
    const wear = prior + (1 - prior) * hit.severity * proximity;
    wheels[wheel.station] = wear;
    imbalance += rackRatio(wheel) * Math.sign(wheel.x) * wear;
    drag += wear;
  }
  const prior = previous?.total ?? 0;
  const total = prior + (1 - prior) * hit.severity;
  // No assumption about where a particular provider puts its motor.
  // A battered shell costs some efficiency; damaged running gear adds
  // a separate, local rolling loss and an aggregate power penalty.
  return Object.freeze({
    total,
    driveLoss: 0.1 * total + (0.62 * drag) / rig.wheels.length,
    steeringPull: 0.2 * imbalance,
    wheels: Object.freeze(wheels),
  });
}

/** @param x - Signed hub offset. @param z - Axle position.
 * @param wear - Damage at this particular station.
 * @returns Local toe-out yaw, radians, shared by contact and rendering.
 * A distorted spindle is not a steering command from the driver. */
export function wheelToe(x: number, z: number, wear: number): number {
  return Math.sign(x) * (z > 0 ? 0.095 : 0.035) * unit(wear);
}
