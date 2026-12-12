import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { button, choices, element, labeled, numberInput } from "./controls";
import type { EditPorts } from "./objects";
import { readSiteSketch } from "./read";
import type { SketchVocabulary } from "./vocabulary";

type Zone = NonNullable<SiteSketch["frontages"]>[number];
type Box = Pick<Zone, "min" | "end">;
const sides = ["West", "North", "East", "South"] as const;

/** Bound a draft against the current survey, not the size of a rendered window.
 * @param size - Local survey in stations. @param side - Edge facing the new band.
 * @returns A proposal only; no street, region or hidden stock is authorized by this. */
function band(size: number, side: (typeof sides)[number]): Box {
  const depth = Math.max(24, size);
  switch (side) {
    case "East":
      return { min: [size, 0], end: [size + depth, size] };
    case "West":
      return { min: [-depth, 0], end: [0, size] };
    case "North":
      return { min: [0, -depth], end: [size, 0] };
    case "South":
      return { min: [0, size], end: [size, size + depth] };
  }
}

/** The figure represents authored marks only. Never paint guessed road
 * continuations / lot locations before the verified worker result exists.
 * @param canvas - Small fixed-size sketch; no frame timer.
 * @param state - Current committed edits. @param box - Uncommitted proposal.
 * @param editing - Identity replaced on apply (not a new competing zone). */
function preview(canvas: HTMLCanvasElement, state: SiteSketch, box: Box, editing?: string) {
  const { size } = state,
    w = canvas.width,
    h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const origin: Box = { min: [0, 0], end: [size, size] };
  const draft = box.end[0] > box.min[0] && box.end[1] > box.min[1] ? box : undefined;
  // Remote claims cannot make the local map sub-pixel. Only draw addresses
  // in this labelled vicinity and show the full numeric extents alongside.
  const limit = Math.max(48, size * 4);
  const nearby = (b: Box) => Math.max(...b.min.map(Math.abs), ...b.end.map(Math.abs)) <= limit;
  const local = (state.frontages ?? []).filter((f) => f.id !== editing && nearby(f));
  const shown = [origin, ...local, ...(draft && nearby(draft) ? [draft] : [])];
  const bounds = (axis: 0 | 1) => {
    const start = Math.min(...shown.map((b) => b.min[axis]));
    const end = Math.max(...shown.map((b) => b.end[axis]));
    return { centre: (start + end) / 2, span: end - start };
  };
  const columns = bounds(0),
    rows = bounds(1);
  const scale = Math.min((w - 104) / columns.span, (h - 76) / rows.span);
  const x = (a: number) => w / 2 + (a - columns.centre) * scale;
  const z = (b: number) => h / 2 + (b - rows.centre) * scale;
  ctx.fillStyle = "#101f1b";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#24362f";
  ctx.lineWidth = 1;
  for (let i = -limit; i <= limit; i += Math.max(1, Math.floor(size / 5))) {
    ctx.beginPath();
    ctx.moveTo(x(i), 0);
    ctx.lineTo(x(i), h);
    ctx.moveTo(0, z(i));
    ctx.lineTo(w, z(i));
    ctx.stroke();
  }
  const area = (b: Box, fill: string, line: string) => {
    const left = x(b.min[0]),
      top = z(b.min[1]),
      width = x(b.end[0]) - left,
      height = z(b.end[1]) - top;
    ctx.fillStyle = fill;
    ctx.strokeStyle = line;
    ctx.lineWidth = 3;
    ctx.fillRect(left, top, width, height);
    ctx.strokeRect(left, top, width, height);
  };
  area(origin, "#345448", "#b2c4b8");
  for (const applied of local) area(applied, "#506c4e", "#aed98f");
  if (draft && nearby(draft)) {
    ctx.setLineDash([10, 7]);
    area(draft, "#8accdb33", "#95d8eb");
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = ctx.fillStyle = "#f4c67d";
  ctx.lineWidth = Math.max(3, Math.min(10, scale * 0.65));
  ctx.lineCap = "round";
  for (const course of state.courses ?? [])
    if (course.layer === "road") {
      ctx.beginPath();
      for (const [i, [a, b]] of course.vertices.entries()) {
        if (!i) ctx.moveTo(x(a + 0.5), z(b + 0.5));
        else ctx.lineTo(x(a + 0.5), z(b + 0.5));
      }
      ctx.stroke();
    }
  for (const sample of state.samples)
    if (sample.layer === "road" && sample.value === 1) {
      ctx.fillRect(x(sample.at[0]), z(sample.at[1]), scale, scale);
    }
  ctx.fillStyle = "#e9ecda";
  ctx.font = "600 22px system-ui";
  ctx.fillText("N ↑", 14, 29);
  if (draft && !nearby(draft)) ctx.fillText("Draft outside local view", 14, h - 12);
  canvas.setAttribute(
    "aria-label",
    "Local survey · " +
      String(size) +
      " cells per side. Gold: requested roads. Green: districts. Dashed: draft.",
  );
}

/** @param ports - The same undo and draft boundary as the map brushes.
 * @param vocabulary - Catalog of the active or retained command. @returns
 * No controls on older editions. Coordinates stay signed on edit/review. */
export function createStreetPanel(ports: EditPorts, vocabulary: SketchVocabulary) {
  const types = vocabulary.streetTypes;
  if (!types || !Object.keys(types).length) return;
  const panel = element("details", undefined, "site-streets");
  const summary = element("summary", "Street districts beyond the map");
  const list = element("ul", undefined, "site-links");
  list.setAttribute("aria-label", "Planned street districts");
  const grid = element("div", undefined, "street-edit");
  const map = element("div"),
    form = element("div");
  const canvas = element("canvas");
  canvas.width = 640;
  canvas.height = 340;
  const feedback = element("p", undefined, "site-feedback");
  feedback.setAttribute("role", "status");
  const draftSize = element("p", undefined, "street-size");
  const name = element("input");
  name.maxLength = 32;
  name.placeholder = "e.g. harbour";
  const type = choices(types);
  if (Object.hasOwn(types, "site:Shelter")) type.value = "site:Shelter";
  const count = [numberInput(1, 48, 1, 1), numberInput(1, 48, 1, 2)] as const;
  const corners = Array.from({ length: 4 }, () => numberInput(-(2 ** 24), 2 ** 24, 1, 0));
  const [left, top, right, bottom] = corners;
  if (!left || !top || !right || !bottom) throw Error("Missing signed editor fields");
  const endpoints = (): Box => ({
    min: [left.valueAsNumber, top.valueAsNumber],
    end: [right.valueAsNumber, bottom.valueAsNumber],
  });
  const update = (box: Box) => {
    left.value = String(box.min[0]);
    top.value = String(box.min[1]);
    right.value = String(box.end[0]);
    bottom.value = String(box.end[1]);
  };
  const row = (...fields: HTMLElement[]) => {
    const line = element("div", undefined, "site-fields");
    line.append(...fields);
    return line;
  };
  const optional = element("details");
  const levels = [numberInput(1, 12, 1, 1), numberInput(1, 12, 1, 3)] as const;
  const ownLevels = element("input"),
    ownStyle = element("input");
  ownLevels.type = ownStyle.type = "checkbox";
  const period = numberInput(0, 1, 0.01, 0.2),
    richness = numberInput(0, 1, 0.01, 0.5),
    hue = numberInput(0, 360, 1, 30);
  const storeys = row(labeled("Minimum storeys", levels[0]), labeled("Maximum storeys", levels[1]));
  const colors = row(
    labeled("District era", period),
    labeled("District finish", richness),
    labeled("District hue", hue),
  );
  optional.append(
    element("summary", "Storeys & finish"),
    labeled("Limit storeys", ownLevels),
    storeys,
    labeled("Override map palette", ownStyle),
    colors,
  );
  let current: Zone | undefined,
    selected: (typeof sides)[number] | undefined = "West";
  const sideBar = element("div", undefined, "site-actions");
  const paint = () => {
    const s = ports.read(),
      b = endpoints();
    if (panel.open) preview(canvas, s, b, current?.id);
    for (const [i, btn] of Array.from(sideBar.querySelectorAll("button")).entries())
      btn.setAttribute("aria-pressed", String(sides[i] === selected));
    const width = b.end[0] - b.min[0],
      height = b.end[1] - b.min[1];
    const distance = (n: number) => String(Number((s.cellSize * n).toFixed(2)));
    draftSize.textContent =
      width > 0 && height > 0
        ? distance(width) + " × " + distance(height) + " m · " + String(width * height) + " cells"
        : "Choose a positive area.";
    storeys.hidden = !ownLevels.checked;
    colors.hidden = !ownStyle.checked;
  };
  for (const side of sides)
    sideBar.append(
      button(side, () => {
        selected = side;
        update(band(ports.read().size, side));
        paint();
      }),
    );
  for (const field of corners)
    field.addEventListener("input", () => {
      selected = undefined;
      paint();
    });
  panel.addEventListener("toggle", paint);
  ownLevels.addEventListener("change", paint);
  ownStyle.addEventListener("change", paint);
  const cancel = button("New district", () => {
    reset();
  });
  const apply = button("Add district", () => {
    feedback.textContent = "";
    const s = ports.read();
    const draft: Zone = {
      id: name.value.trim(),
      type: type.value,
      ...endpoints(),
      count: [count[0].valueAsNumber, count[1].valueAsNumber],
      ...(ownLevels.checked && {
        floors: [levels[0].valueAsNumber, levels[1].valueAsNumber] as Cell,
      }),
      ...(ownStyle.checked && {
        style: {
          period: period.valueAsNumber,
          richness: richness.valueAsNumber,
          hue: hue.valueAsNumber,
        },
      }),
    };
    const next = current
      ? (s.frontages ?? []).map((z) => (z.id === current?.id ? draft : z))
      : [...(s.frontages ?? []), draft];
    const changed = { ...s, frontages: next };
    try {
      readSiteSketch(JSON.stringify(changed), vocabulary);
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : "Check district bounds.";
      return;
    }
    ports.edit(() => changed);
    if (ports.read() === changed) {
      reset();
      feedback.textContent = "Saved in the sketch. Placement is checked during generation.";
    }
  });
  function reset(zone?: Zone) {
    current = zone;
    const s = ports.read();
    // After an add, never offer the same occupied scope as a fresh proposal.
    // If every side intersects an existing claim, leave the next corners blank.
    selected = zone
      ? undefined
      : sides.find((side) => {
          const {
            min: [x, z],
            end: [right, bottom],
          } = band(s.size, side);
          return !(s.frontages ?? []).some(
            (f) => f.min[0] < right && f.end[0] > x && f.min[1] < bottom && f.end[1] > z,
          );
        });
    name.value = zone?.id ?? "";
    if (zone) update(zone);
    else if (selected) update(band(s.size, selected));
    else for (const field of corners) field.value = "";
    if (zone) type.value = zone.type;
    count[0].value = String(zone?.count[0] ?? 1);
    count[1].value = String(zone?.count[1] ?? 2);
    ownLevels.checked = !!zone?.floors;
    ownStyle.checked = !!zone?.style;
    levels[0].value = String(zone?.floors?.[0] ?? 1);
    levels[1].value = String(zone?.floors?.[1] ?? 3);
    const style = zone?.style ?? s.style;
    period.value = String(style.period);
    richness.value = String(style.richness);
    hue.value = String(style.hue);
    optional.open = !!zone?.style || !!zone?.floors;
    feedback.textContent = "";
    apply.textContent = zone ? "Save district" : "Add district";
    cancel.hidden = !zone;
    paint();
  }
  const actions = element("div", undefined, "site-actions");
  actions.append(apply, cancel);
  form.append(
    row(labeled("District name", name), labeled("Premises type", type)),
    row(labeled("Minimum premises", count[0]), labeled("Maximum premises", count[1])),
    row(
      labeled("Start X", left),
      labeled("Start Z", top),
      labeled("End X (exclusive)", right),
      labeled("End Z (exclusive)", bottom),
    ),
    optional,
    actions,
    feedback,
  );
  map.append(
    canvas,
    draftSize,
    sideBar,
    element(
      "p",
      "Gold marks requested roads. Green shows added districts. The dashed outline is a draft. Adjust its cell edges or choose a side.",
      "site-intro",
    ),
  );
  grid.append(map, form);
  panel.append(
    summary,
    element(
      "p",
      "Extend a road to the edge of your map. Name a district outside it, then press G in free flight to see the new buildings.",
      "site-intro",
    ),
    list,
    grid,
  );
  reset();
  return {
    panel,
    refresh() {
      const s = ports.read(),
        zones = s.frontages ?? [];
      feedback.textContent = "";
      if (current && !zones.includes(current)) reset();
      if (selected) update(band(s.size, selected));
      summary.textContent =
        "Street districts beyond the map" + (zones.length ? " · " + String(zones.length) : "");
      list.replaceChildren();
      for (const zone of zones) {
        const li = element("li"),
          buttons = element("div", undefined, "site-actions");
        buttons.append(
          button("Edit " + zone.id, () => {
            reset(zone);
            name.focus();
          }),
          button("Remove " + zone.id, () => {
            ports.edit((state) => ({
              ...state,
              frontages: state.frontages?.filter((other) => other.id !== zone.id) ?? [],
            }));
          }),
        );
        li.append(
          element(
            "span",
            zone.id +
              " · " +
              (zone.count[0] === zone.count[1] ? String(zone.count[0]) : zone.count.join("–")) +
              " × " +
              (types[zone.type] ?? zone.type) +
              " · " +
              zone.min.join(", ") +
              " → " +
              zone.end.join(", "),
          ),
          buttons,
        );
        list.append(li);
      }
      paint();
    },
  };
}
