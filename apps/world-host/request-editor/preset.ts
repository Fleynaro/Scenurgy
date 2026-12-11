import { GenerationGateway, parseWorldSeed } from "@scenurgy/contracts";
import type { Catalog, DurableId, GenerationAuthority } from "@scenurgy/contracts";
import { editableMembers, fields, readWire, reject, wireLimits, writeMembers } from "./wire";

/** Hard bound before the browser allocates a file reading buffer or a Blob. */
export const maxPresetBytes = wireLimits.maxBytes;
const format = "Scenurgy.GenerationPreset";
const required = ["entities", "constraints", "commit", "extent"];
const optional = ["shapes", "rules", "contexts", "overrides", "expectedRevision", "seed"];

/** @param input - Detached request intent. @param location - Source pointer for diagnostics.
 * A pinned entity identity belongs to one World; silently removing that binding would change intent. */
function requirePortableIntent(input: Record<string, unknown>, location: string): void {
  if (!Array.isArray(input.entities)) reject("Expected role declarations", location + "/entities");
  for (const [i, role] of input.entities.entries()) {
    const path = location + "/entities/" + String(i);
    if (Object.hasOwn(fields(role, path), "worldRef"))
      reject("A preset cannot pin a live World entity", path + "/worldRef");
  }
  // A revision-zero precondition can be preserved across new roots. A later revision
  // names unavailable history; dropping it could turn a refused command into a success.
  if (input.expectedRevision !== undefined && input.expectedRevision !== 0)
    reject("Expected revision is unavailable on a fresh World", location + "/expectedRevision");
}

/** @param command - Exact director or form command. @param catalog - Installed package metadata.
 * @param authority - Independently held player grant. @returns A versioned, offline file
 * containing only portable intent and reproducibility pins, after ordinary admission. */
export async function exportGenerationPreset(
  command: string,
  catalog: Catalog,
  authority: GenerationAuthority,
): Promise<string> {
  if ((await new GenerationGateway(catalog, authority).admit(command)).kind !== "Admitted")
    reject("Expected a generation request", "/op");
  const wire = readWire(command);
  requirePortableIntent(wire.value, "");
  const intent = editableMembers(wire);
  // Distinguish omitted seed/revision from an explicit assertion. defaultSeed separately
  // records the effective root seed even when the author chose to omit the wire assertion.
  for (const key of ["seed", "expectedRevision"])
    if (Object.hasOwn(wire.value, key)) intent.push([key, wire.encode(wire.value[key], "/" + key)]);
  const result = writeMembers([
    ["schemaVersion", "1"],
    ["kind", JSON.stringify(format)],
    ["catalogLock", JSON.stringify(catalog.lock)],
    ["setting", JSON.stringify(authority.context.setting)],
    ["defaultSeed", JSON.stringify(authority.seed)],
    ["intent", writeMembers(intent)],
  ]);
  // Validate the finished envelope too: copying an admitted near-limit command into a
  // different container can change its byte size, structural depth and numeric path budget.
  readGenerationPreset(result);
  return result;
}

/** @param source - Original UTF-8 decoded file contents. @returns Verified header and a
 * rebinder that holds private, lossless file data. Header fields select installed metadata
 * only; the caller must authorize a new root independently before rebinding. */
export function readGenerationPreset(source: string) {
  const wire = readWire(source),
    file = fields(wire.value, "", [
      "schemaVersion",
      "kind",
      "catalogLock",
      "setting",
      "defaultSeed",
      "intent",
    ]);
  if (
    file.schemaVersion !== 1 ||
    wire.encode(file.schemaVersion, "/schemaVersion") !== "1" ||
    file.kind !== format
  )
    reject("Unsupported preset format", "/schemaVersion");
  if (typeof file.catalogLock !== "string" || !/^[0-9a-f]{64}$/u.test(file.catalogLock))
    reject("Invalid catalog lock", "/catalogLock");
  if (typeof file.setting !== "string") reject("Invalid setting", "/setting");
  if (typeof file.defaultSeed !== "string")
    reject("Expected canonical decimal seed text", "/defaultSeed");
  const seed = parseWorldSeed(file.defaultSeed, "/defaultSeed");
  const intent = fields(file.intent, "/intent");
  if (
    required.some((k) => !Object.hasOwn(intent, k)) ||
    Object.keys(intent).some((k) => !required.includes(k) && !optional.includes(k))
  )
    reject("Unexpected or missing portable intent member", "/intent");
  requirePortableIntent(intent, "/intent");
  const extent = fields(intent.extent, "/intent/extent", ["unit", "min", "max"]);
  const lock = file.catalogLock,
    setting = file.setting;
  return {
    seed,
    lock,
    /** @param catalog - Exact installed catalog. @param authority - Freshly allocated root
     * with matching seed/setting. @param commandId - New, host-owned idempotency identity.
     * @returns Original intent in a freshly admitted envelope, or an explicit refusal. */
    async rebind(catalog: Catalog, authority: GenerationAuthority, commandId: DurableId) {
      if (catalog.lock !== lock || authority.context.setting !== setting || authority.seed !== seed)
        reject("Preset requires its original catalog, setting and seed", "/catalogLock");
      const scope = writeMembers([
        ["frame", JSON.stringify(authority.scope.frame)],
        ...Object.entries(extent).map(([k, v]): [string, string] => [
          k,
          wire.encode(v, "/intent/extent/" + k),
        ]),
      ]);
      const command = writeMembers([
        ["schemaVersion", "1"],
        ["op", '"World.Generate"'],
        ["commandId", JSON.stringify(commandId)],
        ["world", JSON.stringify(authority.world)],
        ["timeline", JSON.stringify(authority.timeline)],
        ["catalog", JSON.stringify(authority.catalogId)],
        ["context", JSON.stringify(authority.context)],
        ["scope", scope],
        ...Object.entries(intent)
          .filter(([k]) => k !== "extent")
          .map(([k, v]): [string, string] => [k, wire.encode(v, "/intent/" + k)]),
      ]);
      const result = await new GenerationGateway(catalog, authority).admit(command);
      if (result.kind !== "Admitted") reject("Expected admitted preset", "/op");
      return { command, hash: result.hash };
    },
  };
}
