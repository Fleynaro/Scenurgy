import {
  applyPose,
  canonicalAssetRecipe,
  composePoses,
  rotateVector,
  validateBuiltAsset,
  validateLocalPose,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  AssetBounds,
  BuiltAsset,
  FloorEvidence,
  LocalPose,
  PreparedAsset,
} from "@scenurgy/asset-sdk";
import { canonicalJson, freezeData } from "@scenurgy/contracts";
import type { DurableId, LocalId, QualifiedSymbol, Vec2 } from "@scenurgy/contracts";
import type { AssetBinding, WorldMechanismAddress } from "@scenurgy/world";
import { measureStaticPlacement } from "../spatial/static-placement";
import { coversSeat } from "./sheet";

/** Installed by the owning builder. The consumer never guesses from a part name,
 * user caption or a generic datum. Dimensions describe the required bearing patch. */
export interface RestContract {
  readonly contract: QualifiedSymbol;
  readonly version: number;
  readonly posture: "seated" | "recumbent";
  readonly patch: Vec2;
}

/** Prepared data reopened by the installed provider and all native tiers.
 * Floor and scope are trusted observations, not claims made by the actor. */
export interface RestReference {
  readonly prepared: PreparedAsset;
  readonly levels: readonly BuiltAsset[];
  readonly floor: FloorEvidence;
  readonly scope: AssetBounds;
}

/** Physical contact only. No permission, actor fit, reservation or route is implied. */
export interface RestPort extends RestContract {
  readonly address: WorldMechanismAddress;
  readonly recipe: string;
  readonly frame: DurableId;
  readonly part: LocalId;
  /** Contact in the exact part frame, asset frame and placement frame respectively. */
  readonly local: LocalPose;
  readonly asset: LocalPose;
  readonly placed: LocalPose;
}

/**
 * Verify a fixed, upright support on a prepared World owner. The full path
 * identifies the contributing child, including padding above a frame. Only
 * the outer binding may yaw. Moving or skinned stock needs a pose-aware
 * edition, so an unposed rest mesh is deliberately insufficient there.
 * Run once on admission/cold reconstruction, never on a motion tick.
 */
export function resolveRestPort(
  binding: AssetBinding,
  address: WorldMechanismAddress,
  contract: RestContract,
  { prepared, levels, floor, scope }: RestReference,
  signal: AbortSignal,
): RestPort | undefined {
  signal.throwIfAborted();
  if (
    address.owner !== binding.owner ||
    floor.frame !== binding.frame ||
    canonicalAssetRecipe(binding.recipe) !== canonicalAssetRecipe(prepared) ||
    "mechanisms" in prepared ||
    !contract.patch.every((n) => n > 0 && n <= 3)
  )
    return;
  validateLocalPose(binding.pose, "/rest/binding");
  const { construction } = validatePreparedAsset(prepared);
  const port = construction.attachments.find((p) => p.id === address.controlId);
  if (
    !port?.required ||
    port.contract !== contract.contract ||
    port.version !== contract.version ||
    levels.length !== construction.lods.length ||
    !levels.length ||
    levels.length > 8
  )
    return;
  const parts = new Map(construction.parts.map((p) => [p.id, p]));
  const path: LocalId[] = [];
  let asset = port.pose,
    key: LocalId | undefined = port.part;
  while (key !== undefined) {
    const part = parts.get(key);
    if (!part || path.length >= 32) return;
    path.push(part.id);
    asset = composePoses(part.pose, asset);
    key = part.parent;
  }
  if (
    canonicalJson(path.reverse()) !== canonicalJson(address.occurrencePath) ||
    asset.rotation.slice(0, 3).some((q) => q !== 0) ||
    rotateVector([0, 1, 0], binding.pose.rotation)[1] < 1 - 1e-10
  )
    return;
  const placed = composePoses(binding.pose, asset);
  const [width, depth] = contract.patch;
  const probes = [-0.5, 0, 0.5].flatMap((i) =>
    [-0.5, 0, 0.5].map((j) => ({
      part: port.part,
      point: applyPose([width * i, 0, depth * j], placed),
      solidTop: true as const,
    })),
  );
  for (const [i, built] of levels.entries()) {
    signal.throwIfAborted();
    const lod = construction.lods[i];
    if (
      built.level !== i ||
      built.rig ||
      !lod?.exactParts.includes(port.part) ||
      !lod.ports.includes(port.id)
    )
      return;
    if (i === 0) {
      const check = measureStaticPlacement(
        prepared,
        built,
        { pose: binding.pose, frame: binding.frame, scope, floor, samples: probes },
        { signal },
      );
      if (
        check.kind !== "Witness" ||
        check.sampled?.length !== probes.length ||
        !check.sampled.every(Boolean) ||
        check.unobservedSamples?.length
      )
        return;
    } else validateBuiltAsset(prepared, built);
    if (!coversSeat(construction, built, port.part, asset.position, contract.patch)) return;
  }
  return freezeData(
    structuredClone({
      ...contract,
      address,
      recipe: prepared.digest,
      frame: binding.frame,
      part: port.part,
      local: port.pose,
      asset,
      placed,
    }),
  );
}
