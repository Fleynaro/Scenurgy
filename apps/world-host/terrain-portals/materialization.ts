import { sealAssetRecipe, validateBuiltAsset, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { AssetConstruction, LocalPose } from "@scenurgy/asset-sdk";
import { canonicalHash, freezeData, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Vec2 } from "@scenurgy/contracts";
import { sealMeshLayer } from "@scenurgy/generation";
import { SubtractiveVolumeBuilder, verifyTerrainPortal } from "@scenurgy/nature-pack";
import type {
  SubtractiveVolume,
  VolumeBuild,
  VolumeOptions,
  VolumeSurface,
} from "@scenurgy/nature-pack";
import type { WorldHead } from "@scenurgy/world";
import { readSteppedGround } from "../reference-surveys/stepped-ground";
import { installedTerrainPortals, intentVersion, portalIds, portalScope } from "./catalog";
import { placePassage } from "./placement";
import type { PortalDemand } from "./request";

/** Read-only coordinates bound into the evidence digest. Recovery reconstructs only these
 * fields from the original publication: it must never synthesize a writable ancestor head. */
export type PortalEvidenceAddress = Pick<
  WorldHead,
  "world" | "timeline" | "catalog" | "revision" | "seed"
>;

const pose: LocalPose = freezeData({ position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const);
const root = parseLocalId("section", ""),
  provider = new SubtractiveVolumeBuilder();
/** Detached worker port; even a physically plausible output remains provisional until F11. */
export type PortalMaterializer = (
  grant: SubtractiveVolume,
  options: VolumeOptions,
) => VolumeBuild | Promise<VolumeBuild>;

/** @param input - A shape already checked synchronously against absolute per-stream work limits.
 * @returns Only the verified, bounded public fields, copied before the first asynchronous hash so
 * scheduler-owned arrays or unrelated, unbounded return fields cannot enter a durable recipe. */
function capture(input: VolumeSurface): VolumeSurface {
  const g = input.geometry,
    c = input.collision;
  if (g.mapping.kind !== "triplanar") throw Error("Unexpected verified volume mapping");
  return {
    frame: input.frame,
    sourcePin: input.sourcePin,
    version: input.version,
    geometry: {
      id: g.id,
      mapping: { kind: "triplanar", metresPerUnit: g.mapping.metresPerUnit },
      surfaces: g.surfaces.map(({ slot, firstIndex, indexCount }) => ({
        slot,
        firstIndex,
        indexCount,
      })),
      positions: g.positions.slice(),
      normals: g.normals.slice(),
      indices: g.indices.slice(),
    },
    collision: { positions: c.positions.slice(), indices: c.indices.slice() },
  };
}
/** @param head - Exact World snapshot giving seed, catalog and lineage. @param demand - Normalized
 * public hard requirement. @param options - Scoped instrumentation/cancellation.
 * @param worker - Optional provisional materializer; the F11 writer and recovery never receive it.
 * @returns One supported concrete proposal and fully pinned durable recipe, or a bounded refusal. */
export async function measurePortal(
  head: PortalEvidenceAddress,
  demand: PortalDemand,
  options: VolumeOptions,
  worker?: PortalMaterializer,
) {
  options.signal?.throwIfAborted();
  const installation = await installedTerrainPortals(),
    land = await readSteppedGround(head.seed);
  const fit = await placePassage(land, demand);
  if (fit.kind !== "Placed") return fit;
  const detached = worker
    ? await worker(structuredClone(fit.grant), options)
    : provider.build(fit.grant, options);
  if (detached.kind !== "Built") return detached;
  const metrics = verifyTerrainPortal(fit.grant, fit.passage, detached.mesh, options);
  if (metrics.kind !== "Verified") return metrics;
  // Reconstruct the directed support path from the frame, measured gate, width and occupied
  // strip, not the external shape. The logical operation compares these measured endpoints
  // with the original input; a valid hole on a neighboring axis must never satisfy this role.
  const physical = fit.passage,
    t = physical.axis === "x" ? 2 : 0,
    step = fit.grant.cellMm;
  const centre =
    (fit.grant.originMm[t] + physical.acrossMin * step + metrics.clearWidthMm / 2) / 1000;
  const start = (metrics.portalPlaneMm - physical.direction * physical.outsideCells * step) / 1000;
  const finish = start + (physical.direction * metrics.lengthMm) / 1000;
  const point = (v: number): Vec2 => (physical.axis === "x" ? [v, centre] : [centre, v]);
  const actualPath = { kind: "path" as const, vertices: [point(start), point(finish)] };
  const mesh = capture(detached.mesh),
    sealed = await sealMeshLayer(mesh);
  const contact = await canonicalHash(sealed.collision),
    boundary = await canonicalHash(sealed);
  // All three dimensions describe the whole owned rock section, not just the walkable hole.
  const construction: AssetConstruction = {
    schemaVersion: 1,
    bounds: { min: portalScope.min, max: portalScope.max },
    accuracy: "conservative",
    parts: [{ id: root, type: portalIds.type, pose }],
    slots: [
      {
        id: parseLocalId("rock", ""),
        part: root,
        substance: parseSymbol("rock:stone", ""),
        appearance: parseSymbol("rock:neutralStone", ""),
        optical: { kind: "opaque" },
      },
    ],
    attachments: [],
    supports: [],
    colliders: [
      {
        id: parseLocalId("rock-contact", ""),
        part: root,
        response: "solid",
        pose,
        shape: { kind: "mesh", digest: contact },
      },
    ],
    body: { kind: "static" },
    fracture: { kind: "none", reason: parseSymbol("rock:staticSurvey", "") },
    lods: [
      {
        level: 0,
        deviation: 0,
        maxTriangles: metrics.boundaryFaces * 2,
        maxBytes:
          mesh.geometry.positions.byteLength +
          mesh.geometry.normals.byteLength +
          mesh.geometry.indices.byteLength,
        exactParts: [root],
        ports: [],
      },
    ],
  };
  const recipe = await sealAssetRecipe({
    provider: portalIds.provider,
    recipeVersion: 1,
    packageDigest: installation.packageDigest,
    catalog: head.catalog,
    dependencyFingerprint: fit.grant.sourcePin,
    construction,
    placement: demand,
    actualPath,
    metrics,
    boundary,
  });
  const accepted = validatePreparedAsset(recipe);
  validateBuiltAsset(accepted, {
    schemaVersion: 1,
    recipe: recipe.digest,
    level: 0,
    geometry: [mesh.geometry],
  });
  // A geometry digest alone cannot transfer a reservation between Worlds or writer revisions.
  const witness = await canonicalHash([
    intentVersion,
    {
      world: head.world,
      timeline: head.timeline,
      baseRevision: head.revision,
      seed: head.seed,
      catalog: head.catalog,
      scope: portalScope,
    },
    land.sourcePin,
    fit.passage,
    recipe.digest,
    boundary,
  ]);
  options.signal?.throwIfAborted();
  return {
    kind: "Measured" as const,
    witness,
    mesh,
    metrics,
    actualPath,
    passage: fit.passage,
    placement: demand,
    binding: {
      schemaVersion: 1 as const,
      owner: portalIds.owner,
      frame: portalScope.frame,
      pose,
      recipe,
    },
  };
}
export type MeasuredPortal = Extract<
  Awaited<ReturnType<typeof measurePortal>>,
  { kind: "Measured" }
>;
