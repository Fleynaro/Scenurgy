import { createBridgeControls } from "./bridges";
import { siteFeatureKinds } from "@scenurgy/settlement-pack";
import type {
  SiteFeature,
  SiteSketch,
  SketchItem,
  FeatureConstraint,
} from "@scenurgy/settlement-pack";
import { button, choices, element, labeled, numberInput } from "./controls";
import { addScopedPopulationRoles, cellMeasure } from "./sketch";
import type { SketchVocabulary } from "./vocabulary";
import type { EditPorts } from "./objects";
import { readSiteSketch } from "./read";
import type { LinkedScopes } from "./linked-scopes";
import { createDistrictControls } from "./district";

/** @param ports - Undoable sketch edits. @param selected - The existing role selector.
 * @param linked - Additional predicates owned by the structured editor.
 * @param vocabulary - Installed functional and concrete types for population limits.
 * @returns Controls for editing declarative requirements without placing anything.
 * Advanced inputs keep all additional constraints. A single removal affects only
 * the chosen predicate, including when min, max and density apply together. */
export function createComposition(
  ports: EditPorts,
  selected: () => string,
  vocabulary: SketchVocabulary,
  linked: LinkedScopes,
) {
  const panel = element("details", undefined, "site-landscape");
  const layout = () => element("div", undefined, "site-landscape-fields");
  const name = element("input"),
    kind = choices(Object.fromEntries(siteFeatureKinds.map((k) => [k, k])));
  name.placeholder = "Feature name";
  const area = numberInput(1, 2304, 1, 1);
  area.value = "";
  area.placeholder = "Automatic";
  const neighbour = element("select"),
    near = numberInput(0, 96, 1, 1);
  const field = layout(),
    row = layout(),
    place = layout(),
    policy = layout();
  const links = element("ul", undefined, "site-links");
  links.setAttribute("aria-label", "Composition constraints");
  const update = (apply: (s: SiteSketch) => SiteSketch) => {
    ports.edit((s) => {
      const next = apply(s);
      readSiteSketch(JSON.stringify(next), vocabulary);
      return next;
    });
  };
  const edit = (transform: (item: SketchItem) => SketchItem) => {
    update((s) => {
      if (!selected()) throw Error("Select an object or a functional goal first.");
      return { ...s, items: s.items.map((i) => (i.id === selected() ? transform(i) : i)) };
    });
  };
  const medium = () => {
    area.disabled = kind.value === "river" || kind.value === "lake";
  };
  kind.addEventListener("change", medium);
  medium();
  field.append(
    labeled("Feature name", name),
    labeled("Terrain kind", kind),
    labeled("Patch area (cells)", area),
    labeled("Near another feature", neighbour),
    labeled("Maximum gap (cells)", near),
    button("Add terrain feature", () => {
      const prior = ports.read();
      update((s) => {
        const feature: SiteFeature = {
          id: name.value.trim(),
          kind: kind.value as SiteFeature["kind"],
          ...(!area.disabled && area.value && { area: area.valueAsNumber }),
          ...(neighbour.value && {
            near: { feature: neighbour.value, distance: near.valueAsNumber },
          }),
        };
        return { ...s, features: [...(s.features ?? []), feature] };
      });
      if (ports.read() !== prior) {
        district?.select(name.value.trim());
        name.value = "";
      }
    }),
  );
  const quantity = choices({
    amount: "Number of objects",
    density: "Objects per hectare",
    coverage: "Foundation fraction",
  });
  const low = numberInput(0, 10000, 0.01, 2),
    high = numberInput(0, 10000, 0.01, 4);
  const included = element("select");
  row.append(
    labeled("Population measure", quantity),
    labeled("Minimum", low),
    labeled("Maximum", high),
    button("Set group range", () => {
      edit((i) => ({ ...i, [quantity.value]: [low.valueAsNumber, high.valueAsNumber] }));
    }),
    labeled("Named member", included),
    button("Include in total", () => {
      edit((i) => {
        if (!included.value || i.id === included.value || i.include?.includes(included.value))
          throw Error("Choose a different named member.");
        return { ...i, include: [...(i.include ?? []), included.value] };
      });
    }),
  );
  const regional = layout(),
    regions = element("select"),
    populationType = choices({ ...vocabulary.goals, ...vocabulary.forms });
  regions.multiple = true;
  regions.size = 3;
  /** Read the same uncommitted range controls used by Set group range. Each
   * selected region gets its own bound role and the engine expands members. */
  const addPopulations = button("Add one population per region", () => {
    update((state) => {
      const scoped = addScopedPopulationRoles(
        state,
        "",
        populationType.value as SketchItem["form"],
        [...regions.selectedOptions].map(({ value }) => value),
        "/zones",
      );
      return {
        ...scoped,
        items: scoped.items.map((item, i) =>
          i < state.items.length
            ? item
            : {
                ...item,
                [quantity.value]: [low.valueAsNumber, high.valueAsNumber],
              },
        ),
      };
    });
  });
  const refreshSelection = () => {
    addPopulations.disabled = !regions.selectedOptions.length;
  };
  regions.addEventListener("change", refreshSelection);
  regional.append(
    labeled("Population type", populationType),
    labeled("Regions for separate populations", regions),
    addPopulations,
  );
  let previousRegions: SiteSketch["zones"];
  const feature = element("select");
  const predicate = choices({ near: "At most", apart: "At least", inside: "Entirely inside" });
  const distance = numberInput(0, 96, 1, 1);
  predicate.addEventListener("change", () => {
    distance.disabled = predicate.value === "inside";
  });
  place.append(
    labeled("Named terrain", feature),
    labeled("Footprint distance", predicate),
    labeled("Distance in cells", distance),
    button("Add terrain relation", () => {
      edit((i) => {
        if (!feature.value) throw Error("Add a named terrain feature first.");
        const rel: FeatureConstraint = {
          feature: feature.value,
          kind: predicate.value as FeatureConstraint["kind"],
          distance: distance.disabled ? 0 : distance.valueAsNumber,
        };
        return { ...i, terrain: [...(i.terrain ?? []), rel] };
      });
    }),
  );
  const type = choices(vocabulary.items),
    max = numberInput(0, 80, 1, 0);
  policy.append(
    labeled("Limit across site", type),
    labeled("Maximum total", max),
    button("Add limit", () => {
      update((s) => ({
        ...s,
        limits: [
          ...(s.limits ?? []),
          { form: type.value as SketchItem["form"], max: max.valueAsNumber },
        ],
      }));
    }),
  );
  const bridges = vocabulary.decks
    ? createBridgeControls({ read: ports.read, edit: update })
    : undefined;
  const district = vocabulary.district
    ? createDistrictControls(ports.read, update, linked)
    : undefined;
  const title = element("h3");
  const linkedQuantity = element(
    "p",
    "This population's count and named members are linked. Edit them in structured requirements.",
  );
  panel.append(
    element("summary", "Terrain features & groups"),
    field,
    ...(district ? [district.panel] : []),
    ...(bridges ? [bridges.panel] : []),
    title,
    element(
      "p",
      "Set the range for the selected object or add a separate population in each chosen region. The engine places the members. Include a named member to count it within the same total.",
    ),
    row,
    linkedQuantity,
    regional,
    place,
    policy,
    links,
  );
  const line = (text: string, drop: (s: SiteSketch) => SiteSketch) => {
    const b = button("Remove", () => {
      update(drop);
    });
    b.setAttribute("aria-label", "Remove " + text);
    const li = element("li", text + " ");
    li.append(b);
    links.append(li);
  };
  const fill = (select: HTMLSelectElement, options: readonly string[]) => {
    const prev = select.value;
    select.disabled = !options.length;
    select.replaceChildren(
      ...(options.length ? options : [""]).map((v) => new Option(v || "None", v)),
    );
    if (options.includes(prev)) select.value = prev;
  };
  const refresh = () => {
    const s = ports.read(),
      names = (s.features ?? []).map((f) => f.id);
    row.hidden = linked.population(selected());
    linkedQuantity.hidden = !row.hidden;
    title.textContent = selected()
      ? "Selected · " + selected()
      : "Select an object to add requirements";
    district?.refresh();
    bridges?.refresh();
    regional.hidden = !s.zones?.length;
    if (s.zones !== previousRegions) {
      const chosen = new Set([...regions.selectedOptions].map(({ value }) => value));
      regions.replaceChildren(
        ...(s.zones ?? []).map(({ id }) => new Option(id, id, false, chosen.has(id))),
      );
      previousRegions = s.zones;
    }
    refreshSelection();
    fill(neighbour, ["", ...names]);
    fill(feature, names);
    fill(
      included,
      s.items
        .filter((i) => i.id !== selected() && !i.amount && !i.density && !i.coverage)
        .map((i) => i.id),
    );
    links.replaceChildren();
    for (const f of s.features ?? [])
      line(
        f.id +
          " · " +
          f.kind +
          (f.crossing ? " + bridge" : "") +
          (f.zones?.length ? " · " + f.zones.join(" ∩ ") : "") +
          (f.area ? " × " + cellMeasure(f.area) : "") +
          (f.near ? " within " + cellMeasure(f.near.distance) + " of " + f.near.feature : ""),
        (state) => {
          if (
            state.links.some((l) => l.via === f.id) ||
            state.decks?.some((d) => d.river === f.id) ||
            state.items.some((i) => i.terrain?.some((l) => l.feature === f.id)) ||
            state.features?.some((other) => other.near?.feature === f.id)
          )
            throw Error("Remove links to this feature first.");
          return { ...state, features: state.features?.filter((v) => v !== f) ?? [] };
        },
      );
    for (const i of s.items) {
      const remove = (label: string, change: (item: SketchItem) => SketchItem) => {
        line(i.id + " · " + label, (state) => ({
          ...state,
          items: state.items.map((v) => (v === i ? change(i) : v)),
        }));
      };
      for (const key of ["amount", "density", "coverage"] as const)
        if (i[key])
          remove(key + " " + i[key].join("–"), (item) => {
            const { [key]: removed, ...rest } = item;
            return removed ? rest : item;
          });
      for (const id of i.include ?? [])
        remove("includes " + id, (item) => {
          const { include, ...rest } = item;
          const members = include?.filter((v) => v !== id);
          return members?.length ? { ...rest, include: members } : rest;
        });
      for (const t of i.terrain ?? [])
        remove(
          t.kind + " " + t.feature + (t.kind === "inside" ? "" : " · " + cellMeasure(t.distance)),
          (item) => ({ ...item, terrain: item.terrain?.filter((v) => v !== t) ?? [] }),
        );
    }
    for (const l of s.limits ?? [])
      line(l.form + " ≤ " + String(l.max), (state) => ({
        ...state,
        limits: state.limits?.filter((v) => v !== l) ?? [],
      }));
  };
  return { panel, refresh };
}
