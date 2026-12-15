import type { DriveDamage, DriveDamageHit } from "./physics-damage";

/** Data-only calibration in metres relative to the vehicle's unladen origin.
 * Axle station keys are passed through to the provider, never parsed for logic. */
export interface DriveRig {
  /** Giant five-axle rigid transports only. No inferred scaling. */
  readonly profile?: "oversized";
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly height: number;
  /** Positive magnitude in radians at either mechanical steering stop. */
  readonly maxSteer: number;
  /** A balanced inline pair uses active rider lean. Three or more contacts
   * provide a real lateral support polygon and must not request this assist. */
  readonly balance?: { readonly maxLean: number };
  /** Optional provider stock, overridden by an explicit session calibration. */
  readonly handling?: Pick<
    DriveTuning,
    "massKg" | "acceleration" | "braking" | "maxSpeed" | "reverseSpeed"
  > & { readonly grip?: number };
  readonly wheels: readonly {
    readonly station: string;
    /** +X across, +Z towards the nose. X and Z are hub offsets. */
    readonly x: number;
    readonly z: number;
    /** The bind hub sits one tyre radius above local Y=0. */
    readonly radius: number;
    /** Available positive jounce in metres. */
    readonly stroke: number;
    /** Signed fraction of the mechanical rack angle. Omit only when the
     * nose half alone steers; explicit zero is a fixed axle, wherever fitted. */
    readonly steer?: number;
    /** Propulsion allocation, independent of steering and braking. Set every
     * share and sum to one, or omit all to preserve equal effort. */
    readonly driveShare?: number;
  }[];
}

/** Absolute metres at the unladen rig origin. Positive yaw rotates +Z to +X. */
export interface DriveSpawn {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

/** All radians are Babylon yaw/pitch/roll. The last three fields are a
 * structural VehicleDriveSample, directly consumable by compileVehicleDrive. */
export interface DrivePose extends DriveSpawn {
  readonly pitch: number;
  readonly roll: number;
  /** Signed chassis-forward speed (m/s), not world +Z speed. */
  readonly speed: number;
  /** Signed odometer; neither teleport nor rebase count as travel. */
  readonly distanceMetres: number;
  /** Mechanical rack fraction [-1,1], after rate and speed limiting. */
  readonly steering: number;
  /** Absent for an intact vehicle; shared immutable state between hits. */
  readonly damage?: DriveDamage;
  readonly compressionMetres: Readonly<Record<string, number>>;
}

/** Signed pedals; opposing input brakes before engaging the other direction. */
export interface DriveInput {
  readonly throttle: number;
  /** +1 requests full +X at low speed. Camera/input handedness is host-owned. */
  readonly steering: number;
  /** Service brake [0,1], priority over throttle. */
  readonly brake?: number;
  /** Applies to rear stations only and reduces their cornering capacity. */
  readonly handbrake?: boolean;
}

/** Game response to a specific installed obstacle. XZ normal faces the chassis. */
export interface DriveImpact {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  /** Closing speed along the contact normal, m/s. */
  readonly speed: number;
  /** True only on first release; host can now replace this occurrence. */
  readonly broken: boolean;
  /** Optional permanent deformation in installed vehicle coordinates. */
  readonly vehicle?: DriveDamageHit;
}

/** Game handling controls. No mass or grip is inferred from visual materials. */
export interface DriveTuning {
  readonly massKg: number;
  /** Maximum drive and service-brake accelerations in m/s². */
  readonly acceleration: number;
  readonly braking: number;
  /** Positive upper bounds for propulsive speed, m/s. Gravity can exceed them. */
  readonly maxSpeed: number;
  readonly reverseSpeed: number;
  /** Tyre/ground multiplier before the per-surface factor. */
  readonly grip: number;
  /** Fraction of critical damping and static fraction of available travel. */
  readonly dampingRatio: number;
  readonly sagFraction: number;
}

/** @param wheel - Installed contact. @returns Fraction of the common rack
 * applied at this station. The original two-axle port steers its positive Z pair. */
export function rackRatio(wheel: DriveRig["wheels"][number]): number {
  return wheel.steer ?? Number(wheel.z > 0);
}

/** @param rig - Bounds-checked, non-coincident suspension stations.
 * @returns True for a rider-balanced pair, a sidecar tripod or mirrored
 * road axles. Do not silently accept a car missing a corner as a sidecar. */
function supported(rig: DriveRig): boolean {
  const { wheels, balance } = rig;
  if (wheels.length === 2) {
    return (
      !!balance && balance.maxLean > 0 && balance.maxLean <= 1 && wheels.every((w) => w.x === 0)
    );
  }
  if (balance) return false;
  if (wheels.length === 3) {
    // Centring the hull shifts the two inline contacts to the same
    // non-zero X. Require a real, distinct support between them; a car
    // missing one corner has no such third station.
    return wheels.some(
      (front) =>
        rackRatio(front) > 0 &&
        wheels.some(
          (rear) =>
            rear.x === front.x &&
            rackRatio(rear) === 0 &&
            wheels.some(
              (third) =>
                rackRatio(third) === 0 &&
                Math.abs(third.x - front.x) > 0.1 &&
                third.z > rear.z &&
                third.z < front.z,
            ),
        ),
    );
  }
  return (
    wheels.length % 2 === 0 &&
    wheels.every(
      (w) =>
        Math.abs(w.x) > 0.1 &&
        wheels.some(
          (mate) => mate.x === -w.x && mate.z === w.z && rackRatio(mate) === rackRatio(w),
        ),
    )
  );
}

/** @param wheels - Installed axle positions and signed fractions of the rack.
 * @returns Effective wheelbase in metres. In the small-angle rolling
 * approximation, local lateral velocity is u + yawRate × z. The least
 * squares slope of the rack fractions is inverse wheelbase: 1/L for a
 * front pair, also meaningful for two steer axles or several fixed bogies.
 * Reject a backwards or degenerate fit before loading native physics. */
export function effectiveWheelbase(wheels: DriveRig["wheels"]): number {
  const mean = wheels.reduce((sum, w) => sum + w.z, 0) / wheels.length;
  let variance = 0,
    covariance = 0;
  for (const w of wheels) {
    variance += (w.z - mean) ** 2;
    covariance += (w.z - mean) * rackRatio(w);
  }
  if (!(covariance > 0.001)) throw Error("Invalid road steering calibration");
  return variance / covariance;
}

/** @param rig - Vehicle half-extents in metres, including roof stock.
 * @returns Conservative native contact radius plus a two-metre buffer
 * for travel and static body churn. Spawn and first tick must agree. */
export function contactReach(rig: Pick<DriveRig, "halfLength" | "halfWidth" | "height">): number {
  return Math.hypot(rig.halfLength, rig.halfWidth, rig.height) + 2;
}

/** @param rig - Installed road rig.
 * @param options - Optional handling overrides.
 * @returns A bounded value copy; reject malformed geometry before loading WASM. */
export function calibrate(rig: DriveRig, options: Partial<DriveTuning>): DriveTuning {
  const w = rig.wheels;
  const { halfLength, halfWidth, height, maxSteer } = rig;
  const giant = rig.profile === "oversized";
  // A valid opt-in still has to pass all ordinary station uniqueness,
  // finite tuning, rack and mirrored mate checks below.
  if (
    giant &&
    (w.length !== 10 ||
      new Set(w.map((wheel) => wheel.z)).size !== 5 ||
      w.some(
        (wheel) =>
          !w.some(
            (mate) =>
              mate.x === -wheel.x &&
              mate.z === wheel.z &&
              mate.radius === wheel.radius &&
              mate.stroke === wheel.stroke,
          ),
      ))
  )
    throw Error("Invalid oversized five-axle support");
  if (
    !(
      halfLength >= 0.4 &&
      halfLength <= 25 &&
      halfWidth >= 0.1 &&
      halfWidth <= (giant ? 14 : 8) &&
      height >= 0.3 &&
      height <= (giant ? 32 : 25) &&
      maxSteer > 0 &&
      maxSteer <= 1
    ) ||
    w.length < 2 ||
    w.length > 10 ||
    new Set(w.map((t) => t.station)).size !== w.length ||
    new Set(w.map((t) => [t.x, t.z].join(":"))).size !== w.length ||
    w.some(
      (t) =>
        !t.station ||
        typeof t.station !== "string" ||
        t.station.length > 256 ||
        !(
          Number.isFinite(t.x + t.z + t.radius + t.stroke + rackRatio(t)) &&
          Math.abs(rackRatio(t)) <= 1 &&
          Math.abs(t.x) <= halfWidth &&
          Math.abs(t.z) <= halfLength &&
          t.stroke >= 0.002 &&
          t.stroke <= 0.6 &&
          t.radius >= 0.1 &&
          t.radius <= (giant ? 4.25 : 2.5)
        ),
    ) ||
    (w.some((t) => t.driveShare !== undefined) &&
      (w.some(
        (t) =>
          typeof t.driveShare !== "number" ||
          !Number.isFinite(t.driveShare) ||
          t.driveShare < 0 ||
          t.driveShare > 1,
      ) ||
        Math.abs(w.reduce((sum, t) => sum + (t.driveShare ?? 0), 0) - 1) > 1e-6)) ||
    !supported(rig) ||
    !w.some(
      (front) =>
        rackRatio(front) > 0 && w.some((rear) => rackRatio(rear) <= 0 && front.z - rear.z > 0.2),
    )
  )
    throw Error(
      "Invalid road calibration: expected an inline pair, a sidecar, four-wheel or multi-axle support",
    );
  effectiveWheelbase(w);
  const value = {
    massKg: 1400,
    acceleration: 6.1,
    braking: 10.5,
    maxSpeed: 43,
    reverseSpeed: 12,
    grip: 1,
    dampingRatio: 0.78,
    sagFraction: 0.46,
    ...rig.handling,
    ...options,
  };
  const limits: Record<keyof DriveTuning, number> = {
    massKg: 100000,
    acceleration: 25,
    braking: 35,
    maxSpeed: 65,
    reverseSpeed: 30,
    grip: 2,
    dampingRatio: 1.5,
    sagFraction: 0.9,
  };
  for (const [key, limit] of Object.entries(limits)) {
    const n = value[key as keyof DriveTuning];
    if (!(n > 0 && n <= limit && Number.isFinite(n))) throw Error("Invalid drive handling");
  }
  if (value.massKg < 100 || value.sagFraction < 0.1)
    throw Error("Drive stock outside calibrated range");
  return value;
}
