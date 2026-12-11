import {
  canonicalJson,
  GenerationGateway,
  normalizeQuantity,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import { installedTerrain } from "../terrain/generation/terrain-design";
import {
  terrainGenerationDraft,
  terrainInputAuthority,
} from "../terrain/generation/terrain-generation";
import { terrainGenesis } from "../terrain/terrain-region";
import type { TerrainRootIdentity } from "../terrain/terrain-region";

/** Checked form values, before interpretation by the ordinary generation gateway. */
export interface TerrainFormInput {
  readonly seed: string;
  readonly relief: string;
  readonly unit: string;
}

/** Host-chosen address is separate from the editable JSON. A request cannot authorize a
 * different World, timeline, seed, catalog or frame just by naming one in the editor. */
export interface TerrainDraftContext {
  readonly seed: WorldSeed;
  readonly identity: TerrainRootIdentity;
}

export interface ReviewedTerrainRequest extends TerrainDraftContext {
  /** Exact bytes submitted to the generation coordinator (never a lossy shape-only copy). */
  readonly command: string;
  /** Canonical semantic request hash shared by form, JSON and execution. */
  readonly hash: string;
}

/** @param seed - Canonical host-selected seed. @param suffix - A unique identifier from the host.
 * @returns An isolated root and writer names for a fresh draft. */
export function allocateTerrainDraft(seed: WorldSeed, suffix: string): TerrainDraftContext {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(suffix))
    throw new Error("Invalid new World identity");
  return {
    seed,
    identity: {
      world: parseDurableId("player:world-" + suffix, ""),
      timeline: parseDurableId("player:root-" + suffix, ""),
    },
  };
}

/** @param input - Form seed and minimum relief, in an ordinary declared length unit.
 * @param suffix - One newly allocated root name. @returns Exact command plus admitted hash. */
export async function authorTerrainRequest(
  input: TerrainFormInput,
  suffix: string,
): Promise<ReviewedTerrainRequest> {
  const seed = parseWorldSeed(input.seed);
  if (input.relief.length > 16 || !/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,9})?$/u.test(input.relief))
    throw Error("Enter a finite, nonnegative decimal relief");
  if (input.unit !== "m" && input.unit !== "cm" && input.unit !== "mm")
    throw Error("Select a supported relief unit");
  const context = allocateTerrainDraft(seed, suffix);
  const genesis = await terrainGenesis(seed, context.identity);
  // Use the same exact-decimal unit conversion as the gateway. Passing the original token
  // prevents an early binary64 rounding before cm/mm is converted to canonical metres.
  const relief = normalizeQuantity(Number(input.relief), input.unit, "length", "/relief", {
    token: input.relief,
  });
  const draft = terrainGenerationDraft({ ...genesis, commandCursor: 0 }, relief);
  return reviewTerrainRequest(context, canonicalJson({ ...draft, seed }));
}

/** @param context - Original host address, deliberately not inferred from the submitted JSON.
 * @param command - Raw director JSON, preserving the gateway's strict duplicate-key handling.
 * @returns A reviewed generation request; catalog/query operations do not create a player World. */
export async function reviewTerrainRequest(
  context: TerrainDraftContext,
  command: string,
): Promise<ReviewedTerrainRequest> {
  const genesis = await terrainGenesis(context.seed, context.identity);
  const { metadata } = await installedTerrain();
  const gate = new GenerationGateway(metadata, terrainInputAuthority(genesis));
  const admitted = await gate.admit(command);
  if (admitted.kind !== "Admitted") throw Error("Expected a World.Generate request");
  return { ...context, command, hash: admitted.hash };
}
