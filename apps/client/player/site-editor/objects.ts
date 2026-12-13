import { createJourneyControls, tripLabel } from "./journeys";
import { parseLocalId } from "@scenurgy/contracts";
import { isSiteFacing } from "@scenurgy/settlement-pack";
import type { SketchUse, SiteLink, SiteSketch, SketchItem } from "@scenurgy/settlement-pack";
import { button, choices, element, labeled, numberInput } from "./controls";
import { addItems, relations } from "./sketch";
import type { SketchVocabulary } from "./vocabulary";

export interface EditPorts {
  readonly read: () => SiteSketch;
  /** Publish one immutable edit. The caller's exception becomes a local diagnostic. */
  readonly edit: (operation: (sketch: SiteSketch) => SiteSketch) => void;
}

/** Update the selected object and every reference to its name in a single editor change. */
export function editSketchObject(
  sketch: SiteSketch,
  id: string,
  replacement?: SketchItem,
): SiteSketch {
  if (!replacement && sketch.links.some((l) => l.along && (l.from === id || l.to === id)))
    throw Error("Release the required road section before removing a participating object.");
  const items: SketchItem[] = [];
  for (const item of sketch.items) {
    if (item.id === id) {
      if (replacement) items.push(replacement);
    } else if (item.include?.includes(id)) {
      const { include, ...group } = item;
      const members = replacement
        ? include.map((member) => (member === id ? replacement.id : member))
        : include.filter((member) => member !== id);
      items.push(members.length ? { ...group, include: members } : group);
    } else items.push(item);
  }
  // A use or style edit leaves the walk identity and unsubmitted vertex choices intact.
  if (replacement?.id === id) return { ...sketch, items };
  const links = replacement
    ? sketch.links.map((link) => ({
        ...link,
        from: link.from === id ? replacement.id : link.from,
        to: link.to === id ? replacement.id : link.to,
      }))
    : sketch.links.filter((link) => link.from !== id && link.to !== id);
  return { ...sketch, items, links };
}

/** @param ports - Local sketch edits and access to the map's pin tool.
 * @param placePin - Select the map pin tool for the current role.
 * @param selectionChanged - Cancel outstanding gestures and refresh the selected footprint outline.
 * @param vocabulary - Pinned object, goal and functional-operation metadata.
 * @returns The goal and relationship controls, currently selected role and redraw callback.
 * Names are user-owned identities, while concrete forms and abstract goals share this control. */
export function createObjects(
  ports: EditPorts,
  placePin: () => void,
  selectionChanged: () => void,
  vocabulary: SketchVocabulary,
) {
  const panel = element("div", undefined, "site-object-panel");
  const title = element("h3", "Objects & goals");
  const selected = element("select");
  const objectLabel = labeled("Selected object", selected);
  const pin = button("Place pin", placePin);
  const unpin = button("Release pin", () => {
    ports.edit((sketch) => ({
      ...sketch,
      items: sketch.items.map((item) => {
        if (item.id !== selected.value) return item;
        const { pin: previous, ...free } = item;
        return previous ? free : item;
      }),
    }));
  });
  const remove = button("Remove object", () => {
    ports.edit((sketch) => editSketchObject(sketch, selected.value));
  });
  const actions = element("div", undefined, "site-actions");
  actions.append(pin, unpin, remove);
  const add = element("details");
  add.open = true;
  const form = element("select");
  for (const [category, entries] of [
    ["Functional goals", vocabulary.goals],
    ["Explicit objects", vocabulary.forms],
  ] as const) {
    const group = element("optgroup");
    group.label = category;
    group.append(...Object.entries(entries).map(([value, label]) => new Option(label, value)));
    form.append(group);
  }
  const id = element("input");
  id.placeholder = "Automatic name";
  id.maxLength = 128;
  const quantity = numberInput(1, 80, 1, 1);
  const scope = element("select");
  const scopeField = labeled("Add within", scope);
  const addFields = element("div", undefined, "site-fields");
  const addButton = button("Add to sketch", () => {
    ports.edit((sketch) => {
      const updated = addItems(
        sketch,
        id.value.trim(),
        form.value as SketchItem["form"],
        quantity.valueAsNumber,
      );
      desiredSelection = updated.items[sketch.items.length]?.id;
      id.value = "";
      if (!scope.value) return updated;
      // A regional goal goes through the exact same general object/population controls.
      // Only the fresh identities inherit this explicit scope; old siblings stay untouched.
      return {
        ...updated,
        items: updated.items.map((item, i) =>
          i < sketch.items.length ? item : { ...item, zones: [scope.value] },
        ),
      };
    });
  });
  addFields.append(
    labeled("Goal or object", form),
    labeled("Quantity", quantity),
    labeled("New object name", id),
    scopeField,
    addButton,
  );
  add.append(element("summary", "Add objects"), addFields);

  const details = element("details");
  const rename = element("input");
  rename.maxLength = 128;
  const floor = numberInput(1, 12, 1, 1);
  floor.placeholder = "Automatic";
  const facing = vocabulary.facing
    ? choices({ "": "Automatic", north: "North", east: "East", south: "South", west: "West" })
    : undefined;
  const regionEnabled = element("input");
  regionEnabled.type = "checkbox";
  const bounds = element("div", undefined, "site-fields");
  const regionInputs = ["Minimum X", "Minimum Z", "Maximum X", "Maximum Z"].map((label) => {
    const input = numberInput(0, 47, 1, 0);
    bounds.append(labeled(label, input));
    return input;
  });
  regionEnabled.addEventListener("change", () => {
    bounds.hidden = !regionEnabled.checked;
  });
  const custom = element("input");
  custom.type = "checkbox";
  const styleInputs = element("div", undefined, "site-fields");
  const hue = numberInput(0, 360, 1, 20),
    period = numberInput(0, 1, 0.01, 0),
    richness = numberInput(0, 1, 0.01, 0.5);
  styleInputs.append(
    labeled("Object hue (°)", hue),
    labeled("Object era (0–1)", period),
    labeled("Object finish (0–1)", richness),
  );
  custom.addEventListener("change", () => {
    styleInputs.hidden = !custom.checked;
  });
  const usePanel = element("details");
  const useFields = element("div", undefined, "site-fields");
  const selectedUses = new Set<SketchUse>();
  const useBoxes = Object.entries(vocabulary.uses).map(([key, label]) => {
    const goal = key as SketchUse;
    const checkbox = element("input");
    checkbox.type = "checkbox";
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) selectedUses.add(goal);
      else selectedUses.delete(goal);
    });
    useFields.append(labeled("Request " + label, checkbox));
    return { goal, checkbox };
  });
  const useSummary = element("summary", "Functional uses");
  usePanel.append(
    useSummary,
    element("p", "Choose which activities this object must support."),
    useFields,
  );
  const objectFields = element("div", undefined, "site-fields");
  objectFields.append(labeled("Object name", rename), labeled("Floors", floor));
  if (facing) objectFields.append(labeled("Front faces", facing));
  details.append(
    element("summary", "Object settings"),
    objectFields,
    usePanel,
    labeled("Constrain the footprint to a rectangle", regionEnabled),
    bounds,
    labeled("Override world appearance", custom),
    styleInputs,
    button("Apply object settings", () => {
      ports.edit((sketch) => {
        const current = sketch.items.find((item) => item.id === selected.value);
        if (!current) throw Error("Select an object first.");
        const name = rename.value.trim();
        parseLocalId(name, "/roles");
        if (name !== current.id && sketch.items.some((item) => item.id === name))
          throw Error("An object already uses that name.");
        if (floor.value && !floor.checkValidity())
          throw Error("Enter a supported whole floor count.");
        const values = regionInputs.map((input) => input.valueAsNumber);
        const [x0 = 0, z0 = 0, x1 = 0, z1 = 0] = values;
        if (
          regionEnabled.checked &&
          (values.some((v) => !Number.isInteger(v) || v < 0 || v >= sketch.size) ||
            x1 < x0 ||
            z1 < z0)
        )
          throw Error("Use ordered grid coordinates inside the sketch for the object rectangle.");
        if (
          custom.checked &&
          [hue, period, richness].some((input) => !input.value || !input.checkValidity())
        )
          throw Error("Complete all three appearance values.");
        const desiredFacing = facing?.value;
        const replacement: SketchItem = {
          id: name,
          form: current.form,
          ...(current.terrain && { terrain: current.terrain }),
          ...(current.zones && { zones: current.zones }),
          ...(current.amount && { amount: current.amount }),
          ...(current.coverage && { coverage: current.coverage }),
          ...(current.density && { density: current.density }),
          ...(current.include && { include: current.include }),
          ...(selectedUses.size && { uses: [...selectedUses] }),
          ...(current.pin && { pin: current.pin }),
          ...(isSiteFacing(desiredFacing) && { facing: desiredFacing }),
          ...(floor.value && { floors: floor.valueAsNumber }),
          ...(regionEnabled.checked && { region: [x0, z0, x1, z1] as const }),
          ...(custom.checked && {
            style: {
              hue: hue.valueAsNumber,
              period: period.valueAsNumber,
              richness: richness.valueAsNumber,
            },
          }),
        };
        desiredSelection = name;
        return editSketchObject(sketch, current.id, replacement);
      });
    }),
  );

  const linkPanel = element("details");
  const linkList = element("ul", undefined, "site-links"),
    from = element("select"),
    to = element("select");
  const kind = choices(relations),
    distance = numberInput(0, 96, 1, 4);
  const distField = labeled("Distance (cells)", distance);
  const deck = element("select");
  const deckField = labeled("Crossing on this route", deck);
  let recent: SiteSketch["features"], previousDecks: SiteSketch["decks"];
  const updateCrossings = (sketch: SiteSketch) => {
    if (
      !(vocabulary.traverse || vocabulary.decks) ||
      (recent === sketch.features && previousDecks === sketch.decks && deck.options.length)
    )
      return;
    previousDecks = sketch.decks;
    recent = sketch.features;
    const selected = deck.value;
    const available = vocabulary.traverse ? (sketch.features ?? []).filter((f) => f.crossing) : [];
    deck.replaceChildren(
      new Option("Any walkable route", ""),
      ...available.map((f) => new Option("Across " + f.id, f.id)),
      ...(sketch.decks ?? []).map((d) => new Option(d.id + " · " + d.river, d.id)),
    );
    if ([...deck.options].some((o) => o.value === selected)) deck.value = selected;
    deck.disabled = deck.options.length === 1;
  };
  const relationFields = element("div", undefined, "site-fields");
  const needsDistance = (key: string) => key !== "connect" && key !== "servedBy";
  const syncDistance = () => {
    distField.hidden = !needsDistance(kind.value);
    deckField.hidden = kind.value !== "connect";
  };
  kind.addEventListener("change", syncDistance);
  syncDistance();
  const linkButton = button("Add relationship", () => {
    ports.edit((sketch) => {
      if (!from.value || !to.value || from.value === to.value)
        throw Error("Choose two different objects.");
      if (needsDistance(kind.value) && (!distance.value || !distance.checkValidity()))
        throw Error("Enter a distance in cells.");
      const pair = { from: from.value, to: to.value };
      const link: SiteSketch["links"][number] =
        kind.value === "servedBy"
          ? { ...pair, kind: "servedBy" }
          : {
              ...pair,
              kind: kind.value as SiteLink["kind"],
              distance: kind.value === "connect" ? 1 : distance.valueAsNumber,
              ...(kind.value === "connect" && deck.value && { via: deck.value }),
            };
      if (
        sketch.links.some(
          (l) =>
            l.from === link.from &&
            l.to === link.to &&
            l.kind === link.kind &&
            l.via === link.via &&
            l.distance === link.distance,
        )
      )
        throw Error("This relationship is already in the sketch.");
      return { ...sketch, links: [...sketch.links, link] };
    });
  });
  relationFields.append(
    labeled("From object", from),
    labeled("Relationship", kind),
    labeled("To object", to),
    distField,
    ...(vocabulary.traverse || vocabulary.decks ? [deckField] : []),
    linkButton,
  );
  const linkSummary = element("summary", "Relationships");
  const journey = vocabulary.journeys ? createJourneyControls(ports, vocabulary) : undefined;
  linkPanel.append(linkSummary, linkList, relationFields, ...(journey ? [journey.panel] : []));
  panel.append(title, objectLabel, actions, add, details, linkPanel);

  let desiredSelection: string | undefined;
  let previousZones: SiteSketch["zones"];
  let previousItems: SiteSketch["items"] | undefined,
    previousLinks: SiteSketch["links"] | undefined,
    previousStyle: SiteSketch["style"] | undefined,
    previousSize: number | undefined;
  /** Only changing an object's actual state repopulates its edit fields. Painting unrelated
   * cells or editing a relation preserves both focus and unfinished entries. */
  const showSelection = (): void => {
    const sketch = ports.read(),
      current = sketch.items.find((item) => item.id === selected.value);
    pin.disabled = remove.disabled = !current;
    unpin.disabled = !current?.pin;
    details.hidden = !current;
    if (!current) return;
    selectedUses.clear();
    for (const use of current.uses ?? []) selectedUses.add(use);
    for (const { goal, checkbox } of useBoxes) checkbox.checked = selectedUses.has(goal);
    rename.value = current.id;
    floor.value = current.floors === undefined ? "" : String(current.floors);
    if (facing) facing.value = current.facing ?? "";
    bounds.hidden = !(regionEnabled.checked = Boolean(current.region));
    regionInputs.forEach((input, index) => {
      input.max = String(sketch.size - 1);
      input.value = String(current.region?.[index] ?? (index < 2 ? 0 : sketch.size - 1));
    });
    styleInputs.hidden = !(custom.checked = Boolean(current.style));
    const style = current.style ?? sketch.style;
    period.value = String(style.period);
    richness.value = String(style.richness);
    hue.value = String(style.hue);
  };
  selected.addEventListener("change", () => {
    showSelection();
    selectionChanged();
  });
  const refresh = (): void => {
    const sketch = ports.read();
    scopeField.hidden = !sketch.zones?.length;
    if (sketch.zones !== previousZones) {
      const prior = scope.value;
      scope.replaceChildren(
        new Option("Whole survey", ""),
        ...(sketch.zones ?? []).map((d) => new Option(d.id, d.id)),
      );
      if (sketch.zones?.some((d) => d.id === prior)) scope.value = prior;
      previousZones = sketch.zones;
    }
    if (sketch.items !== previousItems) {
      for (const control of [selected, from, to]) {
        const prior = (control === selected && desiredSelection) || control.value;
        control.replaceChildren(
          ...sketch.items.map(
            (item, index) =>
              new Option(
                control === selected
                  ? String(index + 1) +
                    " · " +
                    item.id +
                    " · " +
                    (vocabulary.items[item.form] ?? item.form) +
                    (item.pin ? " (" + item.pin.join(", ") + ")" : "")
                  : item.id,
                item.id,
              ),
          ),
        );
        if (sketch.items.some((i) => i.id === prior)) control.value = prior;
        else if (control === to && sketch.items[1]) control.value = sketch.items[1].id;
        control.disabled = !sketch.items.length;
      }
      desiredSelection = undefined;
      previousItems = sketch.items;
      showSelection();
    }
    if (sketch.size !== previousSize || sketch.style !== previousStyle) {
      previousSize = sketch.size;
      previousStyle = sketch.style;
      showSelection();
    }
    updateCrossings(sketch);
    journey?.refresh();
    linkButton.disabled = sketch.items.length < 2;
    if (sketch.links !== previousLinks) {
      linkSummary.textContent = "Relationships (" + String(sketch.links.length) + ")";
      linkList.replaceChildren(
        ...sketch.links.map((link) => {
          const row = element("li");
          const text =
            link.from +
            " → " +
            link.to +
            " · " +
            relations[link.kind] +
            (link.via ? " · across " + link.via : "") +
            (link.along ? " · " + tripLabel(link) : "") +
            (needsDistance(link.kind) ? " · " + String(link.distance) + " cells" : "");
          const drop = button("Remove", () => {
            ports.edit((s) => ({ ...s, links: s.links.filter((l) => l !== link) }));
          });
          drop.setAttribute("aria-label", "Remove relationship " + text);
          row.append(element("span", text), drop);
          return row;
        }),
      );
      previousLinks = sketch.links;
    }
  };
  return { panel, refresh, report: journey?.report, selected: () => selected.value };
}
