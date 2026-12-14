import {
  ContractFault,
  decodeStrictJson,
  GenerationGateway,
  freezeData,
} from "@scenurgy/contracts";
import type { Catalog, GenerationAuthority, SymbolDefinition } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import {
  checkGraphEdit,
  composeGraphs,
  graphOptions,
  type GraphEdit,
  type GraphIssue,
} from "./graphs";
export type { GraphEdit, GraphInput } from "./graphs";
import { roleEditor } from "./roles";
import { referenceOptions, operandInput } from "./operands";
import { fields, readWire, reject, wireLimits, writeMembers } from "./wire";

/** User-controlled operand fragments and priority, before strict wire/gateway validation. */
export interface RequirementEdit {
  /** Absent to append, otherwise identifies the existing constraint in the captured snapshot. */
  readonly replace?: string;
  /** Required request-local identity, which may be referenced by commitment groups. */
  readonly id: string;
  /** Catalog operation or scoped alias; never an executable provider ID. */
  readonly op: string;
  /** Ordered operand fragments, preserving exact decimal input. */
  readonly args: readonly (string | GraphEdit)[];
  /** Hard and default terms have no ranking fields. Soft weights use raw JSON number tokens. */
  readonly priority:
    | { readonly strength: "hard" | "default" }
    | { readonly strength: "soft"; readonly tier: string; readonly weight: string };
}
/** @param definition - Scoped catalog registration. @returns Whether a checked call could
 * produce a predicate, including a type variable whose result unifies to boolean. */
function predicate(definition: SymbolDefinition): boolean {
  const result = definition.signature?.result;
  return (
    result?.kind === "boolean" ||
    (result?.kind === "variable" && result.allowed.includes("boolean"))
  );
}

/** @param command - Ordinary current form or advanced request. @param catalog - Installed, pinned metadata.
 * @param authority - Independently retained grant. @param observe - Optional bounded host diagnostics.
 * @param graphIssue - Optional installed diagnostics on admitted graph operands.
 * @returns A read-only editing session. Every application rebuilds and re-admits a detached candidate,
 * preserving unrelated advanced constraints, commitment groups, scope and numeric spelling. */
export async function openRequirementEditor(
  command: string,
  catalog: Catalog,
  authority: GenerationAuthority,
  observe?: (phase: string) => OperationObservation,
  graphIssue?: GraphIssue,
) {
  const catalogId = authority.catalogId;
  const gate = new GenerationGateway(catalog, authority, observe ? { start: observe } : undefined);
  const admitted = await gate.admit(command);
  if (admitted.kind !== "Admitted") return reject("Expected generation draft", "/op");
  // Reuse the gateway’s frozen context for later discovery and schema lookup. A caller
  // retaining its original input object cannot broaden a live editor between awaits.
  const ir = admitted.ir;
  const scope = ir.context;
  let graphs: ReturnType<typeof graphOptions> | undefined;
  const wire = readWire(command),
    refs = referenceOptions(wire);
  if (!Array.isArray(wire.value.constraints)) return reject("Expected constraints", "/constraints");
  const rows = freezeData(
    wire.value.constraints.map((item: unknown, i) => {
      const path = "/constraints/" + String(i),
        row = fields(item, path);
      if (typeof row.id !== "string" || typeof row.op !== "string" || !Array.isArray(row.args))
        return reject("Expected predicate", path);
      const strength =
        row.strength === "soft" || row.strength === "default" ? row.strength : "hard";
      return {
        id: row.id,
        op: catalog.resolve(row.op, "operation", scope, path).id,
        strength,
        args: row.args.map((arg: unknown, j) => wire.encode(arg, path + "/args/" + String(j))),
        tier: strength === "soft" ? wire.encode(row.tier, path + "/tier") : "0",
        weight: strength === "soft" ? wire.encode(row.weight, path + "/weight") : "1",
        source: wire.encode(item, path),
      };
    }),
  );
  return {
    ...roleEditor(wire, gate, catalog, scope, catalogId),
    rows,
    /** @param search - Label/alias/ID filter. @param cursor - Cursor from the same query.
     * @returns One bounded catalog page. Empty filtered pages can still have a continuation. */
    async discover(search: string, cursor?: string) {
      const page = await gate.admit({
        schemaVersion: 1,
        op: "Catalog.Discover",
        catalog: catalogId,
        setting: scope.setting,
        kind: "operation",
        limit: 32,
        search,
        ...(cursor ? { cursor } : {}),
      });
      if (
        page.kind !== "Discovery" ||
        page.page.lock !== catalog.lock ||
        page.page.setting !== scope.setting
      )
        return reject("Catalog discovery unavailable", "/catalog");
      return {
        operations: page.page.symbols.filter(predicate).map((s) => ({ id: s.id, label: s.label })),
        next: page.page.next,
      };
    },
    /** @param name - Chosen catalog operation. @param values - Optional captured argument fragments.
     * @returns Its actual schema, descriptions and appropriate literal/role/shape inputs. */
    describe(name: string, values: readonly string[] = []) {
      const def = catalog.resolve(name, "operation", scope, "/op");
      if (!predicate(def) || !def.signature) return reject("Select a predicate", "/op");
      return {
        id: def.id,
        label: def.label,
        schema: catalog.operationSchema(def.id, scope),
        operands: def.signature.args.map((domain, i) => ({
          domain:
            domain.kind === "variable"
              ? domain.allowed.join(" / ")
              : domain.kind === "number" && domain.dimension
                ? domain.dimension
                : domain.kind,
          input: def.signature?.binder
            ? ({ kind: "json", value: values[i] ?? "" } as const)
            : operandInput(
                domain,
                values[i],
                refs,
                () => (graphs ??= freezeData(graphOptions(wire, ir))),
              ),
        })),
      };
    },
    /** @param edit - One explicit append or replacement from this dialog.
     * @returns Admitted full wire and hash. A bad operand or stale identity cannot modify the base. */
    async apply(edit: RequirementEdit) {
      let span: OperationObservation | undefined;
      try {
        span = observe?.("player.requirement.validate");
      } catch {
        /* Diagnostics cannot authorize or refuse an edit. */
      }
      let ok = false;
      try {
        const path = "/constraints";
        if (
          edit.args.length > wireLimits.maxArrayItems ||
          edit.id.length > 128 ||
          edit.op.length > 256
        )
          throw new ContractFault("BudgetExceeded", path, "Requirement edit exceeds host bounds");
        const index =
          edit.replace === undefined
            ? rows.length
            : rows.findIndex((row) => row.id === edit.replace);
        if (index < 0) return reject("Original requirement unavailable", path);
        const location = path + "/" + String(index);
        const priority = edit.priority;
        const id = edit.id;
        const def = catalog.resolve(edit.op, "operation", scope, location + "/op");
        const original = rows[index];
        const { args, shapes } = composeGraphs(
          wire,
          def,
          original?.op === def.id ? original.args : undefined,
          edit.args,
        );
        const fragments =
          priority.strength === "soft" ? [...args, priority.tier, priority.weight] : args;
        if (
          fragments.length > wireLimits.maxArrayItems ||
          fragments.reduce((size, part) => size + part.length, 0) > wireLimits.maxBytes
        )
          throw new ContractFault("BudgetExceeded", path, "Operand input exceeds editor budget");
        for (const [i, part] of fragments.entries()) {
          // Each editor supplies exactly one JSON value. Never join unchecked text that
          // could close an argument list and inject a second requirement or envelope field.
          try {
            decodeStrictJson(part, wireLimits);
          } catch (error) {
            if (error instanceof ContractFault)
              throw new ContractFault(
                error.code,
                location +
                  (i < edit.args.length
                    ? "/args/" + String(i)
                    : i === edit.args.length
                      ? "/tier"
                      : "/weight") +
                  error.path,
                error.message,
              );
            throw error;
          }
        }
        const value = writeMembers([
          ["id", JSON.stringify(edit.id)],
          ["op", JSON.stringify(edit.op)],
          ["args", "[" + args.join(",") + "]"],
          ["strength", JSON.stringify(priority.strength)],
          ...(priority.strength === "soft"
            ? ([
                ["tier", priority.tier],
                ["weight", priority.weight],
              ] as const)
            : []),
        ]);
        const constraints = rows.map((row) => (row.id === edit.replace ? value : row.source));
        if (edit.replace === undefined) constraints.push(value);
        const members = Object.entries(wire.value)
          .filter(([key]) => !shapes || key !== "shapes")
          .map(
            ([key, node]) =>
              [
                key,
                key === "constraints"
                  ? "[" + constraints.join(",") + "]"
                  : wire.encode(node, "/" + key),
              ] as const,
          );
        if (shapes) members.push(["shapes", shapes]);
        const candidate = writeMembers(members);
        const checked = await gate.admit(candidate);
        if (checked.kind !== "Admitted") return reject("Expected generation request", "/op");
        if (graphIssue) checkGraphEdit(checked.ir, id, graphIssue);
        ok = true;
        return { command: candidate, hash: checked.hash };
      } finally {
        try {
          span?.finish(ok ? "ok" : "error");
        } catch {
          /* Preserve the gateway result. */
        }
      }
    },
  };
}
export type RequirementEditor = Awaited<ReturnType<typeof openRequirementEditor>>;

export { linkRequirements } from "./linked";
