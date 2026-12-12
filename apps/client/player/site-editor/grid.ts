import type { Cell, SiteLayer, SiteSketch } from "@scenurgy/settlement-pack";
import type { InheritedMark } from "./vector-review";
import { button, element, labeled } from "./controls";
import { cellBounds, cellKey, layers, lineCells } from "./sketch";
import type { Brush } from "./sketch";

interface GridPorts {
  /** Optional gesture consumer. The same focus target handles painting and vectors. */
  readonly vectors: () => {
    mode: () => "zone" | "course" | "pick" | undefined;
    at: (index: number) => readonly string[] | undefined;
    warning: (index: number) => string | undefined;
    inherited: (index: number) => readonly InheritedMark[] | undefined;
    visit: (at: Cell) => void;
    cancel: () => void;
  };
  readonly read: () => SiteSketch;
  readonly release?: (at: Cell, layer: SiteLayer) => void;
  readonly brush: () => Brush;
  readonly value: () => number;
  readonly pin: () => string;
  /** One completed pointer gesture or keyboard activation creates one undo step. */
  readonly apply: (cells: ReadonlyMap<string, Cell>, brush: Brush, value: number) => void;
}
interface Stroke {
  readonly pointer: number;
  readonly brush: Brush;
  readonly value: number;
  readonly cells: Map<string, Cell>;
  readonly start: Cell;
  last?: Cell;
}
type Paint = Partial<Record<SiteLayer, number>>;

/** @param ports - Current detached sketch and a local authoring callback.
 * @returns A single-tab-stop ARIA grid, cell inspector and redraw of published form edits.
 * No pointer listener or DOM resource is attached outside the owning control. */
export function createSiteGrid(ports: GridPorts) {
  const panel = element("div", undefined, "site-map");
  const grid = element("div", undefined, "site-grid");
  grid.tabIndex = 0;
  grid.setAttribute("role", "grid");
  grid.setAttribute("aria-label", "Site grid");
  grid.setAttribute("aria-describedby", "site-grid-keys");
  const coordinates = element("output");
  coordinates.setAttribute("aria-label", "Current cell");
  coordinates.setAttribute("aria-live", "off");
  const direction = element("span", "↑ North · +Z south");
  const ruler = element("div", undefined, "site-ruler");
  const keys = element(
    "p",
    "Click or drag to paint. Keyboard: use the arrow keys, then Space to apply.",
  );
  keys.id = "site-grid-keys";
  ruler.append(coordinates, direction);
  const surface = element("div", undefined, "site-map-surface"),
    area = element("div", undefined, "site-area");
  area.setAttribute("aria-hidden", "true");
  surface.append(grid, area);
  panel.append(ruler, surface, keys);
  let active: Cell = [0, 0],
    size = 0,
    stroke: Stroke | undefined;
  let anchor: Cell | undefined;
  // Only a concrete point can be released here. Resolving the pixel
  // after the edit can reveal a parent default, a dispute or no rule.
  const release = ports.release;
  const row = element("div", undefined, "site-actions");
  const selected = element("select");
  if (release) {
    row.append(
      labeled("Painted layer", selected),
      button("Release cell layer", () => {
        if (selected.value) release(active, selected.value as SiteLayer);
        grid.focus({ preventScroll: true });
      }),
    );
    row.hidden = true;
    // Attribution can wrap across several lines on a narrow screen.
    // Keep it below the surface, or moving the cursor during a gesture
    // would change subsequent pointer-to-grid coordinates.
    surface.after(ruler, row);
  }
  const showPoints = (painted: Paint) => {
    const prior = selected.value as SiteLayer;
    row.hidden = !Object.keys(painted).length;
    if (row.hidden) return;
    selected.replaceChildren(
      ...Object.entries(painted).map(
        ([key, v]) => new Option(layers[key as SiteLayer] + " " + String(v), key),
      ),
    );
    if (painted[prior] !== undefined) selected.value = prior;
  };
  const refreshRegion = (): void => {
    const region =
      stroke?.brush === "region"
        ? cellBounds(stroke.start, stroke.last ?? stroke.start)
        : anchor
          ? cellBounds(anchor, active)
          : ports.read().items.find((item) => item.id === ports.pin())?.region;
    area.hidden = !region;
    if (!region || !size) return;
    const [x, z, right, bottom] = region;
    const percent = (n: number) => String((n * 100) / size) + "%";
    Object.assign(area.style, {
      left: percent(x),
      top: percent(z),
      width: percent(right - x + 1),
      height: percent(bottom - z + 1),
    });
  };
  let paint = new Map<string, Paint>();
  let pins = new Map<string, { index: number; name: string }[]>();
  let nodes: HTMLDivElement[] = [];

  /** @param at - Exact x/z cell. @returns Mounted gridcell at this survey-relative index. */
  const nodeAt = (at: Cell) => nodes[at[1] * size + at[0]];
  /** @param at - One touched coordinate. Draw the current gesture until it commits or cancels. */
  const drawCell = (at: Cell): void => {
    const key = cellKey(at),
      node = nodeAt(at);
    if (!node) return;
    let data = paint.get(key) ?? {};
    const index = at[1] * size + at[0],
      vectors = ports.vectors();
    const objects = pins.get(key) ?? [];
    let pinLabel = objects.map((pin) => pin.name).join(", ");
    const touched = stroke?.cells.has(key);
    if (stroke && touched) {
      if (stroke.brush === "erase") data = {};
      else if (stroke.brush === "pin") pinLabel = ports.pin();
      else if (stroke.brush !== "region") data = { ...data, [stroke.brush]: stroke.value };
    }
    const marks = Object.entries(data).map(
      ([layer, value]) =>
        layers[layer as SiteLayer] + " " + String(value) + (release ? " (paint)" : ""),
    );
    if (release && cellKey(active) === key && !stroke) showPoints(data);
    const inherited = vectors.inherited(index);
    let regional = false;
    if (inherited) {
      // Local preview writes only to this cell's temporary display data.
      // An in-progress stroke does not rewrite either authored source.
      data = { ...data };
      for (const base of inherited) {
        if (data[base.layer] !== undefined) continue;
        regional = true;
        data[base.layer] = base.value;
        marks.push(layers[base.layer] + " " + String(base.value) + " ← " + base.zones.join(", "));
      }
    }
    node.toggleAttribute("data-inherited", regional);
    const warning = vectors.warning(index);
    const description =
      [
        ...marks,
        ...(pinLabel ? ["Pin " + pinLabel] : []),
        ...(vectors.at(index) ?? []),
        ...(warning ? ["Conflict: " + warning] : []),
      ].join(" · ") || "Unpainted";
    node.toggleAttribute("data-conflict", Boolean(warning));
    const label = "Cell " + at.join(", ") + " · " + description;
    if (cellKey(active) === key) coordinates.value = label;
    const marker =
      stroke?.brush === "pin" && touched ? "+" : objects[0] ? String(objects[0].index) : "";
    if (node.getAttribute("aria-label") === label && node.textContent === marker) return;
    node.setAttribute("aria-label", label);
    node.title = label;
    const dominant = (["water", "forest", "rock", "height", "clear"] as const).find(
      (layer) => (data[layer] ?? 0) > 0,
    );
    node.dataset.layer = dominant ?? (marks.length ? "marked" : "unknown");
    node.style.setProperty("--density", String(dominant ? 0.35 + 0.65 * (data[dominant] ?? 0) : 1));
    node.toggleAttribute("data-road", Boolean(data.road));
    node.toggleAttribute("data-exclude", Boolean(data.exclude));
    node.toggleAttribute("data-pin", Boolean(pinLabel));
    node.textContent = marker;
  };
  /** @param at - Bounded cursor position. aria-activedescendant keeps one Tab stop even on a 48² grid. */
  const cursor = (at: Cell): void => {
    nodeAt(active)?.removeAttribute("aria-selected");
    active = at;
    const node = nodeAt(at);
    if (node) {
      node.setAttribute("aria-selected", "true");
      grid.setAttribute("aria-activedescendant", node.id);
      drawCell(at);
      if (anchor || stroke?.brush === "region") refreshRegion();
    }
  };
  const refresh = (): void => {
    const sketch = ports.read();
    if (sketch.size !== size) {
      size = sketch.size;
      grid.style.setProperty("--cells", String(size));
      grid.setAttribute("aria-rowcount", String(size));
      grid.setAttribute("aria-colcount", String(size));
      const rows = document.createDocumentFragment();
      nodes = [];
      for (let z = 0; z < size; z++) {
        const row = element("div", undefined, "site-grid-row");
        row.setAttribute("role", "row");
        row.setAttribute("aria-rowindex", String(z + 1));
        for (let x = 0; x < size; x++) {
          const cell = element("div", undefined, "site-cell");
          cell.setAttribute("role", "gridcell");
          cell.setAttribute("aria-colindex", String(x + 1));
          cell.id = "site-cell-" + String(x) + "-" + String(z);
          row.append(cell);
          nodes.push(cell);
        }
        rows.append(row);
      }
      grid.replaceChildren(rows);
      cursor([Math.min(active[0], size - 1), Math.min(active[1], size - 1)]);
    }
    paint = new Map();
    for (const sample of sketch.samples) {
      const key = cellKey(sample.at);
      const data = paint.get(key) ?? {};
      data[sample.layer] = sample.value;
      paint.set(key, data);
    }
    pins = new Map();
    sketch.items.forEach((item, index) => {
      if (!item.pin) return;
      const key = cellKey(item.pin),
        occupants = pins.get(key) ?? [];
      occupants.push({ index: index + 1, name: item.id });
      pins.set(key, occupants);
    });
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) drawCell([x, z]);
    refreshRegion();
  };
  /** @param event - Captured pointer, possibly outside the surface. Leaving the grid
   * interrupts interpolation so re-entry never draws an invisible line across the plan. */
  const location = (event: PointerEvent): Cell | undefined => {
    const rect = grid.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) * size) / rect.width);
    const z = Math.floor(((event.clientY - rect.top) * size) / rect.height);
    return x >= 0 && z >= 0 && x < size && z < size ? [x, z] : undefined;
  };
  /** @param at - Cursor location. A pin moves as a single point; paint samples the full segment. */
  const extend = (at: Cell): void => {
    if (!stroke) return;
    if (stroke.brush === "region") {
      stroke.cells.clear();
      stroke.cells.set(cellKey(stroke.start), stroke.start);
      stroke.cells.set(cellKey(at), at);
      stroke.last = at;
      cursor(at);
      return;
    }
    if (stroke.brush === "pin") {
      const previous = [...stroke.cells.values()];
      stroke.cells.clear();
      previous.forEach(drawCell);
    }
    for (const cell of stroke.brush === "pin" || !stroke.last ? [at] : lineCells(stroke.last, at)) {
      stroke.cells.set(cellKey(cell), cell);
      drawCell(cell);
    }
    stroke.last = at;
    cursor(at);
  };
  grid.addEventListener("pointerdown", (event) => {
    const at = location(event);
    if (!event.isPrimary || event.button !== 0 || !at || stroke) return;
    event.preventDefault();
    grid.focus({ preventScroll: true });
    const vectors = ports.vectors(),
      mode = vectors.mode();
    if (mode) {
      cursor(at);
      // Regions use grid corners, including the far boundary. Lines use the containing
      // station. Do not feed either through freehand interpolation or paint a stray pixel.
      const r = grid.getBoundingClientRect();
      vectors.visit(
        mode === "zone"
          ? [
              Math.round(((event.clientX - r.left) * size) / r.width),
              Math.round(((event.clientY - r.top) * size) / r.height),
            ]
          : at,
      );
      return;
    }
    grid.setPointerCapture(event.pointerId);
    stroke = {
      start: at,
      pointer: event.pointerId,
      brush: ports.brush(),
      value: ports.value(),
      cells: new Map(),
    };
    extend(at);
  });
  grid.addEventListener("pointermove", (event) => {
    if (stroke?.pointer !== event.pointerId) return;
    const at = location(event);
    if (at) extend(at);
    else delete stroke.last;
  });
  const cancel = (): void => {
    anchor = undefined;
    if (!stroke) {
      refreshRegion();
      return;
    }
    const { pointer, cells } = stroke;
    stroke = undefined;
    if (grid.hasPointerCapture(pointer)) grid.releasePointerCapture(pointer);
    for (const cell of cells.values()) drawCell(cell);
    refreshRegion();
  };
  for (const type of ["lostpointercapture", "pointercancel"] as const)
    grid.addEventListener(type, (e) => {
      if (stroke?.pointer === e.pointerId) cancel();
    });
  grid.addEventListener("pointerup", (event) => {
    if (stroke?.pointer !== event.pointerId) return;
    const at = location(event);
    if (at) extend(at);
    const { cells, brush, value } = stroke;
    cancel();
    ports.apply(cells, brush, value);
  });
  const applyCursor = () => {
    if (ports.vectors().mode()) {
      ports.vectors().visit(active);
      return;
    }
    if (ports.brush() === "region" && !anchor) {
      anchor = active;
      refreshRegion();
      return;
    }
    const cells = new Map<string, Cell>();
    if (anchor) cells.set(cellKey(anchor), anchor);
    cells.set(cellKey(active), active);
    anchor = undefined;
    ports.apply(cells, ports.brush(), ports.value());
  };
  grid.addEventListener("keydown", (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const [x, z] = active;
    switch (event.key) {
      case "ArrowLeft":
        cursor([Math.max(0, x - 1), z]);
        break;
      case "ArrowRight":
        cursor([Math.min(size - 1, x + 1), z]);
        break;
      case "ArrowUp":
        cursor([x, Math.max(0, z - 1)]);
        break;
      case "ArrowDown":
        cursor([x, Math.min(size - 1, z + 1)]);
        break;
      case "Home":
        cursor([0, z]);
        break;
      case "End":
        cursor([size - 1, z]);
        break;
      case " ":
      case "Enter":
        applyCursor();
        break;
      case "Escape":
        if (ports.vectors().mode()) ports.vectors().cancel();
        cancel();
        break;
      default:
        return;
    }
    event.preventDefault();
  });
  // Assistive technology can activate a cell with a synthetic click and no preceding pointer.
  grid.addEventListener("click", (event) => {
    if (event.detail !== 0 || !(event.target instanceof HTMLElement)) return;
    const index = nodes.indexOf(event.target as HTMLDivElement);
    if (index < 0) return;
    cursor([index % size, Math.floor(index / size)]);
    applyCursor();
  });
  return {
    panel,
    grid,
    refresh,
    cancel,
    surface,
    points: row,
    locate: (at: Cell) => {
      cursor(at);
      grid.focus();
    },
  };
}
