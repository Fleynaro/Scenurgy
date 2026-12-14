import { parseLocalId } from "@scenurgy/contracts";
import type { Catalog, CatalogScope, GenerationGateway } from "@scenurgy/contracts";
import { fields, type readWire, reject, writeMembers } from "./wire";

/** Request-local edits; no member contains a World entity ID, writer grant or provider name. */
export type RoleEdit =
  | { readonly kind: "add"; readonly id: string; readonly type: string }
  | { readonly kind: "remove"; readonly id: string }
  | { readonly kind: "rename"; readonly id: string; readonly name: string };

/** @param wire - Already admitted snapshot with exact lexical number tokens.
 * @param gate - Same independently fenced entry gateway as the constraint editor.
 * @param catalog - Installed metadata, without loading any type-specific builder.
 * @param scope - Frozen setting from the admitted IR. @param catalogId - Host discovery coordinate.
 * @returns Detached role list, paged type discovery and whole-draft admission of one edit. */
export function roleEditor(
  wire: ReturnType<typeof readWire>,
  gate: GenerationGateway,
  catalog: Catalog,
  scope: CatalogScope,
  catalogId: string,
) {
  if (!Array.isArray(wire.value.entities)) return reject("Expected local roles", "/entities");
  const records = wire.value.entities.map((role: unknown, i) => {
    const path = "/entities/" + String(i),
      value = fields(role, path);
    const id = parseLocalId(value.id, path + "/id");
    if (typeof value.type !== "string") return reject("Expected an entity type", path + "/type");
    const type = catalog.resolve(value.type, "type", scope, path + "/type");
    return { id, label: type.label, path, value, raw: wire.encode(role, path) };
  });
  return {
    roles: Object.freeze(records.map(({ id, label }) => Object.freeze({ id, label }))),
    /** @param search - Label or symbol filter. @param cursor - Continuation for this exact search.
     * @returns One bounded, metadata-only page scoped by the current editor. */
    async types(search: string, cursor?: string) {
      const result = await gate.admit({
        schemaVersion: 1,
        op: "Catalog.Discover",
        catalog: catalogId,
        setting: scope.setting,
        kind: "type",
        search,
        limit: 32,
        ...(cursor ? { cursor } : {}),
      });
      if (
        result.kind !== "Discovery" ||
        result.page.lock !== catalog.lock ||
        result.page.setting !== scope.setting
      )
        return reject("Type discovery unavailable", "/catalog");
      return {
        types: result.page.symbols.map((s) => ({ id: s.id, label: s.label })),
        next: result.page.next,
      };
    },
    /** @param change - Explicit add, rename or removal. @returns Re-admitted original envelope.
     * References in constraints, rules, overrides and commitments are never deleted or guessed.
     * A rename/removal that leaves a dangling reference fails before the current draft changes. */
    async applyRole(change: RoleEdit) {
      const id = parseLocalId(change.id, "/entities/id"),
        original = records.findIndex((r) => r.id === id);
      const entities = records.map((r) => r.raw);
      if (change.kind === "add") {
        if (original !== -1) return reject("A role already uses this ID", "/entities/id");
        const type = catalog.resolve(change.type, "type", scope, "/entities/type");
        entities.push(JSON.stringify({ id, type: type.id, reuse: "new" }));
      } else {
        const record = records[original];
        if (!record) return reject("Role is no longer in this draft", "/entities/id");
        if (change.kind === "remove") entities.splice(original, 1);
        else {
          const name = parseLocalId(change.name, "/entities/id");
          if (records.some((r, i) => i !== original && r.id === name))
            return reject("A role already uses this ID", "/entities/id");
          entities[original] = writeMembers(
            Object.entries(record.value).map(([key, value]) => [
              key,
              key === "id" ? JSON.stringify(name) : wire.encode(value, record.path + "/" + key),
            ]),
          );
        }
      }
      const candidate = writeMembers(
        Object.entries(wire.value).map(([key, value]) => [
          key,
          key === "entities" ? "[" + entities.join(",") + "]" : wire.encode(value, "/" + key),
        ]),
      );
      const admitted = await gate.admit(candidate);
      if (admitted.kind !== "Admitted") return reject("Expected generation draft", "/op");
      return { command: candidate, hash: admitted.hash };
    },
  };
}
