import { quantityUnits } from "@scenurgy/contracts";
import type { OperandSchema } from "@scenurgy/contracts";
import type { GraphInput, graphOptions } from "./graphs";
import { fields, readWire } from "./wire";

/** @param wire - Exact, admitted base draft. @returns Roles and typed geometry references
 * declared here; the widget never synthesizes a World entity or an undeclared shape. */
export function referenceOptions(wire: ReturnType<typeof readWire>) {
  const roles = Array.isArray(wire.value.entities)
    ? wire.value.entities.flatMap((item: unknown) => {
        const role = fields(item, "/entities");
        return typeof role.id === "string" ? [role.id] : [];
      })
    : [];
  const shapes = Object.entries(fields(wire.value.shapes ?? {}, "/shapes")).map(([id, shape]) => ({
    id,
    kind: fields(shape, "/shapes/" + id).kind,
  }));
  return { roles, shapes };
}

/** Controls for one concrete domain; exact JSON remains available for expressions,
 * binders and direct values that cannot be represented by a simple literal control. */
type OperandInput =
  | GraphInput
  | { kind: "number"; value: string; unit: string; units: readonly string[] }
  | { kind: "choice"; value: string; choices: readonly { value: string; label: string }[] }
  | { kind: "text"; value: string }
  | { kind: "json"; value: string };

/** @param domain - Ordered operation argument schema. @param raw - Original exact argument, if editing.
 * @param graphs - Lazily indexed private and shared graph references.
 * @param refs - Names declared by this exact request. @returns A lossless initial editor.
 * Complex terms are kept intact, never coerced into the first selector choice. */
export function operandInput(
  domain: OperandSchema,
  raw: string | undefined,
  refs: ReturnType<typeof referenceOptions>,
  graphs: () => ReturnType<typeof graphOptions>,
): OperandInput {
  const wire = raw === undefined ? undefined : readWire('{"arg":' + raw + "}");
  const arg = wire?.value.arg;
  const record =
    arg !== null && typeof arg === "object" && !Array.isArray(arg)
      ? fields(arg, "/arg")
      : undefined;
  if (domain.kind === "number") {
    const units = quantityUnits(domain.dimension ?? "dimensionless");
    if (arg === undefined || typeof arg === "number")
      return { kind: "number", value: raw ?? "", unit: "", units };
    if (record && typeof record.unit === "string" && typeof record.value === "number" && wire)
      return {
        kind: "number",
        value: wire.encode(record.value, "/arg/value"),
        unit: record.unit,
        units,
      };
  }
  if (domain.kind === "text" && (arg === undefined || typeof arg === "string"))
    return { kind: "text", value: arg ?? "" };
  if (domain.kind === "graph") {
    const data = graphs();
    if (raw === undefined || data.choices.some((c) => c.value === raw))
      return { kind: "graph", value: raw ?? "", ...data };
    return { kind: "json", value: raw };
  }
  const choices: { value: string; label: string }[] = [];
  if (domain.kind === "entity")
    for (const ref of refs.roles) choices.push({ value: JSON.stringify({ ref }), label: ref });
  if (domain.kind === "boolean")
    for (const label of ["true", "false"]) choices.push({ value: label, label });
  if (domain.kind === "geometry" || domain.kind === "field") {
    for (const shape of refs.shapes) {
      const kind = shape.kind === "field" || shape.kind === "graph" ? shape.kind : "geometry";
      if (kind === domain.kind)
        choices.push({ value: JSON.stringify({ shape: shape.id }), label: shape.id });
    }
  }
  const selected = choices.find((c) => c.value === raw);
  if (choices.length && (raw === undefined || selected))
    return { kind: "choice", value: selected?.value ?? "", choices };
  return { kind: "json", value: raw ?? "" };
}
