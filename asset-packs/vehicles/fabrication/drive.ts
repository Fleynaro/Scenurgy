import type { GalleryModel, GalleryMotionParent } from "@scenurgy/asset-sdk";
import {
  mechanismAddressKey,
  validateMechanismManifest,
  type MechanismControl,
  type MechanismManifest,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";

/** Provider calibration attached only to installed mechanisms. These are
 * geometric metres, not drive forces, wheel speed or a physics integrator. */
type DriveChannel =
  | { readonly kind: "roll"; readonly radius: number }
  | { readonly kind: "steer" }
  | {
      readonly kind: "compression";
      /** Stable host key, e.g. frontLeft. */
      readonly station: string;
      /** Hub travel in metres at the mechanical upper stop. */
      readonly stroke: number;
      /** Swing arms trace an arc, sliders translate linearly. */
      readonly arm?: { readonly reach: number; readonly rise: number; readonly radians: number };
    };

export interface DriveControl extends MechanismControl {
  /** Machine-facing calibration. The controller never parses the inspector label. */
  readonly drive: DriveChannel;
}

/** One absolute, vehicle-local sample from the game's owner. Integrate speed
 * outside this mapper. Absolute distance makes skipped ticks, reversals and
 * replay independent of how often the renderer samples a particular vehicle. */
export interface VehicleDriveSample {
  /** Signed accumulated travel, metres, positive along local +Z. */
  readonly distanceMetres: number;
  /** Rack input from full left (-1), through neutral (0), to full right (+1). */
  readonly steering?: number;
  /** Upward wheel travel relative to the unladen chassis, in metres. Extra
   * stroke saturates at the stop. Omitted stations return to bind height. */
  readonly compressionMetres?: Readonly<Record<string, number>>;
}

/** One normalized stroke is exactly one physical turn. The slider may
 * visit either endpoint; the host wraps its odometer into [0, 1). */
export const rollingSweep = 2 * Math.PI;

/** @param radius - Rolling radius after whole-asset scaling, in metres.
 * @param outputs - Rotating stock only, all on that rolling radius.
 * @param path - Real occurrence path; reuse names across axles or units.
 * @param label - Workbench caption. @param id - Stable local address.
 * @returns A full-turn channel, not a one-shot door-style hinge. */
export function rollingControl(
  radius: number,
  outputs: readonly MechanismOutput[],
  path: readonly string[] = ["drive"],
  label = "Roll wheels",
  id = "roll",
): DriveControl {
  return {
    id,
    path,
    label,
    initial: 0,
    endpointLabels: ["0°", "360°"],
    durationTicks: 75,
    outputs,
    drive: { kind: "roll", radius },
  };
}

/** @param outputs - Rack and any connected steering-column geometry.
 * @returns A bidirectional rack channel; neutral is the as-built position. */
export function steeringControl(outputs: readonly MechanismOutput[]): DriveControl {
  return {
    id: "steer",
    path: ["steering"],
    label: "Steer",
    initial: 0.5,
    endpointLabels: ["Left", "Right"],
    durationTicks: 48,
    outputs,
    drive: { kind: "steer" },
  };
}

/** @param model - Existing fitted model, including closures and lighting.
 * @param controls - Only channels with stock on this occurrence at this LOD.
 * @param links - Rigid child deltas applied relative to moving carriers.
 * @returns Data only. No additional source meshes or generation parameters. */
export function installDrive(
  model: GalleryModel,
  controls: readonly DriveControl[],
  links: readonly GalleryMotionParent[] = [],
): GalleryModel {
  if (!controls.length) return model;
  return {
    ...model,
    mechanisms: {
      schemaVersion: 1,
      controls: [...(model.mechanisms?.controls ?? []), ...controls],
    },
    ...(links.length && { motionParents: [...(model.motionParents ?? []), ...links] }),
  };
}

/** @param raw - Structured-cloned extension on one admitted control.
 * @returns Whether this is a physically meaningful, invertible calibration.
 * The far endpoint of a swinging arm must precede its highest point. */
function valid(raw: unknown): raw is DriveChannel {
  if (!raw || typeof raw !== "object" || !("kind" in raw)) return false;
  if (raw.kind === "steer") return true;
  if (raw.kind === "roll")
    return (
      "radius" in raw &&
      typeof raw.radius === "number" &&
      Number.isFinite(raw.radius) &&
      raw.radius >= 1e-8 &&
      raw.radius <= 1e6
    );
  if (
    raw.kind !== "compression" ||
    !("station" in raw) ||
    typeof raw.station !== "string" ||
    !raw.station.length ||
    raw.station.length > 256 ||
    !("stroke" in raw) ||
    typeof raw.stroke !== "number" ||
    !Number.isFinite(raw.stroke) ||
    raw.stroke <= 0
  )
    return false;
  if (!("arm" in raw)) return true;
  const arm = raw.arm;
  if (
    !arm ||
    typeof arm !== "object" ||
    !("reach" in arm) ||
    typeof arm.reach !== "number" ||
    !Number.isFinite(arm.reach) ||
    arm.reach <= 0 ||
    !("rise" in arm) ||
    typeof arm.rise !== "number" ||
    !Number.isFinite(arm.rise) ||
    !("radians" in arm) ||
    typeof arm.radians !== "number" ||
    !(arm.radians > 0) ||
    !(Math.atan2(arm.rise, arm.reach) + arm.radians < Math.PI / 2)
  )
    return false;
  return (
    Math.abs(
      arm.reach * Math.sin(arm.radians) + arm.rise * (Math.cos(arm.radians) - 1) - raw.stroke,
    ) < 1e-8
  );
}

/** @param manifest - Provider controls of ONE vehicle at its installed LOD.
 * @returns An independent host mapper. Its map is keyed by canonical SDK
 * addresses. Merge it with other instance channels and sample the rigid rig
 * directly; a time-smoothed slider must not interpolate backwards at 359→0°.
 * Malformed calibration, unknown stations and non-finite samples are rejected. */
export function compileVehicleDrive(manifest: MechanismManifest) {
  validateMechanismManifest(manifest);
  const channels = new Map<string, DriveChannel>();
  const stations = new Map<string, number>();
  let steerable = false;
  for (const control of manifest.controls) {
    if (!("drive" in control)) continue;
    const drive = control.drive;
    if (!valid(drive)) throw Error("Invalid drive calibration");
    if (drive.kind === "steer") steerable = true;
    if (drive.kind === "compression") {
      if (stations.has(drive.station)) throw Error("Duplicate suspension station");
      stations.set(drive.station, drive.stroke);
    }
    channels.set(mechanismAddressKey(control), structuredClone(drive));
  }
  if (!channels.size) throw Error("No installed running gear");
  return {
    /** Available station keys and physical upper stops (metres). */
    stations: new Map(stations) as ReadonlyMap<string, number>,
    steerable,
    /** @param state - Synchronized telemetry for this tick.
     * @returns Only drive fractions; a caller's unrelated controls are untouched. */
    sample(state: VehicleDriveSample): ReadonlyMap<string, number> {
      const { distanceMetres, steering = 0, compressionMetres = {} } = state;
      if (
        !Number.isFinite(distanceMetres) ||
        !Number.isFinite(steering) ||
        Math.abs(steering) > 1 ||
        (!steerable && steering !== 0) ||
        Object.is(compressionMetres, null) ||
        typeof compressionMetres !== "object" ||
        Array.isArray(compressionMetres)
      )
        throw Error("Invalid drive sample");
      for (const [key, metres] of Object.entries(compressionMetres))
        if (!stations.has(key) || !Number.isFinite(metres) || metres < 0)
          throw Error("Invalid suspension sample");
      const fractions = new Map<string, number>();
      for (const [key, input] of channels) {
        if (input.kind === "roll") {
          // Reduce physical distance before dividing. Equal travel does NOT
          // imply equal angles when a trailer carries smaller road tyres.
          const length = rollingSweep * input.radius;
          const phase = (distanceMetres % length) / length;
          // Rounding 1 − ε to 1 and returning a signed zero both lose
          // canonical phase at a wrap. Both endpoints mean the bind pose.
          fractions.set(key, phase < 0 ? (1 + phase) % 1 : Math.abs(phase));
        } else if (input.kind === "steer") {
          fractions.set(key, (1 + steering) / 2);
        } else {
          const y = Object.hasOwn(compressionMetres, input.station)
            ? (compressionMetres[input.station] ?? 0)
            : 0;
          if (y === 0 || y >= input.stroke || !input.arm) {
            fractions.set(key, Math.min(1, y / input.stroke));
          } else {
            // The chassis pickup is fixed. Invert the monotone ordinate
            // L sin(a + theta) − L sin(a) rather than faking linear travel.
            const { reach, rise, radians } = input.arm;
            const angle = Math.asin(Math.min(1, (rise + y) / Math.hypot(reach, rise)));
            fractions.set(
              key,
              Math.max(0, Math.min(1, (angle - Math.atan2(rise, reach)) / radians)),
            );
          }
        }
      }
      return fractions;
    },
  };
}

export { vehicleChassis, type VehicleChassis, type SeatPort } from "./chassis";
export { centerRoadVehicle } from "./road-trial";
