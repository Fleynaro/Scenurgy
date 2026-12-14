import { applyPose, composePoses, rotateVector, validateLocalPose } from "@scenurgy/asset-sdk";
import type { AssetBounds, LocalPose } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { captureTriangles, opticalTriangle } from "./geometry";
import type { OpticalTriangle, StaticOpticalInstance } from "./geometry";
import { buildPatchIndex } from "./patch-index";
import { createPatchOpticalRays, sameOpticalStamp } from "./static-rays";
import type { OpticalProfile, OpticalRay, OpticalRayResult, OpticalStamp } from "./static-rays";

/** Detached render geometry with the installed authoritative mechanism ownership.
 * The resolver must not read a preview/export manifest supplied by a ray caller. */
export interface MechanismOpticalInstance extends StaticOpticalInstance {
  readonly mechanisms?: MechanismManifest;
}

/** A whole sampled projection: exactly one pose for every controlled part per
 * owner, derived from World state in the same frame/tick as the coverage grant. */
export interface OpticalMechanismSample {
  readonly stamp: OpticalStamp;
  readonly instances: readonly {
    readonly id: DurableId;
    readonly poses: readonly MechanismPose[];
  }[];
}

function invert({ position: [x, y, z], rotation: [a, b, c, w] }: LocalPose): LocalPose {
  const rotation = [-a, -b, -c, w] as const;
  return { position: rotateVector([-x, -y, -z], rotation), rotation };
}

function add([x, y, z]: Vec3, [a, b, c]: Vec3): Vec3 {
  return [x + a, y + b, z + c];
}

interface Part {
  readonly rest: LocalPose;
  readonly inverse: LocalPose;
  readonly triangles: OpticalTriangle[];
}

const stale = { kind: "Unknown", reason: "StaleSnapshot" } as const;
const unsupported = { kind: "Unknown", reason: "UnsupportedOptics" } as const;
const movingBudget = 12_000;
/**
 * Check/compile exact geometry once. Moving leaf surfaces are *excluded* from
 * the permanent index. Each on-demand sample builds only a bounded moving
 * overlay (not a rebuild of the asset or a per-render-frame operation). Both
 * indexes use the same ordinary optical tracer and aggregate ray limits.
 *
 * An absent, stale, incomplete or unsupported pose never publishes a query
 * which could claim a closed aperture is clear. The supplied live stamp is
 * checked again on every ray, so retaining an old closure cannot reveal a hit.
 */
export function prepareMechanismOptics(instances: readonly MechanismOpticalInstance[]) {
  const triangles = captureTriangles(instances);
  const moving = new Map<DurableId, Map<string, Part>>();
  for (const source of instances) {
    if (!source.mechanisms) continue;
    validateMechanismManifest(
      source.mechanisms,
      new Set(source.prepared.construction.parts.map((part) => part.id)),
    );
    const parts = new Map<string, Part>();
    const rest = structuredClone(source.pose);
    const inverse = invert(rest);
    for (const control of source.mechanisms.controls)
      for (const { part } of control.outputs) parts.set(part, { rest, inverse, triangles: [] });
    if (parts.size) moving.set(source.id, parts);
  }
  const staticTriangles: OpticalTriangle[] = [];
  let dynamicCount = 0;
  for (const triangle of triangles) {
    const part = moving.get(triangle.face.instance)?.get(triangle.face.part);
    if (!part) staticTriangles.push(triangle);
    else {
      if (++dynamicCount > movingBudget) throw new RangeError("Moving optical triangle budget");
      part.triangles.push(triangle);
    }
  }
  for (const parts of moving.values())
    for (const part of parts.values())
      if (part.triangles.length === 0) throw new RangeError("Missing controlled optical surface");
  const fixedIndex = buildPatchIndex(staticTriangles);

  return {
    capture(
      sample: OpticalMechanismSample,
      covered: readonly AssetBounds[],
      current: () => OpticalStamp | undefined,
      profile?: OpticalProfile,
    ): (query: OpticalRay) => OpticalRayResult {
      const pinned = { ...sample.stamp };
      if (!sameOpticalStamp(pinned, current())) return () => stale;
      const unavailable = (query: OpticalRay) =>
        sameOpticalStamp(pinned, query.expected) && sameOpticalStamp(pinned, current())
          ? unsupported
          : stale;
      if (sample.instances.length !== moving.size) return unavailable;
      const seen = new Set<DurableId>();
      const dynamic: OpticalTriangle[] = [];
      for (const row of sample.instances) {
        const owned = moving.get(row.id);
        if (!owned || seen.has(row.id) || row.poses.length !== owned.size) return unavailable;
        seen.add(row.id);
        const sampled = new Set<string>();
        for (const pose of row.poses) {
          const part = owned.get(pose.part);
          // Non-rigid affine optics intentionally fail closed in this first adapter.
          if (!part || sampled.has(pose.part) || pose.linear !== undefined) return unavailable;
          sampled.add(pose.part);
          const local = { position: pose.translation, rotation: pose.rotation };
          validateLocalPose(local, "/optics/moving/pose");
          const transform = composePoses(part.rest, composePoses(local, part.inverse));
          for (const face of part.triangles)
            dynamic.push(
              opticalTriangle(
                applyPose(face.a, transform),
                applyPose(add(face.a, face.ab), transform),
                applyPose(add(face.a, face.ac), transform),
                face.face,
                face.source,
                face.response,
              ),
            );
        }
      }
      const motionIndex = buildPatchIndex(dynamic);
      const roots = [fixedIndex, motionIndex].filter((root) => root !== undefined);
      const ray = createPatchOpticalRays(pinned, covered, () => roots, profile);
      return (query) => (sameOpticalStamp(pinned, current()) ? ray(query) : stale);
    },
  };
}
