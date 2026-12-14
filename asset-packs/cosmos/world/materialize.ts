import { sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  GalleryModel,
  GalleryValues,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, parseLocalId } from "@scenurgy/contracts";
import type { GenerationIR, GenerationDraft, Vec3 } from "@scenurgy/contracts";
import type { WorldHead } from "@scenurgy/world";
import { worldsGallery } from "../worlds";
import { starlightGallery } from "../starlight";
import { deepSkyGallery } from "../deep-sky";
import { SceneBudget } from "../system/geometry";
import { checkGap, place } from "../system/placement";
import { prepare } from "../system/providers";
import { layoutLimits } from "../system/request";
import type { SpaceLayout } from "../system/request";
import { cosmosEdition, cosmosIds, cosmosScope, cosmosWorld } from "./catalog";
import { cosmosPresentation } from "./input";
import { bodyPose, inspectBody, passive, still } from "./body";
import type { CosmosMeasurement } from "./body";

export type CosmosAddress = Pick<
  WorldHead,
  "world" | "timeline" | "catalog" | "seed" | "revision" | "writerEpoch" | "nextSequence"
>;
/** Data only. The writer never calls it; recovery verifies its outputs against installed birth evidence. */
export type CosmosMaterializer = (
  provider: string,
  values: GalleryValues,
  signal: AbortSignal,
) => GalleryModel | Promise<GalleryModel>;
const sources = [...worldsGallery, ...starlightGallery, ...deepSkyGallery];

/** Retain the reviewed normalized request in existing public wire grammar. An archive
 * verifier can check it through the read-only Gateway without issuing another command. */
function retain(ir: GenerationIR, layout: SpaceLayout) {
  const role = ir.entities[0],
    constraint = ir.constraints[0];
  if (!role || !constraint) throw new TypeError("Missing astronomical command roots");
  const command: GenerationDraft = {
    schemaVersion: 1,
    op: ir.op,
    world: ir.world,
    timeline: ir.timeline,
    commandId: ir.commandId,
    catalog: ir.catalog,
    ...(ir.seed === undefined ? {} : { seed: ir.seed }),
    expectedRevision: 0,
    context: ir.context,
    scope: { ...ir.scope, unit: "m" },
    commit: ir.commit,
    entities: [{ id: role.id, type: role.type, reuse: "new" }],
    constraints: [
      {
        id: constraint.id,
        op: cosmosIds.operation,
        strength: "hard",
        args: [{ ref: role.id }, canonicalJson(layout, layoutLimits)],
      },
    ],
  };
  return canonicalJson(command);
}

/** The aggregate owns exact double-precision part poses. Its geometry and optical
 * scopes are the verified body-local assets, not a synthetic global float mesh. */
function assembly(
  parts: AssetPart[],
  measurements: CosmosMeasurement[],
  origin: Vec3,
): AssetConstruction {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let triangles = 0,
    bytes = 0;
  for (const [i, m] of measurements.entries()) {
    const p = parts[i]?.pose.position;
    if (!p) throw new RangeError("Missing astronomical placement");
    const radius = Math.max(m.primaryRadiusM, m.outerRadiusM);
    for (const k of [0, 1, 2] as const) {
      min[k] = Math.min(min[k], p[k] - radius);
      max[k] = Math.max(max[k], p[k] + radius);
      // Test the remaining distance to the authorised face. This also detects a
      // small body centred exactly on a face when (centre+radius) rounds to centre.
      const absolute = origin[k] + p[k];
      if (
        !Number.isFinite(absolute) ||
        absolute - cosmosScope.min[k] < radius ||
        cosmosScope.max[k] - absolute < radius
      )
        throw new RangeError("Body exceeds installed astronomical frame");
    }
    triangles += m.triangles;
    bytes += m.bytes;
  }
  if (
    !measurements.length ||
    measurements.length !== parts.length ||
    triangles > cosmosEdition.maxTriangles ||
    bytes > cosmosEdition.maxBytes
  )
    throw new RangeError("Invalid celestial assembly budget");
  return {
    ...passive,
    bounds: { min, max },
    accuracy: "conservative",
    parts,
    slots: [],
    lods: [
      {
        level: 0,
        deviation: 0,
        maxTriangles: triangles,
        maxBytes: bytes,
        exactParts: parts.map((p) => p.id),
        ports: [],
      },
    ],
  };
}

function captureAddress(head: CosmosAddress): CosmosAddress {
  const { world, timeline, catalog, seed, revision, writerEpoch, nextSequence } = head;
  return { world, timeline, catalog, seed, revision, writerEpoch, nextSequence };
}

/** @param head - Exact publication base or reconstructed immutable birth address.
 * @param ir - Admitted original intent. @param authored - Strictly decoded hard operand.
 * @param signal - Cancellation deadline. @param worker - Optional proposal-only port.
 * @returns Measured, unpublished body evidence and binding under this installation. */
export async function measureCosmos(
  head: CosmosAddress,
  ir: GenerationIR,
  authored: SpaceLayout,
  signal: AbortSignal,
  worker?: CosmosMaterializer,
) {
  signal.throwIfAborted();
  const { catalog, packageDigest } = await cosmosWorld();
  if (
    head.catalog !== catalog ||
    head.revision !== 0 ||
    ir.effectiveSeed !== head.seed ||
    ir.world !== head.world ||
    ir.timeline !== head.timeline ||
    ir.catalog !== catalog
  )
    throw new RangeError("Foreign cosmological address");
  const source = retain(ir, authored);
  // WorldSeed is a decimal identity, not a JS number. Hash the whole spelling;
  // do not truncate the low 32 bits of a 128-bit integer via Number().
  const seed =
    authored.seed ??
    Number.parseInt((await canonicalHash([cosmosEdition.version, head.seed])).slice(0, 8), 16);
  const layout = { ...authored, seed };
  const view = cosmosPresentation(layout);
  const request = {
    ...layout,
    projection: layout.atlas ? ("atlas" as const) : ("physical" as const),
    lod: view.lod === "near" ? ("near" as const) : ("mid" as const),
    starfield: true,
  };
  const plan = place(request);
  const jobs = prepare(sources, request, plan);
  const budget = new SceneBudget(),
    parts: AssetPart[] = [],
    measurements: CosmosMeasurement[] = [];
  const positions = [];
  for (const { builder, planned, values } of jobs) {
    // Background gets ordinary field admission above, never a physical shape.
    if (!planned) continue;
    signal.throwIfAborted();
    const p = planned.placement;
    const controls = { ...values, lod: cosmosEdition.referenceSampling };
    const fingerprint = await canonicalHash([packageDigest, builder.id, controls]);
    const model = worker
      ? await worker(builder.id, structuredClone(controls), signal)
      : await builder.build(controls);
    signal.throwIfAborted();
    budget.measure(model, false);
    const m = await inspectBody(p.id, p.radiusM, model, fingerprint, signal);
    if (layout.minimumGapM !== undefined)
      for (const [j, other] of measurements.entries()) {
        const q = plan[j]?.placement;
        if (!q) throw new RangeError("Inconsistent body graph");
        checkGap(
          p,
          q,
          layout.minimumGapM,
          Math.max(p.radiusM, m.outerRadiusM),
          Math.max(q.radiusM, other.outerRadiusM),
        );
      }
    measurements.push(m);
    parts.push({
      id: parseLocalId(p.id, "body"),
      type: cosmosIds.body,
      pose: bodyPose(p.relativeM, p.rotationDeg),
    });
    positions.push({
      id: p.id,
      builder: p.builder,
      centerM: p.centerM,
      relativeM: p.relativeM,
      offsetM: p.offsetM,
      radiusM: p.radiusM,
      ...(p.parent ? { parent: p.parent } : {}),
      controls: fingerprint,
    });
  }
  const pose: LocalPose = { ...still, position: layout.originM ?? still.position };
  const construction = assembly(parts, measurements, pose.position);
  const dependencyFingerprint = await canonicalHash({
    edition: cosmosEdition,
    packageDigest,
    seed,
    positions,
    measurements,
  });
  const address = captureAddress(head);
  const witness = await canonicalHash([
    cosmosEdition.version,
    address,
    dependencyFingerprint,
    pose,
    construction,
    await canonicalHash(ir),
  ]);
  const recipe = await sealAssetRecipe({
    provider: cosmosIds.provider,
    outputType: cosmosIds.type,
    recipeVersion: 1,
    packageDigest,
    catalog,
    dependencyFingerprint,
    construction,
    source,
    worldSeed: head.seed,
    layout,
    positions,
    measurements,
    witness,
  });
  validatePreparedAsset(recipe);
  signal.throwIfAborted();
  return {
    witness,
    layout,
    measurements,
    placements: plan.map((b) => b.placement),
    binding: {
      schemaVersion: 1 as const,
      owner: cosmosIds.owner,
      frame: cosmosIds.frame,
      pose,
      recipe,
    },
  };
}
export type MeasuredCosmos = Awaited<ReturnType<typeof measureCosmos>>;
