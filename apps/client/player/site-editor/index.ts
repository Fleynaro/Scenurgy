import { projectRoadside, sketchPassage } from "@scenurgy/settlement-pack";
import { createStreetPanel } from "./streets";
import { linkedScopes, type LinkedScopes } from "./linked-scopes";
import { createComposition } from "./composition";
import type { Cell, SiteSketch, SiteLayer } from "@scenurgy/settlement-pack";
import type { PlayerParameter } from "../capabilities/contract";
import { button, element, labeled, numberInput } from "./controls";
import { createSiteGrid } from "./grid";
import { createVectorTools } from "./vectors";
import { createObjects } from "./objects";
import type { EditPorts } from "./objects";
import { readSiteSketch } from "./read";
import type { SketchVocabulary } from "./vocabulary";
import {
  binaryLayer,
  cellBounds,
  initialSketch,
  layers,
  paintSketch,
  resizeSketch,
} from "./sketch";
import type { Brush } from "./sketch";

/** @param ports - Current authoring model. Global fields set only parameters stated by the user.
 * @returns Native landscape controls and their refresh operation for undo / resize. */
function createLandscape(ports: EditPorts) {
  const panel = element("details", undefined, "site-landscape");
  const fields = element("div", undefined, "site-landscape-fields");
  panel.append(element("summary", "Landscape & appearance"), fields);
  const controls = [
    ["size", "Grid width (cells)", 5, 48, 1],
    ["cellSize", "Cell size (m)", 1, 10, 0.01],
    ["relief", "Relief (m)", 0, 40, 0.1],
    ["vegetation", "Vegetation density (0–1)", 0, 1, 0.01],
    ["rivers", "Generated rivers", 0, 3, 1],
    ["lakes", "Generated lakes", 0, 3, 1],
    ["hue", "Palette hue (°)", 0, 360, 1],
    ["period", "Era · traditional to advanced (0–1)", 0, 1, 0.01],
    ["richness", "Finish · plain to ornate (0–1)", 0, 1, 0.01],
  ] as const;
  const inputs = controls.map(([key, label, min, max, step]) => {
    const input = numberInput(min, max, step, min);
    fields.append(labeled(label, input));
    input.addEventListener("change", () => {
      ports.edit((sketch) => {
        if (!input.value || !input.checkValidity())
          throw Error("Enter " + label + " between " + String(min) + " and " + String(max) + ".");
        const value = input.valueAsNumber;
        if (key === "size") return resizeSketch(sketch, value);
        if (key === "hue" || key === "period" || key === "richness")
          return { ...sketch, style: { ...sketch.style, [key]: value } };
        return { ...sketch, [key]: value };
      });
    });
    return () => {
      const s = ports.read();
      input.value = String(
        key === "hue" || key === "period" || key === "richness" ? s.style[key] : s[key],
      );
    };
  });
  return {
    panel,
    refresh: () => {
      inputs.forEach((update) => {
        update();
      });
    },
  };
}

/** @param root - The currently mounted trusted compound field. This control emits only immutable
 * ordinary data. Unmounting the form releases its locally owned history, DOM and pointer target.
 * @param initial - Registered default or a recovered sketch whose complete semantics were readmitted.
 * @param vocabulary - Independently authenticated metadata for the current bundle.
 * @param linked - Read-only hard regions retained in the structured editor.
 * @returns A detached snapshot of the current form value. */
function mount(
  root: HTMLElement,
  initial: string,
  vocabulary: SketchVocabulary,
  linked: LinkedScopes,
): () => string {
  let state = readSiteSketch(initial, vocabulary),
    brush: Brush = "water";
  const history: SiteSketch[] = [];
  root.classList.add("site-editor");
  const heading = element("header", undefined, "site-heading");
  const meta = element("span", undefined, "site-meta");
  const undo = button("Undo edit", () => {
    const old = history.pop();
    if (!old) return;
    state = old;
    changed("Edit undone.");
  });
  const clear = button("Start empty", () => {
    edit((s) => ({
      ...s,
      samples: [],
      items: [],
      links: [],
      features: [],
      limits: [],
      zones: [],
      courses: [],
      ...(s.roadside && { roadside: [] }),
      ...(vocabulary.streetTypes && { frontages: [] }),
      ...(vocabulary.decks && { decks: [] }),
      ...(vocabulary.strata && { zoneFields: [] }),
    }));
  });
  const tools = element("div", undefined, "site-actions");
  tools.append(undo, clear);
  heading.append(element("h2", "Site plan"), meta, tools);
  const hint = element(
    "p",
    "Paint terrain and pin the objects whose positions matter. The generator places the rest.",
    "site-intro",
  );
  const status = element("p", undefined, "site-feedback");
  status.setAttribute("role", "status");
  status.setAttribute("aria-label", "Sketch status");
  const left = element("div", undefined, "site-drawing");
  const columns = element("div", undefined, "site-columns");
  const palette = element("div", undefined, "site-palette");
  palette.setAttribute("role", "group");
  palette.setAttribute("aria-label", "Paint tools");
  const weight = numberInput(0, 1, 0.05, 1);
  const weightField = labeled("Brush value", weight);
  const brushLabel = element("div", undefined, "site-tool-title");
  brushLabel.append(element("h3", "Paint layers"), weightField);
  const buttons = new Map<Brush, HTMLButtonElement>();
  for (const [key, title] of Object.entries({
    ...layers,
    erase: "Eraser",
    pin: "Pin",
    region: "Footprint area",
  }) as [Brush, string][]) {
    const control = button(title, () => {
      setBrush(key);
    });
    control.dataset.brush = key;
    palette.append(control);
    buttons.set(key, control);
  }
  const setBrush = (value: Brush) => {
    grid.cancel();
    if (vectors.mode()) vectors.cancel();
    brush = value;
    for (const [key, control] of buttons)
      control.setAttribute("aria-pressed", String(brush === key));
    weightField.hidden = value === "pin" || value === "erase" || value === "region";
    weight.step = binaryLayer(value) ? "1" : "0.05";
    if (binaryLayer(value)) weight.value = String(Math.round(weight.valueAsNumber || 0));
    if (value === "region") {
      status.textContent =
        "Drag a rectangle for the selected object, or use Space at two opposite corners.";
      grid.grid.focus({ preventScroll: true });
    } else if (value === "pin") {
      status.textContent = objects.selected()
        ? "Choose a cell for " + objects.selected() + "."
        : "Add an object before placing a pin.";
      grid.grid.focus({ preventScroll: true });
    }
  };
  const read = () => state;
  const edit = (operation: (sketch: SiteSketch) => SiteSketch): void => {
    try {
      const next = operation(state);
      if (next === state) return;
      if (next.frontages?.length && (next.size !== state.size || next.cellSize !== state.cellSize))
        readSiteSketch(JSON.stringify(next), vocabulary);
      // Validate topology on demand, not on every brush stroke. A resize or
      // second walk may invalidate the directed section without touching it.
      if (
        vocabulary.journeys &&
        (next.links !== state.links ||
          next.courses !== state.courses ||
          next.items !== state.items ||
          next.decks !== state.decks ||
          next.size !== state.size)
      )
        sketchPassage(next);
      if (
        next.roadside?.length &&
        (next.courses !== state.courses ||
          next.items !== state.items ||
          next.cellSize !== state.cellSize ||
          next.size !== state.size)
      )
        projectRoadside(next);
      linked.protect(next);
      history.push(state);
      if (history.length > 32) history.shift();
      state = next;
      changed("");
    } catch (error) {
      status.textContent =
        error instanceof Error ? error.message : "This edit could not be applied.";
      landscape.refresh();
    }
  };
  const objects = createObjects(
    { read, edit },
    () => {
      setBrush("pin");
    },
    () => {
      composition.refresh();
      grid.cancel();
      vectors.update();
    },
    vocabulary,
  );
  const composition = createComposition({ read, edit }, objects.selected, vocabulary, linked);
  const landscape = createLandscape({ read, edit });
  const streets = createStreetPanel({ read, edit }, vocabulary);
  const apply = (cells: ReadonlyMap<string, Cell>, tool: Brush, strength: number) => {
    edit((sketch) => {
      if (tool === "region") {
        const corners = [...cells.values()],
          first = corners[0],
          last = corners.at(-1),
          owner = objects.selected();
        if (!first || !last || !owner) throw Error("Select an object for this footprint area.");
        const region = cellBounds(first, last);
        return {
          ...sketch,
          items: sketch.items.map((item) => (item.id === owner ? { ...item, region } : item)),
        };
      }
      if (tool === "pin") {
        const at: Cell | undefined = [...cells.values()].at(-1);
        if (!at || !objects.selected()) throw Error("Add or select an object first.");
        return {
          ...sketch,
          items: sketch.items.map((item) =>
            item.id === objects.selected() ? { ...item, pin: at } : item,
          ),
        };
      }
      if (
        tool !== "erase" &&
        (!Number.isFinite(strength) ||
          strength < 0 ||
          strength > 1 ||
          (binaryLayer(tool) && !Number.isInteger(strength)))
      )
        throw Error(
          binaryLayer(tool)
            ? "Use 1 for present or 0 for absent on this layer."
            : "Choose a brush value between 0 and 1.",
        );
      return paintSketch(sketch, cells, tool, strength);
    });
  };
  const vectors = createVectorTools({
    read,
    edit,
    vocabulary,
    owner: objects.selected,
    linked,
    stage: (busy) => {
      grid.cancel();
      for (const section of [
        tools,
        grid.points,
        palette,
        brushLabel,
        objects.panel,
        composition.panel,
        ...(streets ? [streets.panel] : []),
        landscape.panel,
      ])
        section.inert = busy;
    },
    locate: (at) => {
      grid.locate(at);
    },
    fill: (cells) => {
      if (brush === "region" || brush === "pin") {
        status.textContent = "Choose a paint layer or Eraser to fill a region.";
        return;
      }
      apply(cells, brush, weight.valueAsNumber);
    },
  });
  const grid = createSiteGrid({
    read,
    brush: () => brush,
    value: () => weight.valueAsNumber,
    pin: objects.selected,
    vectors: () => vectors,
    ...(vocabulary.strata && {
      release: (at: Cell, layer: SiteLayer) => {
        edit((s) => {
          const samples = s.samples.filter(
            (p) => p.layer !== layer || p.at[0] !== at[0] || p.at[1] !== at[1],
          );
          return samples.length === s.samples.length ? s : { ...s, samples };
        });
      },
    }),
    apply,
  });
  grid.surface.append(vectors.overlay);
  left.append(brushLabel, palette, vectors.panel, grid.panel, vectors.warnings);
  columns.append(left, objects.panel);
  root.append(
    heading,
    hint,
    columns,
    landscape.panel,
    composition.panel,
    ...(streets ? [streets.panel] : []),
    status,
  );

  const refresh = (): void => {
    undo.disabled = !history.length;
    clear.disabled =
      !state.frontages?.length &&
      !state.zones?.length &&
      !state.courses?.length &&
      !state.roadside?.length &&
      !state.limits?.length &&
      !state.features?.length &&
      !state.items.length &&
      !state.samples.length &&
      !state.links.length;
    meta.textContent =
      String(state.size) +
      " × " +
      String(state.size) +
      " cells · " +
      String(state.size * state.cellSize) +
      " m square";
    objects.refresh();
    composition.refresh();
    landscape.refresh();
    const review = vectors.refresh();
    streets?.refresh(review);
    objects.report?.(review.sectionIssue);
    grid.refresh(review);
  };
  function changed(message: string): void {
    grid.cancel();
    status.textContent = message;
    refresh();
    root.dispatchEvent(new Event("input", { bubbles: true }));
  }
  // Brush selection and staged object names never invalidate reviewed JSON. Only a changed
  // authored snapshot bubbles to the enclosing form. The outer seed keeps native validation.
  for (const type of ["input", "change"])
    root.addEventListener(type, (event) => {
      if (event.target !== root) event.stopPropagation();
    });
  for (const control of root.querySelectorAll("input,select"))
    control.setAttribute("form", "site-local-controls");
  refresh();
  setBrush("water");
  return () => JSON.stringify(state);
}

/** @param choices - Exact form and prompt vocabulary for the independently resolved lock.
 * @param linked - Hard assignments authored in the structured editor, never written twice.
 * @returns One installation's trusted presentation. A retained preset must not offer
 * providers from a later catalog merely because it was reopened in the same menu. */
export function createSiteParameter(
  choices: () => Promise<SketchVocabulary>,
  linked: LinkedScopes = linkedScopes(),
): PlayerParameter {
  return {
    id: "sketch",
    prompt: async () => {
      const [{ createSitePromptField }, vocabulary] = await Promise.all([
        import("./prompt"),
        choices(),
      ]);
      return createSitePromptField(vocabulary);
    },
    label: "World sketch",
    initial: JSON.stringify(initialSketch()),
    control(root, initial) {
      // Compound fields have a synchronous snapshot port. Until registration finishes the
      // initial serialized intent remains available to the independently validating author.
      let snapshot = () => initial;
      root.setAttribute("aria-busy", "true");
      root.textContent = "Loading site choices…";
      void choices()
        .then((vocabulary) => {
          root.replaceChildren();
          snapshot = mount(root, initial, vocabulary, linked);
        })
        .catch((error: unknown) => {
          root.textContent =
            error instanceof Error ? error.message : "Site choices could not be loaded.";
          snapshot = () => {
            throw error;
          };
        })
        .finally(() => {
          root.removeAttribute("aria-busy");
        });
      return () => snapshot();
    },
  };
}
