import type { Page } from "@playwright/test";
import type { WorldReplayCheckpoint } from "@scenurgy/world";

interface Slot {
  generation: number;
  digest: string;
}
interface Archive {
  checkpoint: WorldReplayCheckpoint;
}

/** Read production checkpoints without installing a host, substituting a worker or
 * making any IndexedDB writes. The pointer is a replaceable local publication;
 * it is not a World revision or even proof that a creation receipt exists.
 * @param page - Player origin after saving. @returns Pointer and immutable archives. */
export async function archive(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ slot: Slot; entries: [string, Archive][] }>((resolve, reject) => {
        const open = indexedDB.open("scenurgy.root-checkpoints", 1);
        open.onerror = () => {
          reject(open.error ?? Error("Cannot read checkpoint database"));
        };
        open.onsuccess = () => {
          const db = open.result,
            tx = db.transaction("checkpoints", "readonly"),
            store = tx.objectStore("checkpoints");
          const current = store.get(["scenurgy.root-checkpoint-slot.v1", "player.terrain"]);
          const cursor = store.openCursor();
          const entries: [string, Archive][] = [];
          cursor.onsuccess = () => {
            const row = cursor.result;
            if (!row) return;
            if (typeof row.key === "string") entries.push([row.key, row.value as Archive]);
            row.continue();
          };
          tx.oncomplete = () => {
            db.close();
            resolve({ slot: current.result as Slot, entries });
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error ?? Error("Checkpoint read aborted"));
          };
        };
      }),
  );
}
