import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { button, choices, element, labeled, numberInput } from "./controls";
import type { EditPorts } from "./objects";
import { readSiteSketch } from "./read";
import { roadEnds, streetAdvice } from "./road-ends";
import type { MapReview } from "./vector-review";
import type { SketchVocabulary } from "./vocabulary";

type Zone = NonNullable<SiteSketch["frontages"]>[number];
type Box = Pick<Zone, "min" | "end" | "outline" | "promenade">;
const sides = ["West", "North", "East", "South"] as const;

type EdgeMarks = ReturnType<typeof roadEnds>["marks"];

/** @param host - Compact, accessible alternative to the canvas marks.
 * @param ports - Owns normal validation, undo and request invalidation.
 * @param review - Same projected sample coverage used by the main grid.
 * @param automatic - Independently linked ability to derive an omitted dry road.
 * @returns Only the actual border marks for preview. Suggestions must
 * never be painted as though the player had already requested them. */
function describeEdges(host: HTMLElement, ports: EditPorts, review: MapReview, automatic: boolean) {
  const { marks, tips } = roadEnds(ports.read(), review);
  host.replaceChildren(
    element(
      "strong",
      marks.length
        ? "Road cells requested at the edge: " + String(marks.length)
        : "No road requested at the edge.",
    ),
  );
  host.append(element("p", streetAdvice(ports.read(), review, automatic), "site-intro"));
  const notes = [...marks, ...tips].filter((m) => m.caution);
  if (notes.length) {
    const problems = element("div", undefined, "site-intro");
    for (const mark of notes.slice(0, 4))
      problems.append(element("p", "Cell " + mark.at.join(", ") + " · " + (mark.caution ?? "")));
    if (notes.length > 4)
      problems.append(element("p", String(notes.length - 4) + " more marked cells."));
    host.append(problems);
  }
  const options = element("div", undefined, "site-actions");
  for (const { course, side, at, extend } of tips)
    if (extend)
      options.append(
        button("Extend " + course + " " + side + " to " + at.join(", "), () => {
          ports.edit(extend);
        }),
      );
  if (options.childElementCount) host.append(options);
  return marks;
}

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
 * @param marks - Current drawn and painted road cells on the perimeter.
 * @param editing - Identity replaced on apply (not a new competing zone). */
function preview(
  canvas: HTMLCanvasElement,
  state: SiteSketch,
  box: Box,
  marks: EdgeMarks,
  editing?: string,
) {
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
  const area = (b: Box, fill: string, line: string, isSurvey = false) => {
    const left = x(b.min[0]),
      top = z(b.min[1]),
      width = x(b.end[0]) - left,
      height = z(b.end[1]) - top;
    ctx.fillStyle = fill;
    ctx.strokeStyle = line;
    ctx.lineWidth = 3;
    // A shared use must not paint over the negative space cut out by
    // another use. The rectangular envelope still controls map scale.
    const boundary =
      b.outline ??
      (!isSurvey
        ? local.find(
            (q) =>
              q.outline &&
              q.min[0] === b.min[0] &&
              q.min[1] === b.min[1] &&
              q.end[0] === b.end[0] &&
              q.end[1] === b.end[1],
          )?.outline
        : undefined);
    if (boundary) {
      ctx.beginPath();
      for (const [i, [a, c]] of boundary.entries()) {
        if (!i) ctx.moveTo(x(a), z(c));
        else ctx.lineTo(x(a), z(c));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }
    ctx.fillRect(left, top, width, height);
    ctx.strokeRect(left, top, width, height);
  };
  area(origin, "#345448", "#b2c4b8", true);
  for (const applied of local) area(applied, "#506c4e", "#aed98f");
  if (draft && nearby(draft)) {
    ctx.setLineDash([10, 7]);
    area(draft, "#8accdb33", "#95d8eb");
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = ctx.fillStyle = "#f4c67d";
  ctx.lineWidth = Math.max(3, Math.min(10, scale * 0.65));
  ctx.lineCap = "round";
  for (const band of [...local, ...(draft && nearby(draft) ? [draft] : [])]) {
    if (!band.promenade) continue;
    const [a, b] = band.promenade;
    ctx.beginPath();
    ctx.moveTo(x(a[0] + 0.5), z(a[1] + 0.5));
    ctx.lineTo(x(b[0] + 0.5), z(b[1] + 0.5));
    ctx.stroke();
  }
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
  for (const {
    at: [a, b],
    caution,
  } of marks) {
    ctx.beginPath();
    ctx.arc(x(a + 0.5), z(b + 0.5), Math.max(3, Math.min(8, scale * 0.5)), 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#102019";
    ctx.fillStyle = caution ? "#f29381" : "#ffe6ad";
    ctx.fill();
    ctx.stroke();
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
  const twoWay = element("input"),
    lane = numberInput(2.8, 3.75, 0.05, 3.1);
  twoWay.type = "checkbox";
  const road = row(labeled("Width per lane (m)", lane));
  if (vocabulary.streetLanes)
    optional.append(
      labeled("Require two-way collectors", twoWay),
      road,
      element(
        "p",
        "Allow 1.12 m beyond each lane for a kerb and sidewalk. End streets stay pedestrian.",
        "site-intro",
      ),
    );
  const paired = element("input"),
    transverse = numberInput(2.8, 3.75, 0.05, 3);
  paired.type = "checkbox";
  const cross = row(labeled("Width per cross-street lane (m)", transverse));
  if (vocabulary.streetJunctions)
    optional.append(
      labeled("Connect collectors with two-way cross streets", paired),
      cross,
      element(
        "p",
        "Requires collectors in this district. Only interior streets carry through lanes; both sides keep their sidewalks.",
        "site-intro",
      ),
    );
  const perimeter = element("input");
  perimeter.maxLength = 640;
  perimeter.placeholder = "-34,-2; -8,-2; -2,16; -34,26";
  if (vocabulary.urbanRims)
    optional.append(
      labeled("District outline (x,z; x,z; …)", perimeter),
      element(
        "p",
        "Optional. Enter 3–24 signed grid corners inside the bounds, without repeating the start. Leave empty for a rectangle. Other groups at the same bounds inherit this outline.",
        "site-intro",
      ),
    );
  const axis = element("input");
  axis.maxLength = 58;
  axis.placeholder = "-65,-18; -13,-12";
  if (vocabulary.urbanAxes)
    optional.append(
      labeled("Promenade ends (x,z; x,z)", axis),
      element(
        "p",
        "Optional. All lots in these bounds face an oblique walking street. Example: a 52-cell run with a 6-cell lateral offset leaves 48 cells at 1:8 after the two returns. Keep both ends on the same side of the public approach.",
        "site-intro",
      ),
    );
  const lead = element("input");
  lead.maxLength = 58;
  lead.placeholder = "-65,11; -13,11";
  if (vocabulary.publicLeads)
    optional.append(
      labeled("Straight public approach limits (x,z; x,z)", lead),
      element(
        "p",
        "Optional. Mark two stations on the outward axis of a dry public outlet in this district. Use 10–128 cells. Each end keeps a join, a straight tangent and two transition rows.",
        "site-intro",
      ),
    );
  const sidewalk = element("input");
  if (vocabulary.urbanWalks) {
    sidewalk.type = "number";
    sidewalk.step = "any";
    sidewalk.min = "0.9";
    sidewalk.max = "2.5";
    sidewalk.placeholder = "Full station";
    optional.append(
      labeled("Clear promenade sidewalk per side (m)", sidewalk),
      element(
        "p",
        "Optional inset walk. For a 7.5 m pitch try 1.3 m. Both kerbs and sidewalks must fit inside the dry footprint. A measured width also permits requesting paired lots.",
        "site-intro",
      ),
    );
  }
  const wallShare = element("input");
  if (vocabulary.urbanWallShare) {
    wallShare.type = "number";
    wallShare.min = "0";
    wallShare.max = "1";
    wallShare.step = "any";
    wallShare.placeholder = "No minimum";
    optional.append(
      labeled("Minimum occupied frontage per side (fraction)", wallShare),
      element(
        "p",
        "Use once per measured promenade with exact counts. For example, 0.30 requires ground-floor walls on at least 30% of each entire side, including both junctions and every gap.",
        "site-intro",
      ),
    );
  }
  const maxGap = element("input");
  if (vocabulary.urbanGap) {
    maxGap.type = "number";
    maxGap.step = "any";
    maxGap.min = "0";
    maxGap.placeholder = "No upper limit";
    optional.append(
      labeled("Maximum blank street wall per side (m)", maxGap),
      element(
        "p",
        "Positive metres, once per measured promenade with exact counts. Both sides need occupied fronts. Count the full straight section including the gaps at each end, not the return tapers or hubs.",
        "site-intro",
      ),
    );
  }
  const continuity = element("input");
  continuity.type = "checkbox";
  if (vocabulary.urbanContinuity)
    optional.append(
      labeled("Prefer shorter gaps between entrances", continuity),
      element(
        "p",
        "Set once per district with a measured promenade. Balance both sides while keeping protected land, exact counts and individual frontage rules.",
        "site-intro",
      ),
    );
  const subdivide = element("input");
  subdivide.type = "checkbox";
  if (vocabulary.urbanPairs)
    optional.append(
      labeled("Allow two independent lots per page", subdivide),
      element(
        "p",
        "Applies to this district and groups with identical bounds. Each lot needs its own dry grading collar and street entrance. Set a minimum count to require more buildings.",
        "site-intro",
      ),
    );
  const common = element("input");
  common.type = "checkbox";
  if (vocabulary.sharedGrades)
    optional.append(
      labeled("Allow a common side grading strip", common),
      element(
        "p",
        "This group only. Enable subdivision here and on the consenting neighbour. Only lateral margins on the same street and grade may touch. Foundations and entries remain exclusive.",
        "site-intro",
      ),
    );
  const seam = element("input");
  seam.type = "checkbox";
  if (vocabulary.pageSeams)
    optional.append(
      labeled("Allow a foundation across one page edge", seam),
      element(
        "p",
        "This group only. Requires subdivision and exact pitch (e.g. 7.5 m). A lot can extend one row towards the street. Its doorway stays on the street side. Both pages must have room.",
        "site-intro",
      ),
    );
  const sideSeam = element("input");
  sideSeam.type = "checkbox";
  if (vocabulary.sideSeams)
    optional.append(
      labeled("Also allow a side edge with the entrance at home", sideSeam),
      element(
        "p",
        "Enable page crossing first. Only one cut is allowed: the original front strip or one side. A side cut must leave the full door and its paved landing on the centre page.",
        "site-intro",
      ),
    );
  let current: Zone | undefined,
    selected: (typeof sides)[number] | undefined = "West";
  const sideBar = element("div", undefined, "site-actions");
  const access = element("div", undefined, "street-access");
  access.setAttribute("role", "group");
  access.setAttribute("aria-label", "Roads at the edge");
  let pending: MapReview | undefined,
    marks: EdgeMarks = [];

  // Preview only complete coordinates inside the current draft envelope.
  // The ordinary sketch reader still validates simplicity and shared grants.
  const currentRing = (input = perimeter, limit = 24) => {
    const outline: Cell[] = [];
    if (!vocabulary.urbanRims || !input.value.trim()) return outline;
    for (const token of input.value.split(";")) {
      const pair = token.split(",").map((v) => v.trim());
      if (outline.length >= limit || pair.length !== 2 || pair.some((v) => !/^[-+]?\d+$/.test(v)))
        return;
      outline.push([Number(pair[0]), Number(pair[1])]);
    }
    return outline;
  };
  const paint = () => {
    const s = ports.read(),
      b = endpoints();
    // Numeric district edits do not invalidate the underlying edge samples.
    // Avoid rebuilding dozens of buttons for a closed secondary panel.
    if (panel.open) {
      if (pending) {
        marks = describeEdges(access, ports, pending, vocabulary.feeders === true);
        pending = undefined;
      }
      const outline = currentRing();
      const valid =
        outline &&
        outline.length >= 3 &&
        outline.every(([x, z]) => x >= b.min[0] && x <= b.end[0] && z >= b.min[1] && z <= b.end[1]);
      const [a, d] = currentRing(axis, 2) ?? [];
      const inBounds = ([x, z]: Cell) =>
        x >= b.min[0] && x < b.end[0] && z >= b.min[1] && z < b.end[1];
      preview(
        canvas,
        s,
        {
          ...b,
          ...(valid && { outline }),
          ...(a && d && inBounds(a) && inBounds(d) && { promenade: [a, d] as const }),
        },
        marks,
        current?.id,
      );
    }
    for (const [i, btn] of Array.from(sideBar.querySelectorAll("button")).entries())
      btn.setAttribute("aria-pressed", String(sides[i] === selected));
    const width = b.end[0] - b.min[0],
      height = b.end[1] - b.min[1];
    const distance = (n: number) => String(Number((s.cellSize * n).toFixed(2)));
    draftSize.textContent =
      width > 0 && height > 0
        ? distance(width) +
          " × " +
          distance(height) +
          " m · " +
          String(width * height) +
          (perimeter.value.trim() ? " survey cells before clipping" : " cells")
        : "Choose a positive area.";
    storeys.hidden = !ownLevels.checked;
    colors.hidden = !ownStyle.checked;
    road.hidden = !twoWay.checked;
    cross.hidden = !paired.checked;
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
  axis.addEventListener("input", paint);
  perimeter.addEventListener("input", paint);
  panel.addEventListener("toggle", paint);
  ownLevels.addEventListener("change", paint);
  ownStyle.addEventListener("change", paint);
  twoWay.addEventListener("change", paint);
  paired.addEventListener("change", paint);
  const cancel = button("New district", () => {
    reset();
  });
  const apply = button("Add district", () => {
    feedback.textContent = "";
    const s = ports.read();
    const outline = currentRing();
    if (!outline) {
      feedback.textContent = "Use up to 24 signed integer x,z pairs separated by semicolons.";
      return;
    }
    const [start, end] = currentRing(lead, 2) ?? [];
    if (lead.value.trim() && (!start || !end)) {
      feedback.textContent =
        "Enter two signed public approach coordinates separated by a semicolon.";
      return;
    }
    const [a, b] = currentRing(axis, 2) ?? [];
    if (axis.value.trim() && (!a || !b)) {
      feedback.textContent = "Enter two signed x,z coordinate pairs separated by a semicolon.";
      return;
    }
    if (common.checked && !subdivide.checked) {
      feedback.textContent = "Allow subdivision on this group before sharing a side margin.";
      return;
    }
    if (seam.checked && !subdivide.checked) {
      feedback.textContent = "Allow subdivision on this group before crossing a page boundary.";
      return;
    }
    if (sideSeam.checked && !seam.checked) {
      feedback.textContent = "Allow page crossing here before requesting a lateral cut.";
      return;
    }
    if (
      wallShare.validity.badInput ||
      (wallShare.value.trim() && !(wallShare.valueAsNumber > 0 && wallShare.valueAsNumber <= 1))
    ) {
      feedback.textContent = "Enter a fraction above 0 through 1, or clear the field.";
      return;
    }
    if (maxGap.validity.badInput || (maxGap.value.trim() && !(maxGap.valueAsNumber > 0))) {
      feedback.textContent = "Enter a positive gap limit in metres or clear the field.";
      return;
    }
    if (sidewalk.validity.badInput) {
      feedback.textContent = "Enter a width in metres or clear the field.";
      return;
    }
    const draft: Zone = {
      // A cross-district authorization is imported as a complete pair.
      // Editing one local role cannot silently add or remove its peer.
      ...(current?.crossLink && { crossLink: current.crossLink }),
      ...(vocabulary.urbanContinuity && continuity.checked && { continuity: true as const }),
      ...(vocabulary.urbanGap && maxGap.value.trim() && { maxWallGap: maxGap.valueAsNumber }),
      ...(vocabulary.urbanWallShare &&
        wallShare.value.trim() && { wallShare: wallShare.valueAsNumber }),
      ...(vocabulary.urbanWalks && sidewalk.value.trim() && { walkWidth: sidewalk.valueAsNumber }),
      ...(start && end && { publicLead: [start, end] as const }),
      ...(a && b && { promenade: [a, b] as const }),
      ...(outline.length > 0 && { outline }),
      id: name.value.trim(),
      type: type.value,
      ...endpoints(),
      count: [count[0].valueAsNumber, count[1].valueAsNumber],
      ...(vocabulary.sharedGrades && common.checked && { sharedGrade: true as const }),
      ...(vocabulary.sideSeams && sideSeam.checked && { sideSeam: true as const }),
      ...(vocabulary.pageSeams && seam.checked && { pageSeam: true as const }),
      ...(vocabulary.urbanPairs && subdivide.checked && { subdivide: true as const }),
      ...(vocabulary.streetLanes && twoWay.checked && { collectorLane: lane.valueAsNumber }),
      ...(vocabulary.streetJunctions &&
        paired.checked && { transverseLane: transverse.valueAsNumber }),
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
    twoWay.checked = zone?.collectorLane !== undefined;
    lane.value = String(zone?.collectorLane ?? 3.1);
    sidewalk.value = zone?.walkWidth === undefined ? "" : String(zone.walkWidth);
    lead.value = zone?.publicLead?.map((v) => v.join(",")).join("; ") ?? "";
    axis.value = zone?.promenade?.map((v) => v.join(",")).join("; ") ?? "";
    perimeter.value = zone?.outline?.map((v) => v.join(",")).join("; ") ?? "";
    wallShare.value = zone?.wallShare === undefined ? "" : String(zone.wallShare);
    maxGap.value = zone?.maxWallGap === undefined ? "" : String(zone.maxWallGap);
    continuity.checked = !!zone?.continuity;
    common.checked = !!zone?.sharedGrade;
    seam.checked = !!zone?.pageSeam;
    sideSeam.checked = !!zone?.sideSeam;
    subdivide.checked = !!zone?.subdivide;
    paired.checked = zone?.transverseLane !== undefined;
    transverse.value = String(zone?.transverseLane ?? 3);
    levels[0].value = String(zone?.floors?.[0] ?? 1);
    levels[1].value = String(zone?.floors?.[1] ?? 3);
    const style = zone?.style ?? s.style;
    period.value = String(style.period);
    richness.value = String(style.richness);
    hue.value = String(style.hue);
    optional.open =
      seam.checked ||
      zone?.wallShare !== undefined ||
      zone?.maxWallGap !== undefined ||
      continuity.checked ||
      zone?.walkWidth !== undefined ||
      !!zone?.publicLead ||
      !!zone?.promenade ||
      !!zone?.outline ||
      !!zone?.style ||
      !!zone?.floors ||
      twoWay.checked ||
      paired.checked;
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
      "Gold marks roads. Edge dots are requests, not verified connections. Green shows districts. Dashes outline your draft.",
      "site-intro",
    ),
    access,
  );
  grid.append(map, form);
  panel.append(
    summary,
    element(
      "p",
      "Name a district beyond the map. After generation, press G in free flight to visit its buildings.",
      "site-intro",
    ),
    list,
    grid,
  );
  reset();
  return {
    panel,
    refresh(review: MapReview) {
      pending = review;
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
              zone.end.join(", ") +
              (zone.walkWidth !== undefined
                ? " · " + String(zone.walkWidth) + " m sidewalks"
                : "") +
              (zone.crossLink
                ? " · shared walk " + zone.crossLink.map((p) => p.join(",")).join(" to ")
                : "") +
              (zone.publicLead ? " · aligned approach" : "") +
              (zone.promenade ? " · oblique promenade" : "") +
              (zone.outline ? " · " + String(zone.outline.length) + "-corner boundary" : "") +
              (zone.sideSeam ? " · front or side cut" : zone.pageSeam ? " · front cut" : "") +
              (zone.subdivide ? " · subdivision allowed" : "") +
              (zone.maxWallGap !== undefined
                ? " · longest blank ≤ " + String(zone.maxWallGap) + " m per side"
                : "") +
              (zone.wallShare !== undefined
                ? " · wall fraction ≥ " + String(zone.wallShare) + " per side"
                : "") +
              (zone.continuity ? " · balance entrances" : "") +
              (zone.sharedGrade ? " · common side grading" : "") +
              (zone.collectorLane !== undefined
                ? " · 2 × " + String(zone.collectorLane) + " m"
                : "") +
              (zone.transverseLane !== undefined
                ? " · cross streets 2 × " + String(zone.transverseLane) + " m"
                : ""),
          ),
          buttons,
        );
        list.append(li);
      }
      paint();
    },
  };
}
