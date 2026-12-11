import {
  canonicalJson,
  GenerationGateway,
  normalizeQuantity,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { installedTerrain } from "@scenurgy/nature-pack/elevation/terrain-design";
import {
  terrainGenerationDraft,
  terrainInputAuthority,
} from "@scenurgy/nature-pack/elevation/terrain-generation";
import { terrainGenesis } from "../terrain/terrain-region";
import { allocatePlayerDraft } from "./capabilities/contract";
import type { PlayerDraftContext, ReviewedPlayerRequest } from "./capabilities/contract";

/** Checked form values, before interpretation by the ordinary generation gateway. */
export interface TerrainFormInput {
  readonly seed: string;
  readonly relief: string;
  readonly unit: string;
}

/** Historical names retained for current form clients. Address allocation is common to
 * all installations and preserves the earlier player root/checkpoint namespace exactly. */
export type TerrainDraftContext = PlayerDraftContext;
export type ReviewedTerrainRequest = ReviewedPlayerRequest;
export const allocateTerrainDraft = allocatePlayerDraft;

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

/** @param context - Root address allocated before opening the editor.
 * @returns Metadata and authority shared by ordinary and translated input. */
export async function terrainAdmission(context: TerrainDraftContext) {
  const genesis = await terrainGenesis(context.seed, context.identity);
  const { metadata } = await installedTerrain();
  return { metadata, authority: terrainInputAuthority(genesis) };
}

/** @param context - Original host address, deliberately not inferred from the submitted JSON.
 * @param command - Raw director JSON, preserving the gateway's strict duplicate-key handling.
 * @returns A reviewed generation request; catalog/query operations do not create a player World. */
export async function reviewTerrainRequest(
  context: TerrainDraftContext,
  command: string,
): Promise<ReviewedTerrainRequest> {
  const { metadata, authority } = await terrainAdmission(context);
  const gate = new GenerationGateway(metadata, authority);
  const admitted = await gate.admit(command);
  if (admitted.kind !== "Admitted") throw Error("Expected a World.Generate request");
  return { ...context, command, hash: admitted.hash, ir: admitted.ir };
}
