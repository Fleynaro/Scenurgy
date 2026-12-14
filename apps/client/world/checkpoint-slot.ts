import { isSurfaceIndex, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { GroundViewpoint, SimulationBookmark } from "@scenurgy/player-sdk";
import type { WorldHead } from "@scenurgy/world";

export type { GroundViewpoint, SimulationBookmark } from "@scenurgy/player-sdk";

/** This prefix is an IndexedDB *array* key. It can never alias the old string SHA-256 keys. */
const slotFormat = "scenurgy.root-checkpoint-slot.v1";

/** Optimistic bookmark fence, not a World writer grant. The generation prevents an A→B→A ABA race. */
export interface CheckpointSlotStamp {
  readonly generation: number;
  /** SHA-256 of the complete archived head, event and receipt prefixes. */
  readonly digest: string;
}

/** @param raw - Untrusted optional bookmark beside an immutable root.
 * @returns A detached bounded viewpoint or undefined for legacy, malformed or absent metadata.
 * A lost camera preference must never hide an otherwise recoverable World. */
export function readGroundViewpoint(raw: unknown): GroundViewpoint | undefined {
  if (
    !fields(raw) ||
    !isCheckpointDigest(raw.witness) ||
    !Array.isArray(raw.centre) ||
    raw.centre.length !== 3 ||
    !Array.from(raw.centre).every((v: unknown) => typeof v === "number" && Number.isFinite(v)) ||
    typeof raw.yaw !== "number" ||
    !Number.isFinite(raw.yaw) ||
    Math.abs(raw.yaw) > Math.PI ||
    typeof raw.pitch !== "number" ||
    !Number.isFinite(raw.pitch) ||
    Math.abs(raw.pitch) > Math.PI / 2
  )
    return;
  try {
    const centre: Vec3 = [Number(raw.centre[0]), Number(raw.centre[1]), Number(raw.centre[2])];
    const focus =
      fields(raw.focus) &&
      typeof raw.focus.x === "number" &&
      typeof raw.focus.z === "number" &&
      isSurfaceIndex(raw.focus.x) &&
      isSurfaceIndex(raw.focus.z)
        ? Object.freeze({ x: raw.focus.x, z: raw.focus.z })
        : undefined;
    return Object.freeze({
      ...(focus && { focus }),
      witness: raw.witness,
      frame: parseDurableId(raw.frame, "/checkpoint/viewpoint/frame"),
      centre: Object.freeze(centre),
      yaw: raw.yaw,
      pitch: raw.pitch,
    });
  } catch {
    return undefined;
  }
}

/** Header is read from the digest-checked immutable archive, never trusted from the slot index. */
export interface CheckpointSlot extends CheckpointSlotStamp {
  readonly head: WorldHead;
  readonly root?: WorldHead;
  readonly viewpoint?: GroundViewpoint;
  readonly simulation?: SimulationBookmark;
}

/** The user can explicitly reload the current bookmark, inspect it, and retry; never overwrite implicitly. */
export class CheckpointSlotConflict extends Error {
  public constructor() {
    super("Checkpoint slot changed before publication");
    this.name = "CheckpointSlotConflict";
  }
}

/** @param value - Unknown browser row. @returns Plain-field inspection boundary; no semantic authority. */
function fields(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param value - Opaque SHA-256 handle. @returns Exact lowercase representation with no suffix. */
export function isCheckpointDigest(value: unknown): value is string {
  return typeof value === "string" && value.length === 64 && /^[0-9a-f]{64}$/u.test(value);
}

/** @param slot - Host-selected local bookmark name. @returns A bounded compound key, disjoint from v1 archives. */
export function slotKey(slot: string): IDBValidKey {
  return [slotFormat, parseLocalId(slot, "/checkpoint/slot")];
}

/** @param value - Stamp loaded from storage or supplied by the host. @returns Validated detached CAS tokens. */
export function slotStamp(value: unknown): CheckpointSlotStamp {
  if (
    !fields(value) ||
    typeof value.generation !== "number" ||
    !Number.isSafeInteger(value.generation) ||
    value.generation < 1 ||
    !isCheckpointDigest(value.digest)
  )
    throw new Error("Invalid checkpoint slot stamp");
  return Object.freeze({ generation: value.generation, digest: value.digest });
}

/** @param cursor - Result of an exact-key cursor. @returns Null only for genuinely absent rows, never for corrupt stored values. */
export function currentStamp(
  cursor: IDBCursorWithValue | null,
): Omit<CheckpointSlot, "head"> | null {
  if (cursor === null) return null;
  const value: unknown = cursor.value;
  if (!fields(value) || value.format !== slotFormat)
    throw new Error("Invalid checkpoint slot record");
  const viewpoint = readGroundViewpoint(value.viewpoint);
  const simulation = readSimulationBookmark(value.simulation);
  return {
    ...slotStamp(value),
    ...(viewpoint && { viewpoint }),
    ...(simulation && { simulation }),
  };
}

/** @param current - Actual row inside the serializing readwrite IDB transaction.
 * @param expected - Detached stamp seen by the caller; null means create only.
 * @param digest - Hash of the new quiescent snapshot captured *before* entering IndexedDB.
 * @returns The next bookmark. A conflict or an exhausted generation makes no writes. */
export function advanceSlot(
  current: CheckpointSlotStamp | null,
  expected: CheckpointSlotStamp | null,
  digest: string,
) {
  if (current?.generation !== expected?.generation || current?.digest !== expected?.digest)
    throw new CheckpointSlotConflict();
  const generation = (current?.generation ?? 0) + 1;
  if (!Number.isSafeInteger(generation)) throw new Error("Checkpoint slot generation exhausted");
  return { format: slotFormat, generation, digest };
}

/** @param value - Candidate header inside the hash-verified v1 archive.
 * @returns Typed discovery metadata only. The actual loader must still recover against host-approved
 * genesis/pins and fork a new timeline rather than turning a persisted head into a writer grant. */
export function checkpointHeader(value: unknown, fork = false): WorldHead {
  if (
    !fields(value) ||
    "parent" in value !== fork ||
    !isCheckpointDigest(value.catalog) ||
    typeof value.seed !== "string"
  )
    throw new Error("Invalid root checkpoint header");
  const counter = (key: string, minimum: number): number => {
    const n = value[key];
    if (typeof n !== "number" || !Number.isSafeInteger(n) || n < minimum)
      throw new Error("Invalid checkpoint counter");
    return n;
  };
  const p = value.parent;
  let parent: WorldHead["parent"];
  if (fork) {
    if (!fields(p)) throw Error("Invalid fork archive parent.");
    const counter = (key: string, minimum: number) => {
      const n = p[key];
      if (typeof n !== "number" || !Number.isSafeInteger(n) || n < minimum)
        throw Error("Invalid fork archive parent cursor.");
      return n;
    };
    parent = Object.freeze({
      timeline: parseDurableId(p.timeline, "/checkpoint/parent/timeline"),
      revision: counter("revision", 0),
      nextSequence: counter("nextSequence", 1),
      commandCursor: counter("commandCursor", 0),
    });
  }
  return Object.freeze({
    ...(parent && { parent }),
    world: parseDurableId(value.world, "/checkpoint/world"),
    timeline: parseDurableId(value.timeline, "/checkpoint/timeline"),
    seed: parseWorldSeed(value.seed),
    catalog: value.catalog,
    revision: counter("revision", 0),
    nextSequence: counter("nextSequence", 1),
    writerEpoch: counter("writerEpoch", 1),
    commandCursor: counter("commandCursor", 0),
  });
}

/** An optional clock is scoped to an independently validated recipe and exact history revision. */
export function readSimulationBookmark(raw: unknown): SimulationBookmark | undefined {
  if (
    !fields(raw) ||
    raw.schemaVersion !== 1 ||
    !isCheckpointDigest(raw.witness) ||
    typeof raw.revision !== "number" ||
    !Number.isSafeInteger(raw.revision) ||
    raw.revision < 1 ||
    typeof raw.tick !== "number" ||
    !Number.isSafeInteger(raw.tick) ||
    raw.tick < 0 ||
    raw.tick > 2 ** 31
  )
    return;
  return Object.freeze({
    schemaVersion: 1,
    witness: raw.witness,
    revision: raw.revision,
    tick: raw.tick,
  });
}
