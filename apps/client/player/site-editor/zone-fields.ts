import type { SiteLayer, SiteSketch, ZoneField } from "@scenurgy/settlement-pack";
import { button, choices, element, labeled, numberInput } from "./controls";
import type { LinkedScopes } from "./linked-scopes";
import type { EditPorts } from "./objects";
import { binaryLayer, layers } from "./sketch";

/** @param sketch - Ordinary undoable editor snapshot.
 * @param zone - Identity of an existing displayed polygon.
 * @param layer - Only this channel is authored or released.
 * @param value - Zero is an explicit requirement; omission releases a default.
 * @returns A replacement in the original order (constraint identities depend
 * on this order). Never project the result back into the point paint list. */
export function changeZoneField(
  sketch: SiteSketch,
  zone: string,
  layer: SiteLayer,
  value?: number,
): SiteSketch {
  if (!sketch.zones?.some((z) => z.id === zone)) throw Error("Choose a region.");
  const { zoneFields: rules = [], ...other } = sketch;
  const index = rules.findIndex((r) => r.zone === zone && r.layer === layer);
  if (rules[index]?.value === value) return sketch;
  if (value === undefined) {
    const kept = rules.filter((_, i) => i !== index);
    return kept.length ? { ...other, zoneFields: kept } : other;
  }
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1 ||
    (binaryLayer(layer) && !Number.isInteger(value))
  ) {
    throw Error(
      binaryLayer(layer)
        ? "Use 1 for present or 0 for absent."
        : "Enter a default between 0 and 1.",
    );
  }
  const next: ZoneField = { zone, layer, value };
  return {
    ...sketch,
    zoneFields: index === -1 ? [...rules, next] : rules.map((row, i) => (i === index ? next : row)),
  };
}

/** @param ports - The same edit and history stack as the brush.
 * @param linked - Independent hard assignments stay owned by their original editor.
 * @returns A compact inspector; changing the viewed layer alone never authors a value. */
export function zoneInspector(ports: EditPorts, linked: LinkedScopes) {
  const panel = element("details", undefined, "site-zone-fields"),
    title = element("summary");
  const hint = element(
    "p",
    "The default moves with the region. A smaller region wins if all its cells are inside. Paint overrides only its own layer. Dots mark inherited values.",
  );
  const fields = element("div", undefined, "site-fields"),
    actions = element("div", undefined, "site-actions");
  const report = element("p");
  report.setAttribute("role", "status");
  report.setAttribute("aria-label", "Region assignments");
  const channel = choices(layers),
    value = numberInput(0, 1, 1, 1);
  channel.value = "forest";
  let zone: string | undefined;
  const apply = (level?: number) => {
    const id = zone;
    if (!id) return;
    const key = channel.value as SiteLayer;
    ports.edit((s) => changeZoneField(s, id, key, level));
  };
  const set = button("Set region default", () => {
    apply(value.valueAsNumber);
  });
  const release = button("Release region default", () => {
    apply();
  });
  let displayed: { id: string; key: SiteLayer; value: number | undefined } | undefined;
  const refresh = (id: string | undefined) => {
    zone = id;
    panel.hidden = !id;
    if (!id) {
      displayed = undefined;
      return;
    }
    const rules = linked.project(ports.read()).zoneFields?.filter((f) => f.zone === id) ?? [];
    const key = channel.value as SiteLayer;
    const current = rules.find((f) => f.layer === key);
    const locked = linked.field(id, key);
    title.textContent = "Region defaults · " + String(rules.length);
    report.textContent =
      rules
        .map(
          (r) =>
            layers[r.layer] +
            " " +
            String(r.value) +
            (linked.field(id, r.layer) ? " (structured editor)" : ""),
        )
        .join(" · ") || "No defaults assigned.";
    // Native stepping helps binary inputs. Keep every authored decimal for
    // weighted layers; changing a different rule must never round this one.
    value.step = binaryLayer(key) ? "1" : "any";
    // Preserve unfinished input while the user inspects an unrelated cell.
    if (displayed?.id !== id || displayed.key !== key || displayed.value !== current?.value) {
      value.value = current ? String(current.value) : "";
      displayed = { id, key, value: current?.value };
    }
    value.placeholder = binaryLayer(key) ? "0 or 1" : "0–1";
    value.disabled = set.disabled = locked;
    release.disabled = !current || locked;
  };
  channel.addEventListener("change", () => {
    refresh(zone);
  });
  fields.append(labeled("Default layer", channel), labeled("Default value", value));
  actions.append(set, release);
  panel.append(title, hint, report, fields, actions);
  return { panel, refresh };
}
