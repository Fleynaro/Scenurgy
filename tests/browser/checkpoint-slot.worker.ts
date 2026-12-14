import { canonicalHash, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { WorldGenesis } from "@scenurgy/world";
import {
  CheckpointSlotConflict,
  RootCheckpointStore,
} from "../../apps/client/world/root-checkpoint-store";
import type { CheckpointSlotStamp } from "../../apps/client/world/root-checkpoint-store";

/** Each browser tab runs this independent test-only worker against the real same-origin database. */
export type ArchiveStep =
  | { readonly kind: "Read" }
  | { readonly kind: "LongPrefix" }
  | { readonly kind: "WriteSurvey" }
  | { readonly kind: "ReadSurvey" }
  | {
      readonly kind: "Write";
      readonly expected: CheckpointSlotStamp | null;
      readonly command?: string;
      readonly abortAfterWrites?: boolean;
    }
  | { readonly kind: "Restore"; readonly digest: string; readonly command: string };

/** The writer and reader recover this independently supplied catalog and revision-zero authority. */
const world = parseDurableId("fixture:slot-world", ""),
  timeline = parseDurableId("fixture:slot-root", "");
const genesis: WorldGenesis = {
  world,
  timeline,
  catalog: "a".repeat(64),
  seed: parseWorldSeed("18446744073709551617"),
  revision: 0,
  nextSequence: 1,
  writerEpoch: 1,
};

/** @param command - Optional independent cancellation; no entity or event is needed to advance a receipt cursor.
 * @param journal - Optional prior prefix of independent commands.
 * @returns A quiescent root at revision zero. Different command IDs produce distinct valid prefix digests. */
function writer(command?: string, journal = new WorldJournal(genesis)): WorldJournal {
  if (command !== undefined) {
    const commandId = parseDurableId(command, ""),
      identity = { world, timeline, commandId, hash: "d".repeat(64) };
    journal.begin(
      { ...identity, catalog: genesis.catalog },
      {
        world,
        timeline,
        continuity: parseDurableId("fixture:continuity", ""),
        genesisTypes: [],
        subjectGenesis: [],
        destroyIds: [],
        roles: [],
      },
    );
    journal.cancelCommand(identity, { world, timeline, commandId, writerEpoch: 1 });
  }
  return journal;
}

/** Inject one failure *after* IDB successfully processed the final slot put, while the real
 * transaction can still abort. No fake IDB, quota claims, or early acknowledgement in this test.
 * @returns Cleanup to keep the native API unchanged for the next request. */
function interruptPublication(): () => void {
  const descriptor = Object.getOwnPropertyDescriptor(IDBObjectStore.prototype, "put");
  const original: unknown = descriptor?.value;
  if (descriptor === undefined || typeof original !== "function")
    throw new Error("Native put unavailable");
  Object.defineProperty(IDBObjectStore.prototype, "put", {
    ...descriptor,
    value(this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      // Preserve the real IDB receiver and request event ordering. The wrapper injects only the abort.
      const result: unknown = Reflect.apply(original, this, [value, key]);
      if (!(result instanceof IDBRequest)) throw new Error("Expected a native IDB request");
      if (Array.isArray(key))
        result.addEventListener("success", () => {
          result.transaction?.abort();
        });
      return result;
    },
  });
  return () => {
    Object.defineProperty(IDBObjectStore.prototype, "put", descriptor);
  };
}

/** The first restriction owns the full 48×48 survey. Each later appendix only
 * names its digest: duplicating this many cells per entry would exceed the
 * archive's ordinary canonical JSON budget. Use real journal commands, not
 * a particular generation pipeline, to exercise this persistence boundary. */
async function survey(archive: RootCheckpointStore, step: "WriteSurvey" | "ReadSurvey") {
  const owner = parseDurableId("fixture:beacon", "");
  const type = "fixture:clearance";
  const tiles = Array.from({ length: 48 * 48 }, (_, i) => ({
    x: i % 48,
    z: Math.floor(i / 48),
    heightM: Math.floor(i / 144),
    normal: [0, 1, 0],
    surface: "stone",
    walkable: true,
    clearanceM: 6,
  }));
  const witness = await canonicalHash(tiles);
  if (step === "WriteSurvey") {
    const journal = new WorldJournal(genesis);
    const authority = {
      world,
      timeline,
      continuity: parseDurableId("fixture:continuity", ""),
      roles: [],
      subjectGenesis: [],
      destroyIds: [],
    };
    const base = { world, timeline, catalog: genesis.catalog };
    const entity = { id: owner, types: ["fixture:Beacon"] };
    const first = journal.begin(
      {
        ...base,
        commandId: parseDurableId("fixture:install", ""),
        hash: await canonicalHash(entity),
      },
      { ...authority, genesisTypes: entity.types },
    );
    if (first.kind !== "Attempt") throw Error("Expected a new survey owner");
    journal.commit(
      await journal.prepare(
        first.attempt,
        { events: [{ kind: "Entity.Genesis", entity }], bindings: {} },
        ({ after }) => after.entity(owner)?.status === "live",
      ),
    );
    for (let max = 5; max > 0; max--) {
      const data = { max, witness, ...(max === 5 && { tiles }) };
      const commandId = parseDurableId("fixture:ceiling." + String(max), "");
      const hash = await canonicalHash({ owner, type, data });
      const attempt = journal.begin(
        { ...base, commandId, hash, expectedRevision: journal.head().revision },
        { ...authority, genesisTypes: [], constraintWrites: [{ owner, type }] },
      );
      if (attempt.kind !== "Attempt") throw Error("Expected a new survey restriction");
      const constraint = {
        schemaVersion: 1 as const,
        owner,
        type,
        catalog: genesis.catalog,
        revision: attempt.attempt.head.revision + 1,
        intent: hash,
        digest: await canonicalHash(data),
        data,
      };
      journal.commit(
        await journal.prepare(
          attempt.attempt,
          { events: [{ kind: "Constraint.Append", constraint }], bindings: {} },
          ({ after }) => after.lastConstraint(owner, type)?.data.max === max,
        ),
      );
    }
    const clock = {
      schemaVersion: 1 as const,
      witness,
      revision: journal.head().revision,
      tick: 72,
    };
    const slot = await archive.saveSlot("survey", null, journal, undefined, clock);
    return { kind: "Saved", slot };
  }

  // A new worker has only the trusted genesis and IndexedDB. Recover all
  // appendices from history, not the writer or just the latest projection.
  const slot = await archive.readSlot("survey");
  if (slot?.simulation?.witness !== witness) throw Error("Survey bookmark mismatch");
  const cold = await archive.restore(slot.digest, genesis, parseDurableId("fixture:resumed", ""));
  const rows = cold
    .batches(undefined, 10)
    .flatMap((batch) =>
      batch.events.flatMap((event) =>
        event.kind === "Constraint.Append" ? [event.constraint] : [],
      ),
    );
  const cells = rows[0]?.data.tiles;
  if (!Array.isArray(cells) || (await canonicalHash(cells)) !== witness)
    throw Error("Restored survey differs from the full input");
  for (const row of rows) {
    if (
      row.owner !== owner ||
      row.type !== type ||
      row.data.witness !== witness ||
      (row !== rows[0] && "tiles" in row.data) ||
      (await canonicalHash(row.data)) !== row.digest
    )
      throw Error("Invalid survey appendix");
  }
  return {
    kind: "Restored",
    slot,
    tiles: cells.length,
    owners: cold
      .read()
      .byType("fixture:Beacon", undefined, 2)
      .map((e) => e.id),
    limits: rows.map((row) => row.data.max),
    latest: cold.read().lastConstraint(owner, type)?.data.max,
    inherited: cold.inheritedReceipt(timeline, parseDurableId("fixture:ceiling.1", ""))?.kind,
  };
}

/** @param step - Test harness action. @returns Observable public archive and restored World results. */
async function exercise(step: ArchiveStep) {
  const archive = new RootCheckpointStore(indexedDB);
  if (step.kind === "WriteSurvey" || step.kind === "ReadSurvey") return survey(archive, step.kind);
  if (step.kind === "LongPrefix") {
    const journal = writer();
    for (let i = 0; i < 113; i++) writer("fixture:cancel." + String(i), journal);
    const large = new RootCheckpointStore(indexedDB, undefined, 113);
    const digest = await large.save(journal);
    const slot = await large.saveSlot("long", null, journal);
    if (slot.digest !== digest) throw Error("Slot and direct capture differ");
    const cold = await archive.restore(digest, genesis, parseDurableId("fixture:resumed", ""));
    return {
      kind: "Restored",
      slot,
      receipt: cold.inheritedReceipt(timeline, parseDurableId("fixture:cancel.112", ""))?.kind,
    };
  }
  if (step.kind === "Read") return { kind: "Read", slot: await archive.readSlot("quick") };
  if (step.kind === "Restore") {
    const journal = await archive.restore(
      step.digest,
      genesis,
      parseDurableId("fixture:continuation", ""),
    );
    return {
      kind: "Restored",
      head: journal.head(),
      receipt: journal.inheritedReceipt(timeline, parseDurableId(step.command, ""))?.kind ?? null,
    };
  }
  const journal = writer(step.command);
  const predicted = await canonicalHash({
    format: "scenurgy.root-checkpoint.v1",
    checkpoint: journal.captureRootCheckpoint(),
  });
  const restoreNative = step.abortAfterWrites ? interruptPublication() : undefined;
  try {
    const slot = await archive.saveSlot("quick", step.expected, journal);
    return { kind: "Saved", slot };
  } catch (error) {
    if (error instanceof CheckpointSlotConflict) return { kind: "Conflict" };
    if (!step.abortAfterWrites) throw error;
    // A transaction abort must roll back both writes. Check the new digest via the ordinary
    // restore entry; a surviving archive would otherwise be an orphan hidden by the old pointer.
    let missing = false;
    try {
      await archive.restore(predicted, genesis, parseDurableId("fixture:unreachable", ""));
    } catch (cause) {
      if (cause instanceof Error && cause.message === "Checkpoint not found") missing = true;
      else throw cause;
    }
    return { kind: "Aborted", missing, slot: await archive.readSlot("quick") };
  } finally {
    restoreNative?.();
  }
}

self.onmessage = (event: MessageEvent<ArchiveStep>) => {
  void exercise(event.data).then(
    (value) => {
      self.postMessage({ ok: true, value });
    },
    (cause: unknown) => {
      self.postMessage({ ok: false, message: cause instanceof Error ? cause.message : "Failed" });
    },
  );
};
