import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId, WorldSeed } from "@scenurgy/contracts";
import { ReliefSampler } from "@scenurgy/nature-pack";
import { WorldJournal } from "@scenurgy/world";
import type { CommandInstrumentation, WorldGenesis } from "@scenurgy/world";
import type { TerrainGenerationOptions } from "./generation/terrain-generation";
import { terrainGeneration, terrainGenerationDraft } from "./generation/terrain-generation";
import {
  installedTerrain,
  terrainDesign,
  terrainOwner,
  terrainRecipe,
} from "./generation/terrain-design";

/** Only these detached scalars cross the worker boundary, never the journal or a live view. */
export interface TerrainAuthority {
  readonly seed: WorldSeed;
  readonly catalog: string;
  readonly pin: string;
  readonly world: string;
  readonly timeline: string;
  readonly writerEpoch: number;
  readonly revision: number;
}
/** Resolve the actual live region on the authoritative head. No index fact or render buffer grants new creation. */
export async function readTerrainRegion(journal: WorldJournal): Promise<TerrainAuthority> {
  const head = journal.head(),
    owner = journal.read().entity(terrainOwner);
  if (
    owner?.status !== "live" ||
    owner.design !== terrainDesign ||
    !owner.types.includes("nature:Terrain") ||
    (await installedTerrain()).catalog !== head.catalog
  )
    throw new Error("Unavailable committed terrain region");
  const sampler = await ReliefSampler.prepare(terrainRecipe(head.seed));
  return {
    seed: head.seed,
    catalog: head.catalog,
    pin: sampler.digest,
    world: head.world,
    timeline: head.timeline,
    writerEpoch: head.writerEpoch,
    revision: head.revision,
  };
}
/** Test all authoritative dimensions affecting this prefix on delivery; receipt-only advances do not move the World. */
export function terrainCurrent(journal: WorldJournal, a: TerrainAuthority): boolean {
  const h = journal.head(),
    owner = journal.read().entity(terrainOwner);
  return (
    h.world === a.world &&
    h.timeline === a.timeline &&
    h.writerEpoch === a.writerEpoch &&
    h.revision === a.revision &&
    h.catalog === a.catalog &&
    h.seed === a.seed &&
    owner?.status === "live" &&
    owner.design === terrainDesign
  );
}
/** Host-generated root identities. Diagnostics may keep their historical fixed names. */
export interface TerrainRootIdentity {
  readonly world: DurableId;
  readonly timeline: DurableId;
}

/** @param seed - Canonical accepted World seed. @param identity - Optional new player-root names.
 * @returns The same pinned revision-zero authority used for admission and cold readback. */
export async function terrainGenesis(
  seed: WorldSeed,
  identity?: TerrainRootIdentity,
): Promise<WorldGenesis> {
  const { catalog } = await installedTerrain();
  return {
    world: identity?.world ?? parseDurableId("terrain:world", ""),
    timeline: identity?.timeline ?? parseDurableId("terrain:timeline", ""),
    writerEpoch: 1,
    seed,
    catalog,
    revision: 0,
    nextSequence: 1,
  };
}

/**
 * Bootstrap one logical region through the ordinary World writer and replay its actual
 * event and command prefixes. Cells and all GPU resources remain disposable projections.
 * @param seed - Accepted new-World seed, shared by every tile in this region.
 * @param instrumentation - Optional bounded writer diagnostics with an external parent.
 * @param run - Host cancellation, bounded survey scheduling and generation trace for this invocation.
 */
export async function createTerrainRegion(
  seed: WorldSeed,
  instrumentation?: CommandInstrumentation,
  run: TerrainGenerationOptions & {
    readonly signal?: AbortSignal;
    readonly identity?: TerrainRootIdentity;
    readonly command?: string;
  } = {},
) {
  const genesis = await terrainGenesis(seed, run.identity);
  const options = instrumentation === undefined ? {} : { instrumentation };
  const writer = new WorldJournal(genesis, options);
  const generation = await terrainGeneration(writer, run);
  const result = await generation.handle(
    run.command ?? terrainGenerationDraft(writer.head()),
    run.signal ?? new AbortController().signal,
  );
  if (result.kind !== "Committed")
    throw new Error(
      "Terrain generation did not commit: " +
        result.kind +
        (result.kind === "Unresolved" ? ":" + result.reason : ""),
    );
  // Reconstruction consumes the committed design and seed. Do not re-run the genesis command.
  const restored = WorldJournal.recover(
    genesis,
    structuredClone({
      head: writer.head(),
      batches: writer.batches(undefined, 2),
      receipts: writer.commandReceipts(undefined, 2),
    }),
  );
  return { journal: restored, authority: await readTerrainRegion(restored) };
}
