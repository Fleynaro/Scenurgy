import { playerCapabilities } from "./capabilities/registry";
import type { PlayerCapability } from "./capabilities/contract";

/** @param selector - Host-owned menu choice (not a free-form provider identifier).
 * @param group - Container for the active requirements only, so inactive fields do not
 * silently submit stale numbers or block keyboard form validation.
 * @returns Active trusted capability and a detached snapshot of its current field values. */
export function bindCapabilityForm(selector: HTMLSelectElement, group: HTMLElement) {
  const entries = new Map(playerCapabilities.map((c) => [c.id, c]));
  if (entries.size !== playerCapabilities.length || entries.size === 0)
    throw Error("Invalid player capability registry");
  const fields = new Map<string, HTMLInputElement | HTMLSelectElement>();
  for (const capability of entries.values())
    selector.add(new Option(capability.title, capability.id));
  const current = (): PlayerCapability => {
    const candidate = entries.get(selector.value);
    if (!candidate) throw Error("Unknown player capability");
    return candidate;
  };
  const update = () => {
    fields.clear();
    const controls = document.createDocumentFragment();
    const explanation = document.createElement("p");
    explanation.textContent = current().requirementsHint;
    controls.append(explanation);
    for (const parameter of current().parameters) {
      if (fields.has(parameter.id)) throw Error("Duplicate player parameter");
      const label = document.createElement("label");
      label.textContent = parameter.label;
      label.htmlFor = parameter.id;
      const field = parameter.choices
        ? document.createElement("select")
        : document.createElement("input");
      if (field instanceof HTMLSelectElement) {
        for (const option of parameter.choices ?? []) field.add(new Option(option, option));
      } else {
        field.inputMode = "decimal";
        field.maxLength = 16;
        field.required = true;
      }
      field.id = parameter.id;
      field.name = parameter.id;
      field.value = parameter.initial;
      // Use text nodes / explicit properties, never HTML strings or dynamic imports from input.
      label.append(field);
      controls.append(label);
      fields.set(parameter.id, field);
    }
    group.replaceChildren(controls);
  };
  update();
  selector.addEventListener("change", update);
  return {
    current,
    values: () => new Map([...fields].map(([id, field]) => [id, field.value])),
  };
}
