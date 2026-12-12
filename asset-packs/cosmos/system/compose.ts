import type { GalleryBuilder, GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { SceneBudget, placeMeshes } from "./geometry";
import { orbitGuide } from "./orbits";
import { checkGap, place } from "./placement";
import type { SpacePlacement } from "./placement";
import { prepare } from "./providers";
import { snapshotRequest } from "./request";
import type { SpaceSystemRequest } from "./request";

export interface SpaceComposition {
  readonly model: GalleryModel;
  readonly placements: readonly SpacePlacement[];
}

/**
 * Compose registered providers in one bounded worker task. Dependencies are
 * resolved before geometry and evaluated sequentially: no nested pool requests,
 * and never a full collection of high-detail source models in memory.
 * @param sources - Static geometry providers, not a pack or a World handle.
 * @param input - Typed, serializable placement recipe; SI doubles in, local floats out.
 * @returns One unpublished result. Any failed child or budget rejects the whole composition.
 */
export async function composeSpaceSystem(
  sources: readonly GalleryBuilder[],
  input: SpaceSystemRequest,
): Promise<SpaceComposition> {
  const request = snapshotRequest(input);
  const plan = place(request);
  const jobs = prepare(sources, request, plan);
  const budget = new SceneBudget();
  const meshes: GalleryMesh[] = [];
  const measured: { placement: SpacePlacement; envelopeM: number }[] = [];
  let guides = 0;
  for (const { builder, values, planned } of jobs) {
    const model = await builder.build(values);
    const measuredRadius = budget.measure(model, !planned);
    // A provider's unit sphere excludes its rings, haze and solar flares. Generic
    // injected geometry may instead elect to use its measured outer envelope.
    const primary = model.facts?.primaryRadius ?? measuredRadius;
    if (typeof primary !== "number" || !Number.isFinite(primary) || primary <= 0)
      throw new RangeError(builder.id + ": invalid primaryRadius");
    if (planned && request.minimumGapM !== undefined) {
      const p = planned.placement;
      const envelopeM = p.radiusM * Math.max(1, measuredRadius / primary);
      for (const other of measured)
        checkGap(p, other.placement, request.minimumGapM, envelopeM, other.envelopeM);
      measured.push({ placement: p, envelopeM });
    }
    meshes.push(...placeMeshes(model, primary, planned?.placement));
    const guide = planned && orbitGuide(planned, request);
    if (guide) {
      budget.measure({ meshes: [guide] }, false);
      meshes.push(guide);
      guides++;
    }
  }
  return {
    placements: plan.map((entry) => entry.placement),
    model: {
      presentation: "space",
      meshes,
      facts: {
        bodies: plan.length,
        lod: request.lod ?? "mid",
        nearBodies: jobs.filter((job) => job.planned && job.values.lod === "near").length,
        midBodies: jobs.filter((job) => job.planned && job.values.lod === "mid").length,
        farBodies: jobs.filter((job) => job.planned && job.values.lod === "far").length,
        guides,
        projection:
          request.projection === "atlas"
            ? "Atlas · distances and radii rescaled"
            : "Physical · linear SI",
        metresPerUnit: request.metresPerUnit,
        starfield: jobs.length === plan.length ? "off" : "camera-relative",
        draws: budget.draws,
        triangles: budget.triangles,
        streamBytes: budget.bytes,
      },
    },
  };
}
