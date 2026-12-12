import type { CosmosVec3 } from "../geometry";
import { keplerOrbitState, SOLAR_MASS_KG } from "../physics";
import type { SpaceBody, SpaceOrbit, SpaceSystemRequest } from "./request";

export interface SpacePlacement {
  readonly id: string;
  readonly builder: string;
  readonly parent?: string;
  /** Absolute, origin-relative and parent-relative values use SI metres, not render units. */
  readonly centerM: CosmosVec3;
  readonly relativeM: CosmosVec3;
  readonly offsetM: CosmosVec3;
  readonly radiusM: number;
  readonly displayCenter: CosmosVec3;
  readonly displayRadius: number;
  readonly rotationDeg: CosmosVec3;
}

export const zero: CosmosVec3 = Object.freeze([0, 0, 0]);
export const radians = Math.PI / 180;
function add(a: CosmosVec3, b: CosmosVec3): CosmosVec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function minus(a: CosmosVec3, b: CosmosVec3): CosmosVec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function orbitPoint(orbit: SpaceOrbit, meanDeg: number): CosmosVec3 {
  const [x, y, z] = keplerOrbitState({
    semiMajorAxisM: orbit.semiMajorAxisM,
    eccentricity: orbit.eccentricity ?? 0,
    meanAnomalyRad: meanDeg * radians,
    inclinationRad: (orbit.inclinationDeg ?? 0) * radians,
    ascendingNodeRad: (orbit.ascendingNodeDeg ?? 0) * radians,
    argumentOfPeriapsisRad: (orbit.periapsisDeg ?? 0) * radians,
    centralMassKg: orbit.centralMassKg ?? SOLAR_MASS_KG,
  }).positionM;
  // Kepler's equatorial plane is XY. This is Rx(-90°), *not* an axis
  // exchange: keeping the determinant positive preserves prograde motion.
  return [x, z, -y];
}

function overview(request: SpaceSystemRequest) {
  if (request.projection !== "atlas") return undefined;
  return (
    request.atlas ?? {
      referenceRadiusM: request.metresPerUnit,
      referenceSize: 1,
      distancePower: 0.5,
      sizePower: 0.5,
    }
  );
}

/** Compress a scalar distance, never individual axes: directions must not drift. */
function project(offset: CosmosVec3, request: SpaceSystemRequest): CosmosVec3 {
  const length = Math.hypot(...offset);
  if (!length) return zero;
  const power = overview(request)?.distancePower ?? 1;
  const factor =
    power === 1 ? 1 / request.metresPerUnit : (length / request.metresPerUnit) ** power / length;
  return [offset[0] * factor, offset[1] * factor, offset[2] * factor];
}

export interface PlannedBody {
  readonly body: SpaceBody;
  readonly placement: SpacePlacement;
  /** Parent translated to the active view, excluding any child offset. */
  readonly pivot: CosmosVec3;
}

/** Exact mode uses linear units; a chart compresses around each parent independently. */
export function projectOffset(
  pivot: CosmosVec3,
  offset: CosmosVec3,
  request: SpaceSystemRequest,
): CosmosVec3 {
  return add(pivot, project(offset, request));
}

/** Topological memoization allows forward references. Admission caps recursion at 64 bodies. */
export function place(request: SpaceSystemRequest): readonly PlannedBody[] {
  const definitions = new Map(request.bodies.map((b) => [b.id, b]));
  const finished = new Map<string, PlannedBody>();
  const building = new Set<string>();
  const origin = request.originM ?? zero;
  const chart = overview(request);
  function visit(id: string): PlannedBody {
    const existing = finished.get(id);
    if (existing) return existing;
    if (building.has(id)) throw new RangeError("Cyclic space parent: " + id);
    const body = definitions.get(id);
    if (!body) throw new RangeError("Unknown space parent: " + id);
    building.add(id);
    const parent = body.parent ? visit(body.parent).placement : undefined;
    const offset = body.atM ?? orbitPoint(body.orbit, body.orbit.meanAnomalyDeg);
    // Rebase the root in double precision *before* adding local moon/asteroid
    // offsets. Subtracting a galactic origin after summation loses that detail.
    const relative = parent ? add(parent.relativeM, offset) : minus(offset, origin);
    const center = parent ? add(parent.centerM, offset) : offset;
    const pivot = parent?.displayCenter ?? project(minus(zero, origin), request);
    const displayCenter =
      chart && (parent || body.orbit)
        ? projectOffset(pivot, offset, request)
        : project(relative, request);
    const displayRadius = chart
      ? chart.referenceSize * (body.radiusM / chart.referenceRadiusM) ** chart.sizePower
      : body.radiusM / request.metresPerUnit;
    // If a radius cannot span even a handful of float32 ticks, pretending to
    // draw it would collapse its triangles. Preserve doubles and request a rebase.
    if (
      displayRadius < 1e-25 ||
      displayRadius > 1e25 ||
      Math.hypot(...displayCenter) > 2 ** 22 * displayRadius
    )
      throw new RangeError(id + ": insufficient display precision; adjust originM, scale or atlas");
    const placement: SpacePlacement = {
      id,
      builder: body.builder,
      ...(body.parent ? { parent: body.parent } : {}),
      radiusM: body.radiusM,
      centerM: center,
      relativeM: relative,
      offsetM: offset,
      displayCenter,
      displayRadius,
      rotationDeg: body.rotationDeg ?? zero,
    };
    const result = { body, placement, pivot };
    finished.set(id, result);
    building.delete(id);
    return result;
  }
  // Also fixes the order of transparent draws and derived facts across replays.
  const plan = [...definitions.keys()].sort().map(visit);
  if (request.minimumGapM !== undefined) {
    for (const [i, a] of plan.entries()) {
      for (let j = 0; j < i; j++) {
        const b = plan[j];
        if (b) checkGap(a.placement, b.placement, request.minimumGapM);
      }
    }
  }
  return plan;
}

/** Conservative radial envelope, not a rigid-body or triangle contact solver. */
export function checkGap(
  a: SpacePlacement,
  b: SpacePlacement,
  gap: number,
  radiusA = a.radiusM,
  radiusB = b.radiusM,
): void {
  const distance = Math.hypot(...minus(a.relativeM, b.relativeM));
  if (distance < radiusA + radiusB + gap)
    throw new RangeError(a.id + " and " + b.id + " violate minimumGapM");
}
