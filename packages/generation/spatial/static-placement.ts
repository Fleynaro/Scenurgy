import {
  applyPose,
  validateAssetBounds,
  validateBuiltAsset,
  validateLocalPose,
} from "@scenurgy/asset-sdk";
import type {
  AssetBounds,
  BuiltAsset,
  GeometryBatch,
  LocalPose,
  PreparedAsset,
  SupportPort,
} from "@scenurgy/asset-sdk";
import type { DurableId, LocalId, Vec2, Vec3 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";

import { checkPrimitivePlacement } from "./primitive-placement";
import type { SolidTopProbe } from "./primitive-placement";

/** Checked, solid horizontal support available in one planning frame. */
export interface FloorEvidence {
  /** Frame shared with the placement and authorized envelope. */
  readonly frame: DurableId;
  /** Top in metres along positive Y. The rejected half-space is below this surface, inside the footprint. */
  readonly height: number;
  /** Inclusive lower XZ corner in metres. */
  readonly min: Vec2;
  /** Inclusive upper XZ corner in metres. */
  readonly max: Vec2;
}

/** One point where the reference mesh must be tested for an upward horizontal face of a named part. */
export interface SurfaceSample {
  readonly part: LocalId;
  /** Probe position in the shared placement frame, in metres. */
  readonly point: Vec3;
  /** Require accessible solid backing from below as well as an upward visible triangle. */
  readonly solidTop?: true;
}

/** Assignment and external evidence submitted to the placement probe. */
export interface StaticPlacement {
  /** Exact frame in which the scope and placement are declared. */
  readonly frame: DurableId;
  /** Asset-to-frame right-handed transform. */
  readonly pose: LocalPose;
  /** Actual authorized planning box in the declared frame. */
  readonly scope: AssetBounds;
  /** Optional bounded, part-attributed tests in this pose. Results retain request order. */
  readonly samples?: readonly SurfaceSample[];
  /** Available bounded floor witness. A missing plane leaves required support unresolved. */
  readonly floor?: FloorEvidence;
}

/** Result of an independent geometric test over one concrete assignment. */
export type PlacementEvidence =
  | {
      readonly kind: "Witness";
      /** Actual placement extrema calculated from the reference mesh. */
      readonly bounds: AssetBounds;
      /** Positive and negative reference-face observations, one per requested sample. */
      readonly sampled?: readonly boolean[];
      /** Opt-in probes whose visible surface was found but solid data was unavailable. */
      readonly unobservedSamples?: readonly number[];
      /** Required interfaces with both emitted underside and same-part solid contact. */
      readonly contacts: readonly LocalId[];
    }
  | { readonly kind: "Unknown"; readonly reason: "BudgetExceeded" | "IncompleteContext" }
  | {
      readonly kind: "RejectedAssignment";
      readonly reason: "OutsideScope" | "FloorPenetration" | "MissingContact";
    };

/** Trusted limits for extracting evidence outside the render thread. */
export interface StaticPlacementOptions {
  /** Upper bound on transformed vertices, ancestry steps and triangle tests. */
  readonly maxWork?: number;
  /** Cancellation passed from the owning compute lease. */
  readonly signal?: AbortSignal;
  /** @param phase - Stable diagnostic phase. @returns Optional parented measurement. */
  readonly observe?: (phase: "generation.placement.measure") => OperationObservation | undefined;
}

interface ContactCheck {
  /** Provider's stable required interface. */ readonly port: SupportPort;
  /** Position from the prepared part chain transformed to the planning frame. */ readonly point: Vec3;
  /** Whether an emitted downward-facing triangle meets the floor at this point. */ verified: boolean;
}

/** The position check tolerates Float32 edge quantization when testing contact. */
const contactEpsilon = 1e-7;

/**
 * Measure a reference representation against a finite horizontal floor.
 * The actual triangles and exact prepared owner bindings supply support
 * evidence. An exact underside cannot excuse a solid primitive that
 * penetrates the floor or leaves that specific support point unsupported.
 * The solver still needs other evidence
 * for load, native activation and neighboring objects.
 * @param prepared - Verified recipe providing immutable part hierarchy and mappings.
 * @param built - Actual CPU reference representation emitted by the selected provider.
 * @param placement - Proposed pose and independently known placement inputs.
 * @param options - Query work and cancellation budget under the attempt.
 * @returns Checked finite scope and port contacts, a counterexample for this assignment, or unknown.
 */
export function measureStaticPlacement(
  prepared: PreparedAsset,
  built: BuiltAsset,
  placement: StaticPlacement,
  options: StaticPlacementOptions = {},
): PlacementEvidence {
  let observe: OperationObservation | undefined;
  try {
    observe = options.observe?.("generation.placement.measure");
  } catch {
    /* Evidence remains available with diagnostics disabled. */
  }
  const limit = options.maxWork ?? 1_000_000;
  let work = 0;
  let result: PlacementEvidence | undefined;
  try {
    if (!Number.isSafeInteger(limit) || limit < 1)
      throw new RangeError("Invalid placement work cap");
    validateLocalPose(placement.pose, "/placement/pose");
    validateAssetBounds(placement.scope, "/placement/scope");
    const { floor } = placement;
    if (
      floor !== undefined &&
      (![floor.height, ...floor.min, ...floor.max].every(Number.isFinite) ||
        floor.max[0] <= floor.min[0] ||
        floor.max[1] <= floor.min[1])
    )
      throw new RangeError("Invalid placement floor evidence");
    options.signal?.throwIfAborted();
    result = measure(prepared, built, placement, () => {
      // Periodic cancellation avoids a signal access on every face while
      // bounding the maximum work done for an already-cancelled request.
      if ((work & 255) === 0) options.signal?.throwIfAborted();
      return ++work <= limit;
    });
    return result;
  } finally {
    try {
      const reason = result?.kind === "Witness" ? result.kind : result?.reason;
      observe?.finish(
        options.signal?.aborted === true ? "cancelled" : result === undefined ? "error" : "ok",
        reason,
        {
          "scenurgy.placement.work": Math.min(work, limit),
          "scenurgy.placement.contacts": result?.kind === "Witness" ? result.contacts.length : 0,
        },
      );
    } catch {
      /* Trace export does not decide contact validity. */
    }
  }
}

/**
 * @param prepared - Immutable construction matched to the reference geometry.
 * @param built - Actual geometry to measure.
 * @param placement - Placement and floor in one exact frame.
 * @param spend - Charges one unit of bounded evidence work.
 * @returns Static shape measurements and attributed contacts, or classified failure.
 */
function measure(
  prepared: PreparedAsset,
  built: BuiltAsset,
  { frame, pose, scope, floor, samples }: StaticPlacement,
  spend: () => boolean,
): PlacementEvidence {
  const { parts, slots, supports } = prepared.construction;
  const required = supports.filter((port) => port.required && port.mode === "requiresSupport");
  // Coarser meshes may preserve stable part identities and still move the
  // physical contact surface. Use the reference output for static evidence.
  if (
    built.level !== 0 ||
    (floor !== undefined && floor.frame !== frame) ||
    (required.length > 0 && floor === undefined)
  )
    return { kind: "Unknown", reason: "IncompleteContext" };
  validateBuiltAsset(prepared, built);
  if (built.geometry.length === 0) return { kind: "Unknown", reason: "IncompleteContext" };
  const workExhausted = { kind: "Unknown", reason: "BudgetExceeded" } as const;
  if (samples && samples.length > 128) return workExhausted;
  const probes = new Map<LocalId, number[]>();
  const solidTops = new Map<LocalId, SolidTopProbe[]>();
  const solidBySample = new Map<number, SolidTopProbe>();
  const sampled = samples?.map(({ part, point, solidTop }, index) => {
    if (!point.every(Number.isFinite)) throw RangeError("Invalid surface sample");
    const group = probes.get(part) ?? [];
    group.push(index);
    probes.set(part, group);
    if (solidTop) {
      const probe = { point, seen: false, backed: false, blocked: false };
      const partProbes = solidTops.get(part) ?? [];
      partProbes.push(probe);
      solidTops.set(part, partProbes);
      solidBySample.set(index, probe);
    }
    return false;
  });
  const partById = new Map(parts.map((part) => [part.id, part]));
  const slotById = new Map(slots.map((slot) => [slot.id, slot.part]));
  const contacts = new Map<LocalId, ContactCheck[]>();
  const supportPoints = new Map<LocalId, Vec3[]>();
  let missingPort = false;
  if (floor !== undefined) {
    for (const port of required) {
      let point = port.pose.position;
      for (
        let part = partById.get(port.part);
        part !== undefined;
        part = part.parent === undefined ? undefined : partById.get(part.parent)
      ) {
        if (!spend()) return workExhausted;
        point = applyPose(point, part.pose);
      }
      point = applyPose(point, pose);
      // A valid part can export a port high above the floor or outside
      // the observed plane. A corner of the asset touching elsewhere
      // cannot certify the specific required port.
      if (!withinFloor(point, floor) || Math.abs(point[1] - floor.height) > port.tolerance) {
        missingPort = true;
        continue;
      }
      const checks = contacts.get(port.part) ?? [];
      checks.push({ port, point, verified: false });
      contacts.set(port.part, checks);
      const points = supportPoints.get(port.part) ?? [];
      // Unlike the port's tolerance, a visible ground plane lets us test the
      // physical contact point at its actual Y rather than the declared centre.
      points.push([point[0], floor.height, point[2]]);
      supportPoints.set(port.part, points);
    }
  }
  const solidRefusal = checkPrimitivePlacement(
    partById,
    prepared.construction.colliders,
    { frame, pose, scope, ...(floor && { floor }) },
    contactEpsilon,
    spend,
    supportPoints,
    solidTops,
  );
  if (solidRefusal?.kind === "RejectedAssignment" || solidRefusal?.reason === "BudgetExceeded")
    return solidRefusal;
  if (missingPort) return { kind: "RejectedAssignment", reason: "MissingContact" };
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const batch of built.geometry) {
    let belowFloor = false;
    for (let index = 0; index < batch.positions.length; index += 3) {
      if (!spend()) return workExhausted;
      const point = placed(batch.positions, index, pose);
      for (const axis of [0, 1, 2] as const) {
        if (point[axis] < scope.min[axis] || point[axis] > scope.max[axis])
          return { kind: "RejectedAssignment", reason: "OutsideScope" };
        min[axis] = Math.min(min[axis], point[axis]);
        max[axis] = Math.max(max[axis], point[axis]);
      }
      if (floor !== undefined && point[1] < floor.height - contactEpsilon) {
        if (withinFloor(point, floor))
          return { kind: "RejectedAssignment", reason: "FloorPenetration" };
        belowFloor = true;
      }
    }
    if (!floor && !probes.size) continue;
    if (belowFloor && floor) {
      // A wide triangle can cross the floor footprint with all of its
      // vertices outside it. Test the full triangle against the bounded
      // solid half-space in this branch, including segment-only contact.
      for (let first = 0; first < batch.indices.length; first += 3) {
        if (!spend()) return workExhausted;
        if (overlapsFloor(triangle(batch, first, pose), floor))
          return { kind: "RejectedAssignment", reason: "FloorPenetration" };
      }
    }
    for (const surface of batch.surfaces) {
      if (!spend()) return workExhausted;
      const part = slotById.get(surface.slot);
      if (part === undefined) continue;
      const indices = probes.get(part);
      if (indices && samples && sampled) {
        for (const i of indices) {
          const probe = samples[i];
          if (!probe || sampled[i]) continue;
          const end = surface.firstIndex + surface.indexCount;
          for (let first = surface.firstIndex; first < end; first += 3) {
            if (!spend()) return workExhausted;
            const face = triangle(batch, first, pose);
            // Functional planes use the reference Float32 stream. Vertical and sloped
            // faces touching just one vertex cannot establish a horizontal use surface.
            if (
              face.every((v) => Math.abs(v[1] - probe.point[1]) <= 1e-5) &&
              heightAt(face, probe.point, -1) !== undefined
            ) {
              sampled[i] = true;
              break;
            }
          }
        }
      }
      const checks = contacts.get(part);
      if (!checks || !floor) continue;
      for (const check of checks) {
        if (!spend()) return workExhausted;
        if (check.verified) continue;
        const end = surface.firstIndex + surface.indexCount;
        for (let first = surface.firstIndex; first < end; first += 3) {
          if (!spend()) return workExhausted;
          const [a, b, c] = triangle(batch, first, pose);
          if (floorContact(a, b, c, check, floor.height)) {
            check.verified = true;
            break;
          }
        }
      }
    }
  }
  if ([...contacts.values()].some((checks) => checks.some((check) => !check.verified)))
    return { kind: "RejectedAssignment", reason: "MissingContact" };
  // Incomplete physical bounds cannot invalidate an independent visual cut,
  // but must not be reported as a successful placement either.
  if (solidRefusal) return solidRefusal;
  // A visual miss is already known irrespective of backing. Preserve other
  // independently measured alternatives when this one lacks the solid data.
  const unobservedSamples: number[] = [];
  if (sampled)
    for (const [index, probe] of solidBySample) {
      if (sampled[index] !== true) continue;
      if (!probe.seen) unobservedSamples.push(index);
      sampled[index] = probe.seen && probe.backed && !probe.blocked;
    }
  return {
    kind: "Witness",
    bounds: { min, max },
    contacts: required.map((port) => port.id),
    ...(sampled && { sampled }),
    ...(unobservedSamples.length > 0 && { unobservedSamples }),
  };
}

/**
 * @param batch - Checked indexed geometry with packed asset-local positions.
 * @param first - Index-array offset at the start of a triangle.
 * @param pose - Asset-to-scope placement.
 * @returns The three placed vertices in their original winding.
 */
function triangle(
  batch: GeometryBatch,
  first: number,
  pose: LocalPose,
): readonly [Vec3, Vec3, Vec3] {
  const a = batch.indices[first],
    b = batch.indices[first + 1],
    c = batch.indices[first + 2];
  if (a === undefined || b === undefined || c === undefined)
    throw new Error("Incomplete emitted triangle");
  return [
    placed(batch.positions, 3 * a, pose),
    placed(batch.positions, 3 * b, pose),
    placed(batch.positions, 3 * c, pose),
  ];
}

/** @param buffer - Validated XYZ positions. @param index - Packed first component. @param pose - Placement transform. @returns Point in the planning frame. */
function placed(buffer: Float32Array, index: number, pose: LocalPose): Vec3 {
  const x = buffer[index],
    y = buffer[index + 1],
    z = buffer[index + 2];
  if (x === undefined || y === undefined || z === undefined)
    throw new Error("Expected emitted XYZ vertex");
  return applyPose([x, y, z], pose);
}

/** @param point - Position in the floor frame. @param floor - Solid horizontal floor. @returns Whether the XZ footprint includes the point. */
function withinFloor([x, , z]: Vec3, floor: FloorEvidence): boolean {
  return x >= floor.min[0] && x <= floor.max[0] && z >= floor.min[1] && z <= floor.max[1];
}

/**
 * Clip a triangle against the four vertical walls of the floor footprint.
 * Height is affine over the clipped polygon, so the minimum lies at a
 * retained or newly constructed vertex. Each wall only adds at most one
 * vertex and therefore keeps this work bounded per input triangle.
 * @param triangle - Actual frame-local triangle.
 * @param floor - Observed closed XZ support region and top height.
 * @returns Whether any of the clipped surface penetrates the floor.
 */
function overlapsFloor(triangle: readonly [Vec3, Vec3, Vec3], floor: FloorEvidence): boolean {
  const height = floor.height - contactEpsilon;
  if (triangle.every((point) => point[1] >= height)) return false;
  const walls = [
    [0, floor.min[0], 1],
    [0, floor.max[0], -1],
    [2, floor.min[1], 1],
    [2, floor.max[1], -1],
  ] as const;
  let clipped: readonly Vec3[] = triangle;
  for (const [axis, boundary, direction] of walls) {
    let previous = clipped.at(-1);
    if (previous === undefined) return false;
    const next: Vec3[] = [];
    for (const point of clipped) {
      const from = direction * (previous[axis] - boundary);
      const to = direction * (point[axis] - boundary);
      if (from < 0 !== to < 0) {
        // A strict inside/outside change ensures a nonzero denominator.
        // The interpolation retains the actual triangle's Y at the wall.
        const t = from / (from - to);
        next.push([
          previous[0] + t * (point[0] - previous[0]),
          previous[1] + t * (point[1] - previous[1]),
          previous[2] + t * (point[2] - previous[2]),
        ]);
      }
      if (to >= 0) next.push(point);
      previous = point;
    }
    clipped = next;
  }
  return clipped.some((point) => point[1] < height);
}

/**
 * Intersect the downward-facing triangle with the vertical through this
 * contact. Barycentric coordinates in XZ omit vertical triangle walls and
 * interpolate the emitted Y, retaining the original winding convention.
 * @param a - First triangle vertex in the planning frame.
 * @param b - Second triangle vertex.
 * @param c - Third triangle vertex.
 * @param check - Contact point, tolerance and semantic owner.
 * @param height - Top of the independently known floor in metres.
 * @returns Whether this triangle supplies the intended point contact.
 */
function floorContact(
  a: Vec3,
  b: Vec3,
  c: Vec3,
  { point, port }: ContactCheck,
  height: number,
): boolean {
  const y = heightAt([a, b, c], point, 1);
  return (
    y !== undefined &&
    Math.abs(y - height) <= contactEpsilon &&
    Math.abs(y - point[1]) <= port.tolerance
  );
}

/** Intersect a vertical through the sample with the projected reference triangle.
 * @param face - Placed ordered reference vertices. @param point - Shared-frame sample.
 * @param winding - Positive for a downward floor contact, negative for an upward use surface.
 * @returns Interpolated Y of the matching face at this XZ, if covered. */
function heightAt(
  [a, b, c]: readonly [Vec3, Vec3, Vec3],
  point: Vec3,
  winding: 1 | -1,
): number | undefined {
  const bx = b[0] - a[0],
    bz = b[2] - a[2],
    cx = c[0] - a[0],
    cz = c[2] - a[2];
  const det = bx * cz - bz * cx;
  // The XZ determinant is the negated Y component of AB × AC.
  // The tested support must face down toward the observed surface.
  if (det * winding <= Number.EPSILON * Math.max(Math.abs(bx * cz), Math.abs(bz * cx))) return;
  const x = point[0] - a[0],
    z = point[2] - a[2];
  const u = (x * cz - z * cx) / det,
    v = (bx * z - bz * x) / det;
  if (u < -contactEpsilon || v < -contactEpsilon || u + v > 1 + contactEpsilon) return;
  return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
}
