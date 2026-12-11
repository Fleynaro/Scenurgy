import { ContractFault } from "@scenurgy/contracts";
import type { RequirementEditor } from "@scenurgy/world-host/requirement-editor";

type Field = ReturnType<RequirementEditor["describe"]>["operands"][number];

/** @param parent - Owned field group. @param name - Accessible visible label. @param element -
 * Browser-native control retained by the caller to read input. Side effects are DOM-only. */
function label(parent: HTMLElement, name: string, element: HTMLElement): void {
  const wrapper = document.createElement("label");
  wrapper.textContent = name;
  wrapper.append(element);
  parent.append(wrapper);
}

/** @param group - Detached/empty container owned by this argument. @param field - Scoped schema
 * and exact initial value. @param index - Operand order, preserved through gateway admission.
 * @returns A lexical JSON reader. Unsupported complex expressions remain editable in full. */
export function renderOperand(group: HTMLElement, field: Field, index: number): () => string {
  const title = "Argument " + String(index + 1) + " · " + field.domain,
    spec = field.input;
  if (spec.kind === "choice") {
    const select = document.createElement("select");
    select.add(new Option("Select a value", ""));
    for (const item of spec.choices) select.add(new Option(item.label, item.value));
    select.value = spec.value;
    label(group, title, select);
    return () => select.value;
  }
  if (spec.kind === "json") {
    const textarea = document.createElement("textarea");
    textarea.rows = 3;
    textarea.maxLength = 65536;
    textarea.value = spec.value;
    textarea.spellcheck = false;
    label(group, title + " (JSON expression)", textarea);
    return () => textarea.value;
  }
  const input = document.createElement("input");
  input.value = spec.value;
  input.maxLength = spec.kind === "number" ? 1024 : 4096;
  label(group, title, input);
  if (spec.kind === "text") return () => JSON.stringify(input.value);
  input.inputMode = "decimal";
  const unit = document.createElement("select");
  unit.add(new Option("Implicit (" + (spec.units[0] ?? "scalar") + ")", ""));
  for (const symbol of spec.units) unit.add(new Option(symbol, symbol));
  unit.value = spec.unit;
  label(group, "Argument " + String(index + 1) + " unit", unit);
  return () => {
    // This control represents one number. Its text may never become JSON member syntax,
    // and conversion through input.valueAsNumber would destroy exact authored decimals.
    if (!/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/u.test(input.value))
      throw new ContractFault(
        "InvalidRequirement",
        "/args/" + String(index),
        "Enter a JSON decimal number.",
      );
    return unit.value
      ? '{"value":' + input.value + ',"unit":' + JSON.stringify(unit.value) + "}"
      : input.value;
  };
}
