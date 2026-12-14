import type { DriveDamage, DriveDamageHit } from "./physics-damage";

/** Data-only calibration in metres relative to the vehicle's unladen origin.
 * Axle station keys are passed through to the provider, never parsed for logic. */
export interface DriveRig {
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly height: number;
  /** Positive magnitude in radians at either mechanical steering stop. */
  readonly maxSteer: number;
  readonly wheels: readonly {
    readonly station: string;
    /** +X across, +Z towards the nose. X and Z are hub offsets. */
    readonly x: number;
    readonly z: number;
    /** The bind hub sits one tyre radius above local Y=0. */
    readonly radius: number;
    /** Available positive jounce in metres. */
    readonly stroke: number;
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

/** @param rig - Installed four-station recipe.
 * @param options - Optional handling overrides.
 * @returns A bounded value copy; reject malformed geometry before loading WASM. */
export function calibrate(rig: DriveRig, options: Partial<DriveTuning>): DriveTuning {
  const w = rig.wheels;
  const { halfLength, halfWidth, height, maxSteer } = rig;
  if (
    !(
      halfLength >= 1 &&
      halfLength <= 6 &&
      halfWidth >= 0.4 &&
      halfWidth <= 2 &&
      height >= 0.6 &&
      height <= 5 &&
      maxSteer > 0 &&
      maxSteer <= 1
    ) ||
    w.length !== 4 ||
    new Set(w.map((t) => t.station)).size !== 4 ||
    new Set(w.map((t) => 2 * Number(t.x > 0) + Number(t.z > 0))).size !== 4 ||
    w.some(
      (t) =>
        !t.station ||
        !(
          Math.abs(t.x) > 0.1 &&
          Math.abs(t.x) <= halfWidth &&
          Math.abs(t.z) > 0.1 &&
          Math.abs(t.z) <= halfLength &&
          t.stroke >= 0.002 &&
          t.stroke <= 0.6 &&
          t.radius >= 0.1 &&
          t.radius <= 1.2
        ),
    )
  )
    throw Error("Invalid four-wheel calibration");
  const value = {
    massKg: 1400,
    acceleration: 6.1,
    braking: 10.5,
    maxSpeed: 43,
    reverseSpeed: 12,
    grip: 1,
    dampingRatio: 0.78,
    sagFraction: 0.46,
    ...options,
  };
  const limits: Record<keyof DriveTuning, number> = {
    massKg: 15000,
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
