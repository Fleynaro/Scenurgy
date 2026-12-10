import {
  decodeStrictJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { GenerationAuthority, PackPin, PartialGroupGrant, Vec3 } from "@scenurgy/contracts";

/** Generation permissions transported separately from the untrusted public request. */
export type LogicalAuthority = Omit<
  GenerationAuthority,
  "world" | "timeline" | "seed" | "catalogId"
>;

/** UTF-8 manifest contents with the exact trusted pin used by the main realm. */
export interface LogicalManifest {
  /** Pack manifest identity and SHA-256 digest. */ readonly pin: PackPin;
  /** Original manifest JSON text, including its pinned byte spelling. */ readonly text: string;
}

/** Bounded, cloned description of a single logical worker job. */
export interface LogicalInput {
  /** Raw command that normalized to the captured admission hash. */ readonly request: string;
  /** Expected SHA-256 of the admitted IR, checked again in the worker. */ readonly hash: string;
  /** Versioned scoped identity facts, independent of any WorldView class. */ readonly snapshot: string;
  /** Candidate grants serialized alongside the projection. */ readonly scopes: string;
  /** Trusted normalized generation envelope. */ readonly authority: LogicalAuthority;
  /** Pinned data-only manifest contents, verified before interpretation. */ readonly manifests: readonly LogicalManifest[];
}

/** @param value - JSON object. @param keys - Required fields. @param optional - Allowed extra fields. @returns Strict record. */
export function logicalFields(
  value: unknown,
  keys: readonly string[],
  optional: readonly string[] = [],
): Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new RangeError("Invalid logical worker record");
  const row = value as Readonly<Record<string, unknown>>;
  if (
    keys.some((key) => !Object.hasOwn(row, key)) ||
    Object.keys(row).some((key) => !keys.includes(key) && !optional.includes(key))
  )
    throw new RangeError("Unexpected logical worker fields");
  return row;
}

/** @param value - Wire string. @returns The original string, preserving request and manifest bytes. */
function text(value: unknown): string {
  if (typeof value !== "string") throw new RangeError("Invalid logical worker text");
  return value;
}

/** @param value - Pin sent by the host or in a reply. @returns Canonical SHA-256 digest. */
export function logicalDigest(value: unknown): string {
  if (typeof value !== "string" || value.length !== 64 || !/^[a-f0-9]{64}$/u.test(value))
    throw new RangeError("Invalid logical worker digest");
  return value;
}

/** @param value - Scoped caps or counters. @returns Nonnegative safe integer. */
export function logicalCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw new RangeError("Invalid logical worker count");
  return value;
}

/** @param value - Explicit host authority bit. @returns Valid boolean. */
function flag(value: unknown): boolean {
  if (typeof value !== "boolean") throw new RangeError("Invalid logical worker permission");
  return value;
}

/** @param value - Host's reference coordinates in metres. @returns Finite XYZ tuple. */
export function workerVec3(value: unknown): Vec3 {
  if (!Array.isArray(value) || value.length !== 3)
    throw new RangeError("Invalid logical worker vector");
  const [x, y, z] = value as readonly unknown[];
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof z !== "number" ||
    ![x, y, z].every(Number.isFinite)
  )
    throw new RangeError("Invalid logical worker coordinates");
  return [x, y, z];
}

/** @param value - Exact grant list or undefined. @returns Validated immutable authoring reference list. */
function grants(value: unknown): readonly PartialGroupGrant[] {
  if (!Array.isArray(value)) throw new RangeError("Invalid logical worker group grants");
  return value.map((item: unknown) => {
    const row = logicalFields(item, ["id", "roles", "constraints"]);
    if (!Array.isArray(row.roles) || !Array.isArray(row.constraints))
      throw new RangeError("Invalid logical worker group roots");
    return {
      id: parseLocalId(row.id, "/authority/group/id"),
      roles: row.roles.map((role: unknown) => parseLocalId(role, "/authority/group/roles")),
      constraints: row.constraints.map((constraint: unknown) =>
        parseLocalId(constraint, "/authority/group/constraints"),
      ),
    };
  });
}

/** @param value - Rule replacement permissions. @returns Exact scoped metadata effect pairs. */
function replacements(value: unknown): NonNullable<LogicalAuthority["replaceableEffects"]> {
  if (!Array.isArray(value)) throw new RangeError("Invalid logical worker effect grants");
  return value.map((item: unknown) => {
    const row = logicalFields(item, ["rule", "effect"]);
    return {
      rule: parseSymbol(row.rule, "/authority/rule"),
      effect: parseLocalId(row.effect, "/authority/effect"),
    };
  });
}

/** @param value - Trusted host envelope represented as JSON. @returns Typed authorization inputs for readmission. */
function authority(value: unknown): LogicalAuthority {
  const row = logicalFields(
    value,
    ["context", "scope", "allowPartial"],
    ["allowLocalRules", "maxPolygonPairs", "partialGroups", "replaceableEffects"],
  );
  const context = logicalFields(row.context, ["setting", "continuity"]);
  const scope = logicalFields(row.scope, ["frame", "min", "max"]);
  return {
    context: {
      setting: parseSymbol(context.setting, "/authority/setting"),
      continuity: parseDurableId(context.continuity, "/authority/continuity"),
    },
    scope: {
      frame: parseDurableId(scope.frame, "/authority/frame"),
      min: workerVec3(scope.min),
      max: workerVec3(scope.max),
    },
    allowPartial: flag(row.allowPartial),
    ...(row.allowLocalRules === undefined ? {} : { allowLocalRules: flag(row.allowLocalRules) }),
    ...(row.maxPolygonPairs === undefined
      ? {}
      : { maxPolygonPairs: logicalCount(row.maxPolygonPairs) }),
    ...(row.partialGroups === undefined ? {} : { partialGroups: grants(row.partialGroups) }),
    ...(row.replaceableEffects === undefined
      ? {}
      : { replaceableEffects: replacements(row.replaceableEffects) }),
  };
}

/**
 * Rebuild the trusted host envelope before re-admitting any director input.
 * Copying bytes into the worker does not grant authority to request fields.
 * @param bytes - Single transferred UTF-8 packet owned by the compute realm.
 * @returns Strict data envelope with original request and manifest text.
 */
export function decodeLogicalInput(bytes: ArrayBuffer): LogicalInput {
  const row = logicalFields(
    decodeStrictJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    ["request", "hash", "snapshot", "scopes", "authority", "manifests"],
  );
  return {
    request: text(row.request),
    hash: logicalDigest(row.hash),
    snapshot: text(row.snapshot),
    scopes: text(row.scopes),
    authority: authority(row.authority),
    manifests: decodeWorkerManifests(row.manifests),
  };
}

/** @param value - Manifest byte contents and exact trusted pins. @returns Bounded entries for a worker-local catalog. */
export function decodeWorkerManifests(value: unknown): readonly LogicalManifest[] {
  if (!Array.isArray(value) || value.length > 64) throw new RangeError("Invalid worker manifests");
  return value.map((item: unknown) => {
    const { pin, text: contents } = logicalFields(item, ["pin", "text"]);
    const raw = logicalFields(pin, ["namespace", "version", "digest"]);
    return {
      pin: {
        namespace: text(raw.namespace),
        version: text(raw.version),
        digest: logicalDigest(raw.digest),
      },
      text: text(contents),
    };
  });
}

/**
 * @param manifests - Detached authoritative manifest bytes.
 * @param signal - Worker cancellation checked at every artifact lookup.
 * @returns Verified catalog which the consumer must compare with its captured lock.
 */
export function loadWorkerCatalog(manifests: readonly LogicalManifest[], signal: AbortSignal) {
  const textByPin = new Map(manifests.map((item) => [item.pin.digest, item.text]));
  return loadCatalog(
    manifests.map((item) => item.pin),
    {
      read: (pin) => {
        signal.throwIfAborted();
        const cached = textByPin.get(pin.digest);
        return Promise.resolve(cached === undefined ? undefined : new TextEncoder().encode(cached));
      },
    },
  );
}
