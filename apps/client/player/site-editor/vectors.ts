import type { Cell, SketchCourse } from "@scenurgy/settlement-pack";
import { button, choices, element, labeled, numberInput } from "./controls";
import type { EditPorts } from "./objects";
import { readSiteSketch } from "./read";
import { cellKey, cellMeasure, layers } from "./sketch";
import type { SketchVocabulary } from "./vocabulary";
import {
  isCourse,
  drawings,
  changeDrawing,
  createMapReview,
  drawingKey,
  toggleRegion,
} from "./vector-review";
import type { LinkedScopes } from "./linked-scopes";
import { zoneInspector } from "./zone-fields";
import { createOverlay } from "./vector-overlay";

interface DrawingPorts extends EditPorts {
  /** Current object or population identity. */
  readonly owner: () => string;
  /** Read-only assignments kept by the linked catalog editor. */
  readonly linked: LinkedScopes;
  /** Suspend other authoring tools during a staged shape edit. */
  readonly stage: (busy: boolean) => void;
  /** Move the keyboard cursor to a problematic cell. */
  readonly locate: (at: Cell) => void;
  /** Use the existing paint operation rather than maintaining a second sample writer. */
  readonly fill: (cells: ReadonlyMap<string, Cell>) => void;
  /** Installed basic vocabulary, shared with the whole-field reader. */
  readonly vocabulary: SketchVocabulary;
}
interface Stroke {
  readonly kind: "zone" | "course";
  readonly key?: string;
  readonly vertices: Cell[];
}

/** @param ports - The same local, undoable site form used by the ordinary brush.
 * @returns Shape controls, overlay, cell diagnostics and an optional grid gesture consumer.
 * Staging is explicit: a failed edit never erases the original shape or rebinds an object. */
export function createVectorTools(ports: DrawingPorts) {
  const review = createMapReview(ports.vocabulary.journeyEnds),
    overlay = createOverlay();
  const projection = () => ports.linked.project(ports.read());
  let map = review(projection()),
    draft: Stroke | undefined,
    picking = false;
  const panel = element("div", undefined, "site-vector-panel"),
    actions = element("div", undefined, "site-actions"),
    manage = element("div", undefined, "site-vector-manage"),
    inspector = element("div", undefined, "site-actions"),
    stage = element("div", undefined, "site-vector-stage"),
    fields = element("div", undefined, "site-fields"),
    selection = element("select"),
    summary = element("p"),
    issue = element("p", undefined, "site-feedback"),
    warnings = element("div", undefined, "site-conflicts");
  warnings.setAttribute("aria-label", "Map conflicts");
  warnings.setAttribute("role", "status");
  issue.setAttribute("role", "status");
  const name = element("input");
  name.maxLength = 120;
  const layer = choices({
    water: layers.water,
    road: layers.road,
    clear: layers.clear,
    exclude: layers.exclude,
  });
  const layerField = labeled("Course layer", layer);
  const vertex = element("select"),
    counts = element("p"),
    x = numberInput(0, 48, 1, 0),
    z = numberInput(0, 48, 1, 0);
  const defaults = ports.vocabulary.strata ? zoneInspector(ports, ports.linked) : undefined;
  const current = () => drawings(ports.read()).find((d) => drawingKey(d) === selection.value);
  const draw = () => {
    overlay.draw(projection(), selection.value, ports.owner(), draft, map.section);
  };
  const update = () => {
    const active = current();
    const site = projection();
    const item = site.items.find((i) => i.id === ports.owner());
    const zone = active && !("layer" in active) ? active : undefined;
    manage.hidden = !active;
    defaults?.refresh(zone?.id);
    pick.disabled = !active;
    pick.setAttribute("aria-pressed", String(picking));
    assign.hidden = fill.hidden = !zone;
    const bound = zone && item && ports.linked.role(item.id, zone.id);
    assign.disabled = !item || !!bound;
    assign.textContent = bound
      ? "Linked in structured editor"
      : zone && item?.zones?.includes(zone.id)
        ? "Release from region"
        : "Require inside";
    if (active) {
      const count = map.cells.get(selection.value)?.size ?? 0;
      const members = [
        ...(site.zoneFields ?? [])
          .filter((f) => f.zone === active.id)
          .map((f) => layers[f.layer] + " default"),
        ...(site.decks ?? [])
          .filter((d) => d.zones.includes(active.id))
          .map((d) => d.id + " · bridge on " + d.river),
        ...site.items.filter((i) => i.zones?.includes(active.id)).map((i) => i.id),
        ...(site.features ?? [])
          .filter((f) => f.zones?.includes(active.id))
          .map((f) => f.id + (f.crossing ? " + bridge" : " · " + f.kind)),
      ];
      const trip = site.links.find((l) => l.along?.course === active.id);
      summary.textContent =
        cellMeasure(count) +
        " · " +
        ("layer" in active
          ? layers[active.layer] +
            " along " +
            String(active.vertices.length) +
            " stations" +
            (trip?.along
              ? " · " +
                trip.from +
                " → " +
                trip.to +
                " follows points " +
                String(trip.along.first + 1) +
                " → " +
                String(trip.along.last + 1)
              : "")
          : "Required by " +
            (members.join(", ") || "no goals yet") +
            (item
              ? " · Selected " + item.id + ": " + (item.zones?.join(" ∩ ") || "whole survey")
              : ""));
    }
    draw();
  };
  const showVertex = () => {
    if (!draft) return;
    const selected = draft.vertices[Number(vertex.value)];
    removeVertex.disabled = !selected;
    place.textContent = selected ? "Move vertex" : "Add vertex";
    if (selected) {
      x.value = String(selected[0]);
      z.value = String(selected[1]);
    }
  };
  const showStroke = () => {
    if (!draft) return;
    const zone = draft.kind === "zone";
    const n = draft.vertices.length;
    counts.textContent =
      String(n) +
      " / 64 vertices · " +
      (zone
        ? "Choose grid corners. Keyboard: Space selects the cell’s top left. The polygon closes automatically."
        : "Choose cell centres in order. Two points make a line; keep adding for bends.");
    vertex.replaceChildren(
      new Option("Add next point", "-1"),
      ...draft.vertices.map((p, i) => new Option(String(i + 1) + " · " + p.join(", "), String(i))),
    );
    layerField.hidden = zone;
    save.disabled = n < (zone ? 3 : 2);
    back.disabled = !n;
    x.max = z.max = String(ports.read().size - (zone ? 0 : 1));
    issue.textContent = "";
    showVertex();
    draw();
  };
  const begin = (kind: Stroke["kind"], edit = false) => {
    const original = edit ? current() : undefined;
    draft = {
      kind,
      ...(original && { key: drawingKey(original) }),
      vertices: [...(original?.vertices ?? [])],
    };
    picking = false;
    name.value = original?.id ?? "";
    name.placeholder = kind === "zone" ? "Region ID" : "Course ID";
    if (original && isCourse(original)) layer.value = original.layer;
    actions.hidden = manage.hidden = true;
    stage.hidden = false;
    // A staged drawing is not yet in the serialized snapshot. Guard ordinary submission
    // and JSON compilation until the user has explicitly kept or discarded it.
    name.setAttribute("form", "world-form");
    name.setCustomValidity("Save or cancel the drawing first.");
    ports.stage(true);
    showStroke();
    name.focus({ preventScroll: true });
  };
  const cancel = () => {
    draft = undefined;
    picking = false;
    name.setCustomValidity("");
    name.setAttribute("form", "site-local-controls");
    stage.hidden = true;
    actions.hidden = false;
    ports.stage(false);
    update();
  };
  const visit = (at: Cell) => {
    if (!draft) {
      if (!picking) return;
      const hits = map.at.get(at[1] * ports.read().size + at[0]) ?? [];
      if (!hits.length) {
        summary.textContent = "No shape here. Choose another cell.";
        return;
      }
      // Repeated picks at overlapping shapes cycle through the same stable identities.
      selection.value = hits[(hits.indexOf(selection.value) + 1) % hits.length] ?? "";
      update();
      return;
    }
    const index = Number(vertex.value);
    if (index < 0 && draft.vertices.length >= 64) {
      issue.textContent = "Up to 64 vertices per shape.";
      return;
    }
    if (index < 0) draft.vertices.push(at);
    else draft.vertices[index] = at;
    x.value = String(at[0]);
    z.value = String(at[1]);
    showStroke();
  };
  const pick = button("Select on map", () => {
    picking = !picking;
    update();
    if (picking)
      summary.textContent =
        "Choose a cell. Select it again to cycle through overlapping shapes. Escape to finish.";
  });
  const assign = button("Require inside", () => {
    const d = current();
    if (d && !("layer" in d)) ports.edit((s) => toggleRegion(s, ports.owner(), d.id));
  });
  const fill = button("Fill with brush", () => {
    const cells = new Map<string, Cell>(),
      size = ports.read().size;
    for (const i of map.cells.get(selection.value) ?? []) {
      const at: Cell = [i % size, Math.floor(i / size)];
      cells.set(cellKey(at), at);
    }
    ports.fill(cells);
  });
  const back = button("Undo vertex", () => {
    draft?.vertices.pop();
    showStroke();
  });
  const removeVertex = button("Delete vertex", () => {
    if (draft && Number(vertex.value) >= 0) draft.vertices.splice(Number(vertex.value), 1);
    showStroke();
  });
  const place = button("Add vertex", () => {
    if (!x.value || !z.value || !x.checkValidity() || !z.checkValidity()) {
      issue.textContent = "Use whole grid coordinates from 0 to " + x.max + ".";
      return;
    }
    visit([x.valueAsNumber, z.valueAsNumber]);
  });
  const save = button("Save shape", () => {
    if (!draft) return;
    const next = {
      id: name.value.trim(),
      vertices: draft.vertices,
      ...(draft.kind === "course" && { layer: layer.value as SketchCourse["layer"] }),
    };
    try {
      const changed = changeDrawing(ports.read(), draft.key, next);
      // The manual tool has no privilege over prompt input. Validate without replacing
      // untouched object references, preserving the projection cache and field focus.
      readSiteSketch(JSON.stringify(changed), ports.vocabulary);
      // Keep staged vertices available for correction when a structured requirement
      // pins the original region name. Cancel only after checked edits can succeed.
      ports.linked.protect(changed);
      cancel();
      ports.edit(() => changed);
      selection.value = drawingKey(next);
      update();
    } catch (error) {
      issue.textContent = error instanceof Error ? error.message : "Check the shape and its name.";
    }
  });
  selection.addEventListener("change", update);
  vertex.addEventListener("change", showVertex);
  actions.append(
    button("Draw region", () => {
      begin("zone");
    }),
    button("Draw course", () => {
      begin("course");
    }),
    pick,
  );
  inspector.append(
    assign,
    fill,
    button("Edit shape", () => {
      const d = current();
      if (d) begin("layer" in d ? "course" : "zone", true);
    }),
    button("Delete shape", () => {
      ports.edit((s) => changeDrawing(s, selection.value));
    }),
  );
  manage.append(labeled("Selected shape", selection), summary, inspector);
  if (defaults) manage.append(defaults.panel);
  fields.append(labeled("Shape name", name), layerField, labeled("Vertex to edit", vertex));
  const coordinates = element("details"),
    coordinatesRow = element("div", undefined, "site-fields");
  coordinatesRow.append(labeled("Vertex X", x), labeled("Vertex Z", z), place, removeVertex);
  coordinates.append(element("summary", "Exact coordinates"), coordinatesRow);
  const tools = element("div", undefined, "site-actions");
  tools.append(save, back, button("Cancel drawing", cancel));
  stage.append(fields, counts, coordinates, tools, issue);
  stage.hidden = true;
  panel.append(actions, manage, stage);

  /** Map conflicts are advisory. Keep all invalid cells marked, but bound visible DOM
   * and assistive announcements independently of the number of conflicting samples. */
  const refresh = () => {
    const s = ports.read(),
      prior = selection.value;
    map = review(projection());
    selection.replaceChildren(
      ...drawings(s).map(
        (d) => new Option(("layer" in d ? "Course" : "Region") + " · " + d.id, drawingKey(d)),
      ),
    );
    if (map.cells.has(prior)) selection.value = prior;
    else picking = false;
    const n = map.warnings.size + map.empty.length + map.terrain.length;
    warnings.replaceChildren();
    warnings.hidden = !n;
    if (n) {
      warnings.append(element("strong", String(n) + " map conflict" + (n === 1 ? "" : "s")));
      for (const message of map.terrain.slice(0, 4)) warnings.append(element("p", message));
      for (const id of map.empty.slice(0, 4))
        warnings.append(element("p", id + ": no cells in the required intersection."));
      for (const [i, message] of [...map.warnings].slice(0, 4)) {
        const at: Cell = [i % s.size, Math.floor(i / s.size)];
        warnings.append(
          button("Cell " + at.join(", ") + " · " + message, () => {
            ports.locate(at);
          }),
        );
      }
    }
    update();
    return map;
  };
  return {
    panel,
    overlay: overlay.svg,
    warnings,
    refresh,
    update,
    cancel,
    mode: () => draft?.kind ?? (picking ? "pick" : undefined),
    at: (index: number) => map.at.get(index),
    warning: (index: number) => map.warnings.get(index),
    inherited: (index: number) => map.inherited?.get(index),
    visit,
  };
}
