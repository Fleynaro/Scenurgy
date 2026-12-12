import { playerCapabilities } from "./capabilities/registry";
import type { LinkedPlayerFields, PlayerCapability, PlayerFields } from "./capabilities/contract";

/** @param selector - Host-owned menu choice (not a free-form provider identifier).
 * @param group - Container for the active requirements only, so inactive fields do not
 * silently submit stale numbers or block keyboard form validation.
 * @returns Active trusted capability and a detached snapshot of its current field values. */
export function bindCapabilityForm(selector: HTMLSelectElement, group: HTMLElement) {
  const entries = new Map(playerCapabilities.map((c) => [c.id, c]));
  if (entries.size !== playerCapabilities.length || entries.size === 0)
    throw Error("Invalid player capability registry");
  let fields = new Map<string, () => string>();
  for (const capability of entries.values())
    selector.add(new Option(capability.title, capability.id));
  let attached: PlayerCapability | undefined;
  // Reopening a fully editable command after removing a linked row must detach the
  // previous author, but retain the exact catalog edition selected by the user.
  const registrations = new WeakMap<PlayerCapability, PlayerCapability>();
  const installed = (): PlayerCapability => {
    const candidate = entries.get(selector.value);
    if (!candidate) throw Error("Unknown player capability");
    return candidate;
  };
  const current = () => attached ?? installed();
  const update = (
    values?: PlayerFields,
    link?: { capability: PlayerCapability; fields?: LinkedPlayerFields },
  ) => {
    // Only an installed, hash-checked adapter can attach a re-authoring function. A
    // preset, world switch or replacement prompt starts a clean independent session.
    const base = link ? (registrations.get(link.capability) ?? link.capability) : undefined;
    attached = base;
    if (base && link?.fields) {
      attached = {
        ...base,
        parameters: link.fields.parameters ?? base.parameters,
        author: link.fields.author,
      };
      registrations.set(attached, base);
    }
    const next = new Map<string, () => string>();
    const controls = document.createDocumentFragment();
    const explanation = document.createElement("p");
    explanation.textContent = current().requirementsHint;
    controls.append(explanation);
    if (link?.fields) {
      const section = document.createElement("details"),
        title = document.createElement("summary"),
        help = document.createElement("p");
      section.className = "linked-requirements";
      title.textContent = "Linked requirements (" + String(link.fields.descriptors.length) + ")";
      help.textContent =
        "These additional requirements remain active when you edit the map. Use Edit structured requirements or Director JSON to change them.";
      section.append(title, help);
      for (const d of link.fields.descriptors) {
        const label = document.createElement("strong"),
          code = document.createElement("pre");
        label.textContent = d.name;
        code.textContent = d.text;
        section.append(label, code);
      }
      controls.append(section);
    }
    for (const parameter of current().parameters) {
      const initial = values?.get(parameter.id) ?? parameter.initial;
      if (next.has(parameter.id)) throw Error("Duplicate player parameter");
      if (parameter.control) {
        const region = document.createElement("section");
        region.id = parameter.id;
        region.setAttribute("aria-label", parameter.label);
        next.set(parameter.id, parameter.control(region, initial));
        controls.append(region);
        continue;
      }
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
      field.value = initial;
      // Use text nodes / explicit properties, never HTML strings or dynamic imports from input.
      label.append(field);
      controls.append(label);
      next.set(parameter.id, () => field.value);
    }
    group.replaceChildren(controls);
    fields = next;
  };
  update();
  selector.addEventListener("change", () => {
    update();
  });
  return {
    current,
    installed,
    update,
    values: () => new Map([...fields].map(([id, read]) => [id, read()])),
  };
}
