import { decodeStrictJson, parseDurableId, parseSymbol, parseWorldSeed } from "@scenurgy/contracts";
import type { EntityRecord, SubjectKey } from "@scenurgy/world";
import type { CapturedRoleEntity, CapturedRoleSubject, RoleSnapshot } from "./role-snapshot";

/** @param value - JSON value at a row boundary. @param required - Mandatory keys. @param optional - Optional keys.
 * @returns Strict plain record for typed decoding. */
function fields(
  value: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new RangeError("Invalid role snapshot record");
  const row = value as Readonly<Record<string, unknown>>;
  if (
    required.some((key) => !Object.hasOwn(row, key)) ||
    Object.keys(row).some((key) => !required.includes(key) && !optional.includes(key))
  )
    throw new RangeError("Unexpected role snapshot fields");
  return row;
}

/** @param value - Wire subject fields. @param path - Source pointer. @returns Canonical scoped subject key. */
function subject(value: unknown, path: string): SubjectKey {
  const row = fields(value, ["continuity", "subject"]);
  return {
    continuity: parseDurableId(row.continuity, path + "/continuity"),
    subject: parseSymbol(row.subject, path + "/subject"),
  };
}

/** @param value - Wire identity record. @param path - Source pointer. @returns Detached live or destroyed entity. */
function entity(value: unknown, path: string): EntityRecord {
  const row = fields(value, ["id", "types", "status"], ["design", "subject"]);
  if (
    !Array.isArray(row.types) ||
    row.types.length === 0 ||
    (row.status !== "live" && row.status !== "destroyed")
  )
    throw new RangeError("Invalid captured entity");
  const types = row.types.map((type: unknown, index) =>
    parseSymbol(type, path + "/types/" + String(index)),
  );
  if (new Set(types).size !== types.length) throw new RangeError("Duplicate captured entity type");
  return {
    id: parseDurableId(row.id, path + "/id"),
    types,
    status: row.status,
    ...(row.design === undefined ? {} : { design: parseSymbol(row.design, path + "/design") }),
    ...(row.subject === undefined ? {} : { subject: subject(row.subject, path + "/subject") }),
  };
}

/**
 * Decode only plain data into the versioned identity projection. The strict
 * JSON parser rejects duplicate members and bounds bytes, values and depth
 * before any role or entity array is allocated here. Snapshot access remains
 * subject to the caller's exact admitted dependency and writer pins.
 * @param text - Serialized host-owned proposal input for the compute worker.
 * @returns Typed data to pass to `readRoleSnapshot` with the expected attempt.
 */
export function decodeRoleSnapshot(text: string): RoleSnapshot {
  const raw = fields(decodeStrictJson(text), ["version", "stamp", "entities", "subjects"]);
  if (raw.version !== 1 || !Array.isArray(raw.entities) || !Array.isArray(raw.subjects))
    throw new RangeError("Invalid role snapshot envelope");
  const pins = fields(raw.stamp, [
    "world",
    "timeline",
    "revision",
    "writerEpoch",
    "catalog",
    "seed",
  ]);
  const { revision, writerEpoch, catalog } = pins;
  if (
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    typeof writerEpoch !== "number" ||
    !Number.isSafeInteger(writerEpoch) ||
    writerEpoch < 1 ||
    typeof catalog !== "string" ||
    catalog.length !== 64 ||
    !/^[0-9a-f]{64}$/u.test(catalog) ||
    typeof pins.seed !== "string"
  )
    throw new RangeError("Invalid role snapshot pins");
  const entities = raw.entities.map((value: unknown, index): CapturedRoleEntity => {
    const path = "/entities/" + String(index);
    const row = fields(value, ["id", "record"]);
    return {
      id: parseDurableId(row.id, path + "/id"),
      record: row.record === null ? null : entity(row.record, path + "/record"),
    };
  });
  const subjects = raw.subjects.map((value: unknown, index): CapturedRoleSubject => {
    const path = "/subjects/" + String(index);
    const row = fields(value, ["key", "binding"]);
    return {
      key: subject(row.key, path + "/key"),
      binding: row.binding === null ? null : parseDurableId(row.binding, path + "/binding"),
    };
  });
  return {
    version: 1,
    stamp: {
      world: parseDurableId(pins.world, "/stamp/world"),
      timeline: parseDurableId(pins.timeline, "/stamp/timeline"),
      catalog,
      revision,
      writerEpoch,
      seed: parseWorldSeed(pins.seed, "/stamp/seed"),
    },
    entities,
    subjects,
  };
}
