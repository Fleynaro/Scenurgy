import { canonicalHash } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { WorldGenesis, WorldReplayCheckpoint } from "@scenurgy/world";
import type { OperationObservation } from "@scenurgy/telemetry";

/** This format is immutable: future migrations need a new tag and a reader. */
const format = "scenurgy.root-checkpoint.v1";
const store = "checkpoints";

/** A host can trace aggregate phases, without receiving identities or history. */
type Observe = (
  phase: "world.checkpoint.save" | "world.checkpoint.restore",
) => OperationObservation;

/**
 * Immutable, content-addressed archive for small, quiescent root timelines.
 * This is a manual checkpoint adapter, NOT storage-backed command publication.
 * The owner retains a trusted digest; a key received from a director is not
 * evidence of authorization. No global "latest" pointer can clobber another save.
 */
export class RootCheckpointStore {
  /**
   * @param factory - Browser storage capability, normally window.indexedDB.
   * @param observe - Optional OpenTelemetry seam under the calling host's span.
   */
  public constructor(
    private readonly factory: IDBFactory,
    private readonly observe?: Observe,
  ) {}

  /**
   * @param journal - Root writer at a host-approved safe barrier.
   * @returns SHA-256 handle only after the readwrite transaction completes.
   */
  public save(journal: WorldJournal): Promise<string> {
    return this.measured("world.checkpoint.save", async () => {
      const record = { format, checkpoint: journal.captureRootCheckpoint() };
      // Canonical hashing applies bounded depth/node/byte limits outside IDB.
      // The immutable captured prefix stays stable if later commands advance.
      const digest = await canonicalHash(record);
      await this.transfer("readwrite", digest, record);
      return digest;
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
      if (!/^[0-9a-f]{64}$/u.test(digest)) throw new Error("Invalid checkpoint handle");
      const record = await this.transfer("readonly", digest);
      if (record === undefined) throw new Error("Checkpoint not found");
      if (
        typeof record !== "object" ||
        record === null ||
        !("format" in record) ||
        record.format !== format ||
        !("checkpoint" in record) ||
        (await canonicalHash(record)) !== digest
      )
        throw new Error("Checkpoint integrity mismatch");
      // A matching trusted handle identifies exactly the bytes admitted by save.
      // Still replay both chains against the independently supplied genesis:
      // a digest does not establish that the caller selected the right World.
      const historical = WorldJournal.recover(genesis, record.checkpoint as WorldReplayCheckpoint);
      return historical.fork(continuation);
    });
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

  /**
   * A successful request alone does not acknowledge a save: the transaction
   * may still abort (e.g. quota). No Promise/hash/worker wait occurs within it.
   * @param mode - A read or an explicit immutable write.
   * @param key - Verified or requested SHA-256 address.
   * @param value - Detached record for a write; absent on reads.
   * @returns Stored value only after transaction completion.
   */
  private async transfer(
    mode: "readonly" | "readwrite",
    key: string,
    value?: unknown,
  ): Promise<unknown> {
    const db = await this.open();
    try {
      return await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(store, mode, {
          durability: mode === "readwrite" ? "strict" : "default",
        });
        let result: unknown;
        tx.oncomplete = () => {
          resolve(result);
        };
        tx.onabort = () => {
          reject(tx.error ?? new Error("Checkpoint transaction aborted"));
        };
        const rows = tx.objectStore(store);
        const request = mode === "readwrite" ? rows.put(value, key) : rows.get(key);
        request.onsuccess = () => {
          result = request.result as unknown;
        };
      });
    } finally {
      db.close();
    }
  }

  /** @param phase - Bounded, static operation name. @param work - Actual storage call. */
  private async measured<T>(phase: Parameters<Observe>[0], work: () => Promise<T>): Promise<T> {
    let observation: OperationObservation | undefined;
    try {
      observation = this.observe?.(phase);
    } catch {
      /* Storage is independent of diagnostics. */
    }
    let ok = false;
    try {
      const value = await work();
      ok = true;
      return value;
    } finally {
      try {
        observation?.finish(ok ? "ok" : "error", ok ? "Complete" : "Rejected");
      } catch {
        /* A broken exporter cannot turn a durable save into a failed one. */
      }
    }
  }
}
