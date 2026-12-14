import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { GroundViewpoint, SimulationBookmark } from "../world/checkpoint-slot";
import type { WorldJournal } from "@scenurgy/world";
import { resolvePlayerCatalog } from "./capabilities/registry";
import { pinPlayerContinue } from "./continue-source";
import { CheckpointSlotConflict, RootCheckpointStore } from "../world/root-checkpoint-store";
import type { CheckpointSlotStamp } from "../world/root-checkpoint-store";

// Preserve the v1 bookmark key: no copy, hidden migration, or new “latest” pointer.
const slot = "player.terrain";
/** Storage operations emit aggregate spans; caller-supplied data is not a metric label. */
type Observe = (phase: string) => OperationObservation;

/** @param observe - Optional realm-local instrumentation. @returns Observed slot token or empty. */
export async function readPlayerSlot(observe?: Observe): Promise<CheckpointSlotStamp | null> {
  const current = await new RootCheckpointStore(indexedDB, observe).readSlot(slot);
  return current === null ? null : { digest: current.digest, generation: current.generation };
}

/**
 * @param journal - Authoritative root after successful World.Generate.
 * @param expected - Slot observed before launching this root, not freshly re-read just before save.
 * @param observe - Optional realm-local instrumentation.
 * @param viewpoint - Optional local camera bookmark captured with this save.
 * @returns Durable token after transaction completion, or undefined on a competing tab.
 */
export async function savePlayerWorld(
  journal: WorldJournal,
  expected: CheckpointSlotStamp | null,
  observe?: Observe,
  viewpoint?: GroundViewpoint,
  simulation?: SimulationBookmark,
): Promise<CheckpointSlotStamp | undefined> {
  try {
    const saved = await new RootCheckpointStore(indexedDB, observe).saveSlot(
      slot,
      expected,
      journal,
      viewpoint,
      simulation,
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
export async function restorePlayerWorld(observe?: Observe) {
  return restoreBookmarkedPlayer(new RootCheckpointStore(indexedDB, observe));
}

/** @param archive - Host storage that checks the bookmark and both immutable prefixes.
 * @returns The ordinary Continue recipient and its new read-only fork. Storage
 * may be embedded without IndexedDB, but genesis always comes from the same app registry. */
export async function restoreBookmarkedPlayer(
  archive: Pick<RootCheckpointStore, "readSlot" | "restore">,
) {
  const saved = await archive.readSlot(slot);
  if (saved === null) return undefined;
  const root = saved.root ?? saved.head;
  const rootName = /^player:world-([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/u.exec(root.world);
  const identity = rootName?.[1];
  if (identity === undefined || root.timeline !== "player:root-" + identity)
    throw new Error("Checkpoint does not belong to a player root");
  const context = {
    seed: parseWorldSeed(root.seed),
    identity: {
      world: parseDurableId(root.world, "/world"),
      timeline: parseDurableId(root.timeline, "/timeline"),
    },
  };
  const { genesis, capability } = await resolvePlayerCatalog(root.catalog, context);
  const continuation = parseDurableId("player:resume-" + crypto.randomUUID(), "");
  // The archive checks both event and receipt prefixes before issuing this new writer.
  // The projection receives a cold fork, never a second root writer with the old identity.
  const journal = await archive.restore(saved.digest, genesis, continuation);
  pinPlayerContinue(journal, saved.head, continuation);
  return {
    capability,
    viewpoint: saved.viewpoint,
    simulation: saved.simulation,
    journal,
    stamp: { digest: saved.digest, generation: saved.generation },
  };
}
