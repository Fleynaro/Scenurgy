import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { WorldJournal } from "@scenurgy/world";
import { terrainGenesis } from "../terrain/terrain-region";
import { CheckpointSlotConflict, RootCheckpointStore } from "../world/root-checkpoint-store";
import type { CheckpointSlot } from "../world/root-checkpoint-store";

const slot = "player.terrain";
/** Presentation keeps the original compare-and-swap pointer for the lifetime of the World. */
type SlotBase = Pick<CheckpointSlot, "digest" | "generation">;
type Observe = (phase: string) => OperationObservation;

/** @param observe - Optional realm-local instrumentation. @returns Observed slot token or empty. */
export async function readPlayerTerrainSlot(observe?: Observe): Promise<SlotBase | null> {
  const current = await new RootCheckpointStore(indexedDB, observe).readSlot(slot);
  return current === null ? null : { digest: current.digest, generation: current.generation };
}

/**
 * @param journal - Authoritative root after successful World.Generate.
 * @param expected - Slot observed before launching this root, not freshly re-read just before save.
 * @param observe - Optional realm-local instrumentation.
 * @returns Durable token after transaction completion, or undefined on a competing tab.
 */
export async function savePlayerTerrain(
  journal: WorldJournal,
  expected: SlotBase | null,
  observe?: Observe,
): Promise<SlotBase | undefined> {
  try {
    const saved = await new RootCheckpointStore(indexedDB, observe).saveSlot(
      slot,
      expected,
      journal,
    );
    return { digest: saved.digest, generation: saved.generation };
  } catch (error) {
    if (error instanceof CheckpointSlotConflict) return undefined;
    throw error;
  }
}

/** @param observe - Optional realm-local instrumentation.
 * @returns A cold continuation from the verified root, or undefined when nothing was saved.
 * The current installation supplies the genesis catalog. A final catalog/writer epoch
 * supplied by an archive does not establish its own initial authority. */
export async function restorePlayerTerrain(observe?: Observe): Promise<WorldJournal | undefined> {
  const archive = new RootCheckpointStore(indexedDB, observe);
  const saved = await archive.readSlot(slot);
  if (saved === null) return undefined;
  const rootName = /^player:world-([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/u.exec(
    saved.head.world,
  );
  const identity = rootName?.[1];
  if (identity === undefined || saved.head.timeline !== "player:root-" + identity)
    throw new Error("Checkpoint does not belong to a player terrain root");
  const genesis = await terrainGenesis(parseWorldSeed(saved.head.seed), {
    world: parseDurableId(saved.head.world, "/world"),
    timeline: parseDurableId(saved.head.timeline, "/timeline"),
  });
  if (genesis.catalog !== saved.head.catalog) throw new Error("Saved terrain catalog unavailable");
  const continuation = parseDurableId("player:resume-" + crypto.randomUUID(), "");
  return archive.restore(saved.digest, genesis, continuation);
}
