import type { SiteSketch, SketchCrossing } from "@scenurgy/settlement-pack";
import { button, element, labeled } from "./controls";
import type { EditPorts } from "./objects";

/** @param ports - The existing checked, undoable composition writer. Unlike
 * the shared river crossing, each bridge can own several intersecting masks.
 * @returns Explicit controls for the opt-in distinct crossing contract.
 * Picking a region never pins a station or selects a road on the author's behalf. */
export function createBridgeControls({ read, edit }: EditPorts) {
  const panel = element("section", undefined, "site-district-panel site-bridges");
  const fields = element("div", undefined, "site-fields");
  const current = element("select"),
    river = element("select"),
    region = element("select");
  const name = element("input");
  name.maxLength = 128;
  const hint = element("p");
  hint.setAttribute("role", "status");
  hint.setAttribute("aria-label", "Bridge scope");
  const selected = () => read().decks?.find((d) => d.id === current.value);
  const replace = (next?: SketchCrossing) => {
    const prior = read(),
      old = selected();
    edit((s) => {
      const decks = (s.decks ?? []).flatMap((d) => (d === old ? (next ? [next] : []) : [d]));
      if (!old && next) decks.push(next);
      if (!old || old.id === next?.id) return { ...s, decks };
      if (!next && s.links.some((l) => l.via === old.id))
        throw Error("Remove the walks that require this bridge before deleting it.");
      // A deliberate rename updates the paired walk atomically. Changing
      // the river is a different obligation, never an alias for a rename.
      return {
        ...s,
        decks,
        ...(next && {
          links: s.links.map((l) =>
            l.kind === "connect" && l.via === old.id ? { ...l, via: next.id } : l,
          ),
        }),
      };
    });
    if (prior === read()) return;
    current.value = next?.id ?? "";
    choose();
  };
  const save = button("Add bridge", () => {
    const d = selected();
    replace({
      id: name.value.trim(),
      river: d?.river ?? river.value,
      zones: d?.zones ?? [region.value],
    });
  });
  const assign = button("Intersect region", () => {
    const d = selected();
    if (!d) return;
    const zones = d.zones.includes(region.value)
      ? d.zones.filter((z) => z !== region.value)
      : [...d.zones, region.value];
    replace({ ...d, zones });
  });
  const remove = button("Remove bridge", () => {
    replace();
  });
  const present = () => {
    const d = selected(),
      inside = d?.zones.includes(region.value);
    river.disabled = !!d || !river.value;
    region.disabled = !region.value;
    save.textContent = d ? "Rename bridge" : "Add bridge";
    save.disabled =
      !river.value || !region.value || !name.value.trim() || name.value.trim() === d?.id;
    assign.hidden = remove.hidden = !d;
    assign.disabled = !region.value || !!(inside && d?.zones.length === 1);
    assign.textContent = inside ? "Release bridge region" : "Intersect region";
    hint.textContent = d
      ? d.id +
        " over " +
        d.river +
        " · Entire span and both landings in " +
        d.zones.join(" ∩ ") +
        "."
      : !river.value || !region.value
        ? "Add a named river and draw a region to begin."
        : "Each bridge needs its own crossing. The solver chooses where it fits in the region.";
  };
  function choose() {
    const d = selected();
    name.value = d?.id ?? "";
    if (d) river.value = d.river;
    present();
  }
  const fill = (menu: HTMLSelectElement, ids: readonly string[], first?: string) => {
    const prior = menu.value;
    menu.replaceChildren(
      ...(first ? [new Option(first, "")] : []),
      ...ids.map((id) => new Option(id, id)),
    );
    if (ids.includes(prior)) menu.value = prior;
  };
  let previous: SiteSketch | undefined;
  const refresh = () => {
    const s = read();
    if (
      previous &&
      s.features === previous.features &&
      s.decks === previous.decks &&
      s.zones === previous.zones
    )
      return;
    const id = current.value;
    previous = s;
    fill(
      current,
      (s.decks ?? []).map((d) => d.id),
      "New bridge",
    );
    fill(
      river,
      (s.features ?? []).filter((f) => f.kind === "river").map((f) => f.id),
    );
    fill(
      region,
      (s.zones ?? []).map((z) => z.id),
    );
    if (id !== current.value || !!id) choose();
    else present();
  };
  current.addEventListener("change", choose);
  region.addEventListener("change", present);
  name.addEventListener("input", present);
  const actions = element("div", undefined, "site-actions");
  fields.append(
    labeled("Distinct bridge", current),
    labeled("Bridge name", name),
    labeled("Bridge river", river),
    labeled("Bridge region", region),
  );
  actions.append(save, assign, remove);
  panel.append(element("h3", "Distinct bridges"), fields, hint, actions);
  return { panel, refresh };
}
