import { ContractFault, freezeData, parseDurableId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, QualifiedSymbol, Vec2, Vec3 } from "@scenurgy/contracts";
import { checkPose } from "./check-values";
import type { LocalPose } from "./construction";
import type { ProviderRead } from "./provider";

/** Immutable horizontal support whose full XZ footprint is known in one authorized frame. */
export interface FloorEvidence {
  /** Frame shared with the placement and its enclosing room. */
  readonly frame: DurableId;
  /** Floor top in metres along positive Y. */
  readonly height: number;
  /** Inclusive lower XZ corner in metres. */
  readonly min: Vec2;
  /** Inclusive upper XZ corner in metres. */
  readonly max: Vec2;
}

/**
 * An exact whole-room floor observation already owned by a static host.
 * A provider declares this in its pinned manifest, then may request it with
 * the query below. Coverage never implies local triangle contacts or load capacity.
 */
export const staticFloorSupportQuery = Object.freeze({
  contract: parseSymbol("layout:floorSupport.v1", ""),
  key: "support",
  request: null,
});

/** Only the issuer can select the source and the bounds. A receiver cannot enumerate other owners. */
export const placedFloorSupportQuery = Object.freeze({
  contract: parseSymbol("layout:placedFloorSupport.v1", ""),
  key: "support",
  request: null,
});

/** Exact retained native owner and the particular bearing surface it donates. */
export type PlacedFloorSource = {
  /** Existing World entity, not a request-local role or renderer ID. */
  readonly owner: DurableId;
  /** Physical frame of the immutable owner's posed points. */
  readonly frame: DurableId;
  /** Original rigid binding pose in that frame. */
  readonly pose: Readonly<LocalPose>;
  /** Exact operation that authored the independently checked geometry. */
  readonly provider: QualifiedSymbol;
  /** Full installed artifact digest for the provider, not a semver match. */
  readonly packageDigest: string;
  /** Original provider recipe decoder version. */
  readonly recipeVersion: number;
  /** Full recipe digest, including its native controls and retained dependencies. */
  readonly recipeDigest: string;
  /** One exact part/slot name, attributed to this owner in both native tiers. */
  readonly surface: string;
};

/** One immutable observation of native support; does not assert clearance, load or mutation rights. */
export type PlacedFloorEvidence = {
  /** The pinned owner that bears this precise window. */
  readonly source: PlacedFloorSource;
  /** Native elevation and the supported subrectangle in shared frame metres. */
  readonly floor: Readonly<FloorEvidence>;
};

/** @param value - Unknown immutable wire object. @param access - Exact expected fields.
 * @returns Record with no extra keys, or undefined if the read is malformed. */
function record(value: unknown, access: readonly string[]): Record<string, unknown> | undefined {
  if (
    typeof value !== "object" ||
    value === null ||
    Object.keys(value).length !== access.length ||
    !access.every((key) => Object.hasOwn(value, key))
  )
    return;
  return value as Record<string, unknown>;
}

/** @param value - Untrusted planar or world coordinate. @param n - Required arity.
 * @returns A finite numeric vector, or no usable observation. */
function vector(value: unknown, n: number): readonly number[] | undefined {
  if (
    !Array.isArray(value) ||
    value.length !== n ||
    !value.every((v: unknown) => typeof v === "number" && Number.isFinite(v))
  )
    return;
  return value as readonly number[];
}

/**
 * Decode, not authenticate, a received support projection.
 * The owning scheduler must already have admitted this dependency. A provider cannot
 * create coverage or mutation rights by constructing a structurally valid read itself.
 * @param read - One complete received versioned observation.
 * @returns Detached immutable exact data, or undefined for wrong version, missing coverage
 * or a malformed value. No default elevation, implicit frame comparison or authority.
 */
export function decodePlacedFloorRead(read: ProviderRead): PlacedFloorEvidence | undefined {
  if (
    read.key !== placedFloorSupportQuery.key ||
    read.contract !== placedFloorSupportQuery.contract ||
    read.coverage !== "complete"
  )
    return;
  const data = record(read.value, ["source", "floor"]);
  const source = record(data?.source, [
    "owner",
    "frame",
    "pose",
    "provider",
    "packageDigest",
    "recipeVersion",
    "recipeDigest",
    "surface",
  ]);
  const floor = record(data?.floor, ["frame", "height", "min", "max"]);
  const pose = record(source?.pose, ["position", "rotation"]);
  const position = vector(pose?.position, 3) as Vec3 | undefined,
    rotation = vector(pose?.rotation, 4) as LocalPose["rotation"] | undefined,
    min = vector(floor?.min, 2) as Vec2 | undefined,
    max = vector(floor?.max, 2) as Vec2 | undefined;
  if (
    !source ||
    !floor ||
    !position ||
    !rotation ||
    !min ||
    !max ||
    floor.frame !== source.frame ||
    typeof floor.height !== "number" ||
    !Number.isFinite(floor.height) ||
    !(min[0] < max[0] && min[1] < max[1]) ||
    typeof source.recipeVersion !== "number" ||
    !Number.isSafeInteger(source.recipeVersion) ||
    source.recipeVersion < 1 ||
    typeof source.packageDigest !== "string" ||
    !/^[a-f0-9]{64}$/u.test(source.packageDigest) ||
    typeof source.recipeDigest !== "string" ||
    !/^[a-f0-9]{64}$/u.test(source.recipeDigest) ||
    typeof source.surface !== "string" ||
    !source.surface ||
    source.surface.length > 128
  )
    return;
  try {
    const frame = parseDurableId(floor.frame, "/floor/frame");
    const rigid: LocalPose = { position: [...position], rotation: [...rotation] };
    checkPose(rigid, "/source/pose");
    return freezeData({
      source: {
        owner: parseDurableId(source.owner, "/source/owner"),
        frame,
        pose: rigid,
        provider: parseSymbol(source.provider, "/source/provider"),
        packageDigest: source.packageDigest,
        recipeVersion: source.recipeVersion,
        recipeDigest: source.recipeDigest,
        surface: source.surface,
      },
      floor: { frame, height: floor.height, min: [...min], max: [...max] },
    });
  } catch (error) {
    if (error instanceof ContractFault) return;
    throw error;
  }
}
