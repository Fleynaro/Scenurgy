import type { Vec3 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { validPoint } from "./geometry";
import type { OpticalAttribution } from "./geometry";
import type { OpticalBatchReading, OpticalSegment } from "./static-rays";

/** Synthetic eye at one input barrier. Yaw zero is +X, positive yaw turns toward +Z.
 * Elevation and yaw are radians in a local right-handed, Y-up frame. */
export interface SightPose {
  /** Position in frame-local metres after the owning controller accepted the observer. */
  readonly eye: Vec3;
  /** Azimuth in the XZ plane, independent of any orbit camera. */
  readonly yaw: number;
  /** Elevation from horizontal, in [-π/2, π/2]. */
  readonly pitch: number;
}
/** Trusted recognition policy. FOV angles are full angles, independent of display size. */
export interface SightProfile {
  /** Total left-to-right field angle in radians, in (0, π). */
  readonly horizontalFov: number;
  /** Total bottom-to-top field angle in radians, in (0, π). */
  readonly verticalFov: number;
  /** Metres; a very near blocker still occludes farther objects. */ readonly near: number;
  /** Maximum radial distance of each sample, greater than near and at most 1,000 m. */
  readonly range: number;
  /** Minimum surviving light fraction just before the sampled surface, in (0,1]. */ readonly minTransmission: number;
  /** Distinct samples on one owner's slot in a sector to name its approved appearance (1..3). */ readonly minSamples: number;
}
type Sector = "left" | "ahead" | "right";
/** Public description collated within a single observer-relative sector. */
export interface SurfacePercept {
  readonly direction: Sector;
  readonly description: string;
}
/** Partial preserves individually positive descriptions while acknowledging unobserved portions of the field. */
export type SurfaceObservation =
  | { readonly kind: "Sampled" | "Partial"; readonly surfaces: readonly SurfacePercept[] }
  | { readonly kind: "Cancelled" | "Stale" | "Unavailable" };
type Query = (
  segments: readonly OpticalSegment[],
  signal: AbortSignal,
) => Promise<OpticalBatchReading>;

/** @param eye - Checked eye orientation and surveyed frame position.
 * @param policy - Bounded field angles, range, acuity and visible-fraction policy.
 * @returns Nine sample rays in three observer-relative sectors. Directions are normalized
 * after adding horizontal/vertical tangents to the forward basis, so every endpoint lies at range. */
function field(eye: SightPose, policy: SightProfile) {
  if (
    !validPoint(eye.eye) ||
    !Number.isFinite(eye.yaw) ||
    !Number.isFinite(eye.pitch) ||
    Math.abs(eye.pitch) > Math.PI / 2 ||
    ![policy.horizontalFov, policy.verticalFov].every(
      (f) => Number.isFinite(f) && f > 0 && f < Math.PI,
    ) ||
    !(policy.near >= 0 && policy.range > policy.near && policy.range <= 1000) ||
    !(policy.minTransmission > 0 && policy.minTransmission <= 1) ||
    !Number.isInteger(policy.minSamples) ||
    policy.minSamples < 1 ||
    policy.minSamples > 3
  )
    throw new RangeError("Invalid sensor pose or field policy");
  const cy = Math.cos(eye.yaw),
    sy = Math.sin(eye.yaw),
    cp = Math.cos(eye.pitch),
    sp = Math.sin(eye.pitch);
  const rays: { direction: Sector; segment: OpticalSegment }[] = [];
  for (const [sign, direction] of [
    [-1, "left"],
    [0, "ahead"],
    [1, "right"],
  ] as const) {
    for (const row of [-1, 0, 1]) {
      // Sample centres of nine equal cells on the perspective view plane. The right and
      // upward offsets remain defined even when the eye looks straight up or down.
      const hx = ((2 * sign) / 3) * Math.tan(policy.horizontalFov / 2),
        vy = ((2 * row) / 3) * Math.tan(policy.verticalFov / 2);
      const x = cy * cp - sy * hx - cy * sp * vy,
        y = sp + cp * vy,
        z = sy * cp + cy * hx - sy * sp * vy;
      const scale = policy.range / Math.hypot(x, y, z);
      rays.push({
        direction,
        segment: {
          from: [eye.eye[0], eye.eye[1], eye.eye[2]],
          to: [eye.eye[0] + scale * x, eye.eye[1] + scale * y, eye.eye[2] + scale * z],
        },
      });
    }
  }
  return rays;
}

/** @param pose - Eye pose captured from the current authorized observer at request time.
 * @param policy - The installed observer's range, field angles and naming threshold.
 * @param query - Privileged optical backend with independent World/resource stamp fencing.
 * @param describe - Observer's approved visible appearance for the hit only; never a generic World/entity lookup.
 * @param current - Whether this exact observed eye, authority and policy remain current after asynchronous work.
 * @param signal - Revoked when observation is replaced, hidden or closed.
 * @param observation - Optional facade span recording aggregate outcomes only.
 * @returns Visible directional descriptions without IDs, raw blockers, distances, unseen candidates or private World data. */
export async function observeSurfaceField(
  pose: SightPose,
  policy: SightProfile,
  query: Query,
  describe: (surface: OpticalAttribution) => string | undefined,
  current: () => boolean,
  signal: AbortSignal,
  observation?: Pick<OperationObservation, "finish">,
): Promise<SurfaceObservation> {
  const limits = { ...policy };
  let outcome: SurfaceObservation["kind"] | "Invalid" = "Invalid",
    sampled = 0;
  try {
    const execute = async (): Promise<SurfaceObservation> => {
      if (signal.aborted) return { kind: "Cancelled" };
      if (!current()) return { kind: "Stale" };
      const samples = field(pose, limits);
      const result = await query(
        samples.map((v) => v.segment),
        signal,
      );
      if (!current()) return { kind: "Stale" };
      signal.throwIfAborted();
      if (result.kind === "Unknown")
        return {
          kind:
            result.reason === "Cancelled"
              ? "Cancelled"
              : result.reason === "StaleSnapshot"
                ? "Stale"
                : "Unavailable",
        };
      if (result.rays.length !== samples.length) return { kind: "Unavailable" };
      const evidence = new Map<
        string,
        { surface: OpticalAttribution; direction: Sector; hits: number }
      >();
      let partial = false;
      for (const [i, ray] of result.rays.entries()) {
        const sample = samples[i];
        if (!sample) throw new Error("Invalid optical sample order");
        sampled++;
        if (ray.kind === "Unknown") {
          partial = true;
          continue;
        }
        if (ray.kind !== "Blocked" || ray.distance < limits.near) continue;
        // Older reference backends may not know the incident fraction after intervening glass.
        // A direct opaque hit has no earlier interface. Unknown attenuation cannot support a name.
        const light = ray.incidentTransmission ?? (ray.crossings === 1 ? 1 : undefined);
        if (light === undefined) {
          partial = true;
          continue;
        }
        if (light < limits.minTransmission) continue;
        const { instance, slot } = ray.surface,
          key = JSON.stringify([instance, slot, sample.direction]);
        const previous = evidence.get(key);
        if (previous) previous.hits++;
        else evidence.set(key, { surface: ray.surface, direction: sample.direction, hits: 1 });
      }
      const visible = new Map<string, SurfacePercept>();
      for (const item of evidence.values()) {
        // Several unrelated small patches cannot pool their individual hits to claim one
        // recognized object. Merge equal public descriptions only after per-owner evidence.
        const description =
          (item.hits >= limits.minSamples ? describe(item.surface) : undefined) ?? "surface";
        const key = JSON.stringify([item.direction, description]);
        visible.set(key, { direction: item.direction, description });
      }
      return { kind: partial ? "Partial" : "Sampled", surfaces: [...visible.values()] };
    };
    let result: SurfaceObservation;
    try {
      result = await execute();
    } catch (error) {
      if (!signal.aborted) throw error;
      result = { kind: "Cancelled" };
    }
    if (signal.aborted) result = { kind: "Cancelled" };
    else if (!current()) result = { kind: "Stale" };
    outcome = result.kind;
    return result;
  } finally {
    try {
      observation?.finish(
        outcome === "Cancelled" ? "cancelled" : outcome === "Invalid" ? "error" : "ok",
        outcome,
        { "scenurgy.optics.sampled": sampled },
      );
    } catch {
      /* An exporter cannot change disclosed evidence. */
    }
  }
}
