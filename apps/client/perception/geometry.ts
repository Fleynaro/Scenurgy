import { applyPose, validateBuiltAsset, validateLocalPose } from "@scenurgy/asset-sdk";
import type {
  AssetBounds,
  BuiltAsset,
  LocalPose,
  OpticalSurface,
  PreparedAsset,
} from "@scenurgy/asset-sdk";
import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId, LocalId, Vec3 } from "@scenurgy/contracts";
import { countOpticalWork } from "./work";

/** A sealed static materialization in the common frame; an interface is instance-local, not a material name. */
export interface StaticOpticalInstance {
  readonly id: DurableId;
  readonly pose: LocalPose;
  readonly prepared: PreparedAsset;
  readonly built: BuiltAsset;
  /** Explicit thin-sheet convention. Unlisted transmissive slots are not assumed to be panes. */
  readonly thinSheets: readonly LocalId[];
}

/** Privileged exact surface identity. This is neither an actor-facing handle nor recognition evidence. */
export interface OpticalAttribution {
  readonly instance: DurableId;
  readonly part: LocalId;
  readonly slot: LocalId;
}

/** Exact indexed origin, private to the worker/host evidence boundary. */
export type OpticalFacet = readonly [
  instance: number,
  batch: number,
  range: number,
  firstIndex: number,
];

/** Two-sided actual triangle projected from the validated index buffers, not collider geometry. */
export interface OpticalTriangle {
  readonly source: OpticalFacet;
  readonly a: Vec3;
  readonly ab: Vec3;
  readonly ac: Vec3;
  readonly normal: Vec3;
  readonly bounds: AssetBounds;
  readonly face: OpticalAttribution;
  readonly response: OpticalSurface | { readonly kind: "unsupported" };
}

/** @param a - First position or vector. @param b - Second. @returns Difference in the shared frame. */
export function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
/** @param a - First vector. @param b - Second. @returns Scalar inner product. */
export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
/** @param a - First vector. @param b - Second. @returns Right-handed cross product. */
export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** @param p - Common-frame XYZ in metres; large Worlds first select a floating origin.
 * @returns Whether the point fits this bounded reference backend's precision envelope. */
export function validPoint(p: readonly number[]): boolean {
  return p.length === 3 && p.every((n) => Number.isFinite(n) && Math.abs(n) <= 100000);
}

/** @param a - First vertex. @param b - Second. @param c - Third. @returns Exact axis-aligned triangle bounds. */
function triangleBounds(a: Vec3, b: Vec3, c: Vec3): AssetBounds {
  return {
    min: [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])],
    max: [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])],
  };
}

/** @param a - First transformed indexed vertex. @param b - Second. @param c - Third.
 * @param face - Slot's independently held identity. @param source - Exact original index location.
 * @param response - Slot optical mode, not a render shader guess.
 * @returns One nondegenerate optical triangle in the shared frame. */
export function opticalTriangle(
  a: Vec3,
  b: Vec3,
  c: Vec3,
  face: OpticalAttribution,
  source: OpticalFacet,
  response: OpticalTriangle["response"],
): OpticalTriangle {
  if (!validPoint(a) || !validPoint(b) || !validPoint(c))
    throw new RangeError("Optical geometry outside reference frame precision");
  const ab = subtract(b, a),
    ac = subtract(c, a),
    n = cross(ab, ac);
  const length = Math.hypot(...n);
  if (!(length > 0)) throw new RangeError("Triangle lost precision in optical frame");
  return {
    a,
    ab,
    ac,
    normal: [n[0] / length, n[1] / length, n[2] / length],
    bounds: triangleBounds(a, b, c),
    face,
    source,
    response,
  };
}

/** @param first - The reference plane of the exact slot. @param tri - Another indexed face.
 * @returns Whether this face lies on the same verified thin plane. */
export function sharesOpticalPlane(first: OpticalTriangle, tri: OpticalTriangle): boolean {
  return (
    Math.abs(dot(first.normal, subtract(tri.a, first.a))) <= 1e-10 &&
    Math.abs(dot(first.normal, tri.ab)) <= 1e-10 &&
    Math.abs(dot(first.normal, tri.ac)) <= 1e-10
  );
}

/**
 * Compile and detach a *bounded* reference snapshot. SDK verifies recipe/level,
 * ranges, vertex data, alignment and part ownership before any visibility data
 * can be used. Positions in BuiltAsset are already asset-local (not part-local).
 * @param instances - Exact static materializations in one sampled frame.
 * @returns Private immutable triangle projection; malformed input fails snapshot construction.
 */
export function captureTriangles(
  instances: readonly StaticOpticalInstance[],
): readonly OpticalTriangle[] {
  countOpticalWork("capture");
  if (instances.length > 256) throw new RangeError("Optical instance budget");
  const seen = new Set<DurableId>(),
    all: OpticalTriangle[] = [];
  let bytes = 32 * 1024 * 1024;
  for (const [instanceIndex, instance] of instances.entries()) {
    parseDurableId(instance.id, "/optics/instance");
    validateLocalPose(instance.pose, "/optics/pose");
    if (seen.has(instance.id) || instance.thinSheets.length > 1024)
      throw new RangeError("Duplicate optical instance or too many thin-sheet bindings");
    seen.add(instance.id);
    const { prepared, built } = instance;
    const report = validateBuiltAsset(prepared, built, {
      maxTriangles: 50000 - all.length,
      maxBytes: bytes,
      maxRecords: 2048,
    });
    bytes -= report.bytes;
    if (built.level !== 0 || prepared.construction.lods[0]?.deviation !== 0)
      throw new RangeError("Optics requires exact reference LOD");
    const slots = new Map(prepared.construction.slots.map((slot) => [slot.id, slot]));
    const declared = new Set(instance.thinSheets);
    if (
      declared.size !== instance.thinSheets.length ||
      [...declared].some((id) => slots.get(id)?.optical.kind !== "transmissive")
    )
      throw new RangeError("Invalid thin-sheet convention");
    const groups = new Map<LocalId, OpticalTriangle[]>();
    for (const [batchIndex, batch] of built.geometry.entries()) {
      const vertex = (index: number): Vec3 => {
        const at = batch.indices[index];
        if (at === undefined) throw new Error("Validated optical triangle lost an index");
        const x = batch.positions[3 * at],
          y = batch.positions[3 * at + 1],
          z = batch.positions[3 * at + 2];
        if (x === undefined || y === undefined || z === undefined)
          throw new Error("Missing validated optical vertex");
        return applyPose([x, y, z], instance.pose);
      };
      for (const [rangeIndex, range] of batch.surfaces.entries()) {
        const slot = slots.get(range.slot);
        if (slot === undefined) throw new Error("Missing validated optical slot");
        const rows = groups.get(slot.id) ?? [];
        if (!groups.has(slot.id)) groups.set(slot.id, rows);
        const face = Object.freeze({ instance: instance.id, part: slot.part, slot: slot.id });
        for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
          rows.push(
            opticalTriangle(
              vertex(i),
              vertex(i + 1),
              vertex(i + 2),
              face,
              [instanceIndex, batchIndex, rangeIndex, i],
              { ...slot.optical },
            ),
          );
        }
      }
    }
    for (const [id, rows] of groups) {
      const first = rows[0];
      if (first === undefined) continue;
      // The current SDK does not describe volumes or paired entry/exit panels.
      // A tagged thin sheet must actually occupy one plane; otherwise a hit is
      // unresolved, not attenuation guessed once per material or once per face.
      const certified =
        first.response.kind !== "transmissive" ||
        (declared.has(id) && rows.every((row) => sharesOpticalPlane(first, row)));
      for (const row of rows)
        all.push(certified ? row : { ...row, response: { kind: "unsupported" } });
    }
  }
  return all;
}
