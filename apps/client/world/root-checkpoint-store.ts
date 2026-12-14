import { canonicalHash } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { WorldGenesis, WorldReplayCheckpoint } from "@scenurgy/world";
import type { OperationObservation } from "@scenurgy/telemetry";
import {
  advanceSlot,
  checkpointHeader,
  CheckpointSlotConflict,
  currentStamp,
  isCheckpointDigest,
  readGroundViewpoint,
  readSimulationBookmark,
  slotKey,
  slotStamp,
} from "./checkpoint-slot";
import type {
  CheckpointSlot,
  CheckpointSlotStamp,
  GroundViewpoint,
  SimulationBookmark,
} from "./checkpoint-slot";
export { CheckpointSlotConflict } from "./checkpoint-slot";
export type { CheckpointSlot, CheckpointSlotStamp } from "./checkpoint-slot";

/** This format is immutable: future migrations need a new tag and a reader. */
const format = "scenurgy.root-checkpoint.v1";
const store = "checkpoints";

/** A host can trace aggregate phases, without receiving identities or history. */
type Observe = (
  phase:
    | "world.checkpoint.save"
    | "world.checkpoint.restore"
    | "world.checkpoint.slot.read"
    | "world.checkpoint.slot.save",
) => Pick<OperationObservation, "finish">;

/** A typed operation can stage its return value, but only transaction completion acknowledges it. */
type Schedule<T> = (
  rows: IDBObjectStore,
  stage: (result: T) => void,
  stop: (cause: unknown) => void,
) => void;

/**
 * Immutable, content-addressed archive for small, quiescent root timelines.
 * This is a manual checkpoint adapter, NOT storage-backed command publication.
 * An optional named slot is a local, compare-and-swap bookmark; its metadata
 * is not permission to execute a command or load arbitrary dependencies.
 */
export class RootCheckpointStore {
  /**
   * @param factory - Browser storage capability, normally window.indexedDB.
   * @param observe - Optional OpenTelemetry seam under the calling host's span.
   * @param receiptBudget - Host-selected root prefix limit. Larger captures belong
   * in a worker. Never infer an allocation budget from the untrusted saved head.
   */
  public constructor(
    private readonly factory: IDBFactory,
    private readonly observe?: Observe,
    private readonly receiptBudget?: number,
  ) {}

  /**
   * @param journal - Root writer at a host-approved safe barrier.
   * @returns SHA-256 handle only after the readwrite transaction completes.
   */
  public save(journal: WorldJournal): Promise<string> {
    return this.measured("world.checkpoint.save", async () => {
      const record = { format, checkpoint: journal.captureRootCheckpoint(this.receiptBudget) };
      const digest = await canonicalHash(record);
      await this.transaction<undefined>("readwrite", (rows, stage) => {
        rows.put(record, digest);
        stage(undefined);
      });
      return digest;
    });
  }

  /**
   * @param slot - Explicit host bookmark. No global "latest" key is consulted.
   * @param expected - Stamp seen on opening this slot, or null to create. Do not refresh a stale
   * tab's expectation automatically: that would defeat the user's lost-update protection.
   * @param journal - Quiescent root at the host's external simulation barrier.
   * @param viewpoint - Optional local camera bookmark copied at the same save barrier.
   * @returns The new slot generation and immutable snapshot only when *both* records commit.
   * @throws CheckpointSlotConflict when another writer changed this slot, including A→B→A.
   */
  public saveSlot(
    slot: string,
    expected: CheckpointSlotStamp | null,
    journal: WorldJournal,
    viewpoint?: GroundViewpoint,
    simulation?: SimulationBookmark,
  ): Promise<CheckpointSlot> {
    return this.measured("world.checkpoint.slot.save", async () => {
      // Snapshot every mutable host input before the first await; no hashing or replay inside IDB.
      const camera = readGroundViewpoint(viewpoint);
      const key = slotKey(slot),
        prior = expected === null ? null : slotStamp(expected);
      const record = { format, checkpoint: journal.captureRootCheckpoint(this.receiptBudget) };
      const sampled = readSimulationBookmark(simulation);
      const clock = sampled?.revision === record.checkpoint.head.revision ? sampled : undefined;
      const digest = await canonicalHash(record);
      return this.transaction<CheckpointSlot>("readwrite", (rows, stage, stop) => {
        const cursor = rows.openCursor(key);
        cursor.onsuccess = () => {
          try {
            const next = advanceSlot(currentStamp(cursor.result), prior, digest);
            // The archive and pointer are in one object store and one strict transaction. A
            // quota abort after either request cannot leave a dangling pointer or orphan artifact.
            rows.put(record, digest);
            rows.put(
              {
                ...next,
                ...(camera && { viewpoint: camera }),
                ...(clock && { simulation: clock }),
              },
              key,
            );
            stage(
              Object.freeze({
                generation: next.generation,
                digest,
                ...(camera && { viewpoint: camera }),
                ...(clock && { simulation: clock }),
                head: record.checkpoint.head,
              }),
            );
          } catch (error) {
            stop(error);
          }
        };
      });
    });
  }

  /**
   * @param slot - Explicit host bookmark to inspect.
   * @returns Null for an absent bookmark; otherwise its stamp and the integrity-checked root
   * head (including seed and both cursors). A broken link fails explicitly. Validate the
   * World, timeline and installed pins independently before restoring by this exact digest.
   */
  public readSlot(slot: string): Promise<CheckpointSlot | null> {
    return this.measured("world.checkpoint.slot.read", async () => {
      const key = slotKey(slot);
      const stamp = await this.transaction<Omit<CheckpointSlot, "head"> | null>(
        "readonly",
        (rows, stage, stop) => {
          const cursor = rows.openCursor(key);
          cursor.onsuccess = () => {
            try {
              stage(currentStamp(cursor.result));
            } catch (error) {
              stop(error);
            }
          };
        },
      );
      if (stamp === null) return null;
      // Content-addressed archives never move when another tab advances the bookmark. Hashing
      // outside IDB is safe: this read addresses the original digest, not the mutable slot a second time.
      const checkpoint = await this.verifiedArchive(stamp.digest);
      return Object.freeze({ ...stamp, head: checkpointHeader(checkpoint.head) });
    });
  }

  /**
   * @param digest - Previously trusted handle returned by save.
   * @param genesis - Original revision-zero identity, seed and lock from host.
   * @param continuation - Fresh timeline allocated by the authoritative host.
   * @returns A fork; never accidentally reopen a second writer on the saved timeline.
   */
  public restore(
    digest: string,
    genesis: WorldGenesis,
    continuation: DurableId,
  ): Promise<WorldJournal> {
    return this.measured("world.checkpoint.restore", async () => {
      // Genesis contains only scalars. Capture the host-approved identity before opening storage.
      const authorized = { ...genesis };
      const checkpoint = await this.verifiedArchive(digest);
      // A matching digest identifies archived bytes, not the authorized World or its genesis.
      const historical = WorldJournal.recover(authorized, checkpoint);
      return historical.fork(continuation);
    });
  }

  /** @param digest - Exact address to read; never a slot key or a substitute "latest" value.
   * @returns Hash-checked v1 checkpoint bytes. World.recover separately validates their meaning. */
  private async verifiedArchive(digest: string): Promise<WorldReplayCheckpoint> {
    if (!isCheckpointDigest(digest)) throw new Error("Invalid checkpoint handle");
    const record = await this.transaction<unknown>("readonly", (rows, stage) => {
      const request = rows.get(digest);
      request.onsuccess = () => {
        stage(request.result as unknown);
      };
    });
    if (record === undefined) throw new Error("Checkpoint not found");
    if (
      typeof record !== "object" ||
      record === null ||
      !("format" in record) ||
      record.format !== format ||
      !("checkpoint" in record) ||
      typeof record.checkpoint !== "object" ||
      record.checkpoint === null ||
      !("head" in record.checkpoint) ||
      !("batches" in record.checkpoint) ||
      !Array.isArray(record.checkpoint.batches) ||
      !("receipts" in record.checkpoint) ||
      !Array.isArray(record.checkpoint.receipts) ||
      (await canonicalHash(record)) !== digest
    )
      throw new Error("Checkpoint integrity mismatch");
    // This is the existing v1 wire codec; replay's typed World decoders, not a bookmark stamp,
    // are authoritative for each retained event, binding, command identity and both counters.
    return record.checkpoint as WorldReplayCheckpoint;
  }

  /** Open per operation so a closed page cannot leave a long-lived blocker. */
  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = this.factory.open("scenurgy.root-checkpoints", 1);
      let blocked = false;
      request.onupgradeneeded = () => {
        // A blocked open cannot be cancelled via IDBOpenDBRequest. If the
        // blockage later clears, abort its upgrade rather than claiming success.
        if (blocked) request.transaction?.abort();
        else request.result.createObjectStore(store);
      };
      request.onblocked = () => {
        blocked = true;
        reject(new Error("Checkpoint database upgrade blocked"));
      };
      request.onerror = () => {
        reject(request.error ?? new Error("Checkpoint database open failed"));
      };
      request.onsuccess = () => {
        if (blocked) request.result.close();
        else resolve(request.result);
      };
    });
  }

  /** @param mode - Read or explicit publication. @param schedule - Synchronously enqueue IDB
   * requests, including from active request callbacks. Do not wait for promises, workers or hashes.
   * @returns The staged value ONLY after successful completion, never from request.onsuccess alone. */
  private async transaction<T>(mode: "readonly" | "readwrite", schedule: Schedule<T>): Promise<T> {
    const db = await this.open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode, {
          durability: mode === "readwrite" ? "strict" : "default",
        });
        let staged: { readonly value: T } | undefined;
        let failure: Error | undefined;
        tx.oncomplete = () => {
          if (staged === undefined) reject(new Error("Checkpoint transaction produced no result"));
          else resolve(staged.value);
        };
        tx.onabort = () => {
          reject(failure ?? tx.error ?? new Error("Checkpoint transaction aborted"));
        };
        const stop = (cause: unknown): void => {
          failure = cause instanceof Error ? cause : new Error("Checkpoint transaction failed");
          tx.abort();
        };
        try {
          schedule(
            tx.objectStore(store),
            (value) => {
              staged = { value };
            },
            stop,
          );
        } catch (error) {
          stop(error);
        }
      });
    } finally {
      db.close();
    }
  }

  /** @param phase - Bounded, static operation name. @param work - Actual storage call. */
  private async measured<T>(phase: Parameters<Observe>[0], work: () => Promise<T>): Promise<T> {
    let observation: Pick<OperationObservation, "finish"> | undefined;
    try {
      observation = this.observe?.(phase);
    } catch {
      /* Storage is independent of diagnostics. */
    }
    let reason = "Rejected";
    try {
      const value = await work();
      reason = "Complete";
      return value;
    } catch (error) {
      if (error instanceof CheckpointSlotConflict) reason = "SlotConflict";
      throw error;
    } finally {
      try {
        observation?.finish(reason === "Complete" ? "ok" : "error", reason);
      } catch {
        /* A broken exporter cannot turn a durable save into a failed one. */
      }
    }
  }
}
