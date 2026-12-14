import { pedestal, upholstery } from "./upholstery";
import { overhead } from "./ceiling";
import type { Aircraft, Paint, Pen, V } from "../mesh";
import { bays, floor, packing } from "./barrel";
import { stations } from "./profile";
import { mix, point } from "./skin";

/** @param a - Assembly. @param id - Fully qualified seat path.
 * @param at - Centre of mounting footprint in metres.
 * @param w - Available seat width. @param h - Overall upholstery height.
 * @param l - Allocated longitudinal depth. @param mode - Stock and part
 * ownership for this deck. Crew always retain independent components.
 * The base and cushion occupy the lower third. The shoulder back
 * leans aft by one tenth of the seat depth. Crew stations always
 * keep their separate cushion and mounting components. */
function seat(
  a: Aircraft,
  id: string,
  at: V,
  w: number,
  h: number,
  l: number,
  mode: ReturnType<typeof packing>["seats"] = "parts",
) {
  const [x, y, z] = at;
  const stock: { name: "base" | "pad" | "rest"; type: string; paint: Paint; center: V; size: V }[] =
    [
      {
        name: "base",
        type: "SeatBase",
        paint: "dark",
        center: [x, y + 0.14 * h, z],
        size: [0.66 * w, 0.28 * h, 0.57 * l],
      },
      {
        name: "pad",
        type: "SeatCushion",
        paint: "seat",
        center: [x, y + 0.33 * h, z + 0.08 * l],
        size: [w, 0.12 * h, 0.79 * l],
      },
    ];
  if (a.p.headrests)
    stock.push({
      name: "rest",
      type: "Headrest",
      paint: "liner",
      center: [x, y + 0.925 * h, z - 0.38 * l],
      size: [w * 0.72, 0.15 * h, 0.21 * l],
    });
  const compact = mode !== "parts";
  const places = a.p.decks * a.p.rows * a.p.seatsAcross;
  // Cap tessellation per seat independently of slot ownership. The
  // most crowded decks retain both rounded profiles at lower density.
  // On the largest passenger decks omit the fourth contour ring and
  // one arc subdivision on crew cushions as well. Each crew seat
  // still has its own curved pad, rest and separate mounting structure.
  const crowded = places > 650 && (a.p.interior === "passenger" || a.p.interior === "combi");
  const arcs = !compact ? (crowded ? 2 : 3) : places <= 450 ? 2 : 1;
  const dense = compact && places > 650;
  if (mode === "upholstered") for (const part of stock) part.paint = "seat";
  const insert = (m: Pen, part: (typeof stock)[number]) => {
    if (dense && part.name === "base") pedestal(m, part.paint, part.center, part.size);
    else if (part.name === "base" || (compact && part.name === "pad"))
      m.box(part.paint, part.center, part.size);
    else upholstery(m, part.paint, part.center, part.size, part.name, arcs, dense);
  };
  const paints: Paint[] = compact ? [...new Set(stock.map((s) => s.paint))] : ["seat"];
  a.add(
    id,
    "Seat",
    at,
    paints,
    (m) => {
      if (m.level === 1) {
        // A single backing prism is sufficient through a medium-distance
        // pane. Its upper and lower caps retain head and foot stock.
        if (mode !== "assembly") {
          m.box("seat", [x, y + 0.45 * h, z], [w, 0.9 * h, l * 0.74]);
          return;
        }
        const corner = (i: number, j: number, k: number): V => [
          x + i * w * 0.5,
          y + j * h * 0.9,
          z + k * l * 0.37,
        ];
        for (const sign of [-1, 1]) {
          m.face(
            "seat",
            [sign, 0, 0],
            corner(sign, 0, -1),
            corner(sign, 0, 1),
            corner(sign, 1, 1),
            corner(sign, 1, -1),
          );
          m.face(
            "seat",
            [0, 0, sign],
            corner(-1, 0, sign),
            corner(1, 0, sign),
            corner(1, 1, sign),
            corner(-1, 1, sign),
          );
          const top = sign > 0 ? 1 : 0;
          m.face(
            top ? (a.p.headrests ? "liner" : "seat") : "dark",
            [0, sign, 0],
            corner(-1, top, -1),
            corner(1, top, -1),
            corner(1, top, 1),
            corner(-1, top, 1),
          );
        }
        return;
      }
      upholstery(
        m,
        "seat",
        [x, y + 0.595 * h, z - 0.345 * l],
        [w, 0.57 * h, 0.17 * l],
        "back",
        arcs,
        dense,
      );
      if (compact) for (const part of stock) insert(m, part);
    },
    1,
  );
  if (!compact)
    for (const part of stock)
      a.add(
        id + "." + part.name,
        part.type,
        part.center,
        [part.paint],
        (m) => {
          insert(m, part);
        },
        0,
      );
}
/** @param a - Assembly. @param count - Number of loads or rows.
 * @param start - First eligible station. @param end - Final station.
 * @returns Stations and clear pitches. Exclude door bays before allocating
 * seats. Round cumulative quotas instead of rounding individual runs,
 * which would otherwise change the requested count. */
function runs(a: Aircraft, count: number, start: number, end: number) {
  const cuts = bays(a).filter((b) => b.door && b.start < end && b.end > start);
  const spans: { from: number; to: number }[] = [];
  // Cumulative pitch addition can leave a residual below Float32
  // precision. Do not interpret the gap between adjacent exits as a row.
  const epsilon = 1e-7;
  let from = start;
  for (const cut of cuts) {
    if (cut.start - from > epsilon) spans.push({ from, to: cut.start });
    from = Math.max(from, cut.end);
  }
  if (end - from > epsilon) spans.push({ from, to: end });
  // A full-door wall still has space on the centreline. This is a static
  // fitting, and no door passage or emergency egress is certified here.
  if (!spans.length) spans.push({ from: start, to: end });
  const total = spans.reduce((sum, s) => sum + s.to - s.from, 0);
  let allocated = 0,
    used = 0;
  return spans.flatMap((s) => {
    used += s.to - s.from;
    const n = Math.round((count * used) / total) - allocated;
    allocated += n;
    return Array.from({ length: n }, (_, i) => ({
      pitch: (a.p.length * (s.to - s.from)) / n,
      t: mix(s.from, s.to, (i + 0.5) / n),
    }));
  });
}
/** @param a - Assembly. @param deck - Deck ordinal.
 * @param rows - Seat centres and longitudinal pitches in metres.
 * @param gaps - Open transverse intervals in aircraft metres, left to right.
 * Place partitions at distinct inter-row boundaries. The divider never
 * spans a doorway between runs. Its entire thickness lies just forward
 * of the preceding bay's rear edge. A seat occupies at most .92 of the
 * pitch, so .035 pitch still fits within the aft half of the free .08. */
function partitions(
  a: Aircraft,
  deck: number,
  rows: ReturnType<typeof runs>,
  gaps: readonly { left: number; right: number }[],
) {
  const { p, d } = a;
  if (!p.bulkheads || !gaps.length || rows.length < 2) return;
  const { half, y, height } = floor(a, deck),
    count = Math.min(p.bulkheads, rows.length - 1);
  // Leave clearance below the locker and inside the tapering upper crown.
  // The rounded skin carries the remaining shoulder beside each outboard panel.
  const edge = Math.min(half * 0.9, d.r * 0.74);
  for (let i = 0; i < count; i++) {
    const row = rows[Math.round(((i + 1) * rows.length) / (count + 1)) - 1];
    if (!row) throw Error("Missing partition station");
    const depth = Math.min(0.035 * row.pitch, 0.025 * height);
    const z = d.z(row.t) - row.pitch / 2 + depth / 2;
    const base = "body.deck" + String(deck) + ".partition" + String(i);
    a.add(base, "CabinPartition", [0, y, z], [], () => {}, -1);
    let x = -edge;
    // Complement the sorted gap union, clipping outboard openings at the
    // shoulder. Overlapping widened gaps simply consume the centre panel.
    for (const [j, opening] of [...gaps, { left: edge, right: edge }].entries()) {
      const right = Math.min(opening.left, edge);
      if (right - x > edge * 0.0001) {
        const at: V = [(x + right) / 2, y + 0.395 * height, z],
          size: V = [right - x, 0.79 * height, depth];
        const panel = base + ".panel" + String(j);
        a.box(panel, "CabinPanel", "liner", at, size, 1);
        a.collider(panel, at, size);
      }
      x = Math.max(x, opening.right);
    }
  }
}
/** @param a - Assembly. @param index - Deck ordinal.
 * @param start - Forward limit of cargo floor. @param end - Aft limit.
 * @returns Stowed load datum in metres above ground. Roller axles sit
 * flush with the floor. Equal-height longitudinal rails support pallets
 * even when a very low roller count leaves a gap beneath a short load. */
function loader(a: Aircraft, index: number, start: number, end: number) {
  const { p, d } = a,
    { y, height, half } = floor(a, index);
  if (!p.cargoRollers) return y;
  const length = (end - start) * p.length,
    spacing = length / p.cargoRollers;
  // Keep roller diameter below half pitch and its crown below 2% of the
  // deck height. The rails sit just outside the roller ends.
  const radius = Math.min(height * 0.018, spacing * 0.22),
    run = half * 0.56;
  const id = "body.deck" + String(index);
  for (const side of [-1, 1])
    a.box(
      id + (side < 0 ? ".leftRail" : ".rightRail"),
      "CargoRail",
      "metal",
      [side * run * 1.036, y + radius / 2, d.z((start + end) / 2)],
      [run * 0.072, radius, length],
      1,
    );
  for (let i = 0; i < p.cargoRollers; i++) {
    const z = d.z(start) - spacing * (i + 0.5);
    a.add(
      id + ".roller" + String(i),
      "LoadingRoller",
      [0, y, z],
      ["chrome"],
      (m) => {
        // Multiples of four preserve the Y crown exactly at both levels.
        m.rod("chrome", [-run, y, z], [run, y, z], radius, m.level === 0 ? 12 : 8);
      },
      1,
    );
  }
  return y + radius;
}
/** @param a - Assembly. @param index - Deck index. Build the actual
 * floor, cushion banks with aisle gaps, and independent freight pallets.
 * Seat and load extents are fractions of measured local clearances. */
export function interior(a: Aircraft, index: number) {
  const { p, d } = a;
  if (p.interior === "none") return;
  const id = "body.deck" + String(index),
    { barrel: start, tail } = stations(p);
  const { half, y, height: h } = floor(a, index);
  const middle = d.z((start + tail) / 2),
    len = (tail - start) * p.length;
  const at: V = [0, y - h * 0.016, middle],
    size: V = [half * 1.88, h * 0.032, len];
  a.box(id + ".floor", "CabinFloor", "liner", at, size);
  a.collider(id + ".floor", at, size);
  a.joint(id + ".floor", [0, y, middle], [0, 1, 0], "support");
  const split =
    p.interior === "combi"
      ? mix(tail, start, p.freightShare / 100)
      : p.interior === "freight"
        ? start
        : tail;
  if (p.interior === "passenger" || p.interior === "combi") {
    // Reserve aisle widths in seat-width units first. The outermost back
    // has to fit at shoulder height even on the upper, narrowing deck.
    const mode = packing(a).seats;
    const aisles = Math.min(p.aisles, p.seatsAcross - 1),
      gap = 0.5 + 0.013 * p.aisleWidth;
    const width = 2 * Math.min(half * 0.95, d.r * (index === 0 ? 0.9 : 0.75));
    const pitch = width / (p.seatsAcross + gap * aisles),
      height = h * (0.4 + 0.0025 * p.seatHeight);
    // Invert the same rounded seat-bank boundaries as the placement
    // loop. Each partition passage spans the actual aisle plus the
    // requested extra clearance on both sides.
    const gaps = Array.from({ length: aisles }, (_, k) => {
      const column = Math.round(((k + 1) * p.seatsAcross) / (aisles + 1));
      const center = -width / 2 + pitch * (column + (k + 0.5) * gap);
      const radius = pitch * gap * 0.5 * (1 + p.bulkheadGap / 100);
      return { left: center - radius, right: center + radius };
    });
    const seats = runs(a, p.rows, start, split);
    partitions(a, index, seats, gaps);
    seats.forEach(({ t, pitch: run }, row) => {
      const lid = id + ".row" + String(row),
        z = d.z(t);
      a.add(lid, "SeatRow", [0, y, z], [], () => {}, -1);
      for (let i = 0; i < p.seatsAcross; i++) {
        // Rounded equal-bank boundaries put an odd extra chair in one bank.
        let bank = 0;
        for (let k = 1; k <= aisles; k++)
          if (i >= Math.round((k * p.seatsAcross) / (aisles + 1))) bank++;
        const x = -width / 2 + pitch * (i + 0.5 + gap * bank);
        seat(
          a,
          lid + ".seat" + String(i),
          [x, y, z],
          pitch * 0.94,
          height,
          run * (0.45 + 0.0047 * p.seatPitch),
          mode,
        );
      }
    });
    overhead(
      a,
      id,
      y,
      h,
      d.z((start + split) / 2),
      p.length * (split - start),
      index === p.decks - 1,
    );
  }
  if (p.interior === "freight" || p.interior === "combi") {
    const datum = loader(a, index, split, tail);
    runs(a, p.cargoRows, split, tail).forEach(({ pitch, t }, row) => {
      const z = d.z(t),
        w = Math.min(half * 1.64, d.r * 1.41),
        high = h * (0.26 + 0.0053 * p.cargoHeight);
      const cargo = id + ".pallet" + String(row);
      a.box(cargo, "Pallet", "metal", [0, datum + h * 0.028, z], [w, h * 0.056, pitch * 0.9], 1);
      a.box(
        cargo + ".load",
        "Freight",
        "cargo",
        [0, datum + h * 0.056 + high / 2, z],
        [w * 0.93, high, pitch * 0.83],
        1,
      );
      if (p.cargoStraps)
        for (const sign of [-1, 1])
          a.box(
            cargo + (sign < 0 ? ".front" : ".back"),
            "CargoStrap",
            "dark",
            [0, datum + h * 0.056 + high / 2, z + sign * pitch * 0.21],
            [w * 0.94, high * 1.018, pitch * 0.036],
            0,
          );
    });
  }
}
/** @param a - Assembly. Use the actual tapered station, rather than barrel
 * width, for the pilot bay. Instrument faces point aft towards the crew.
 * A display is a lit panel. A dial is a capped horizontal cylinder. */
export function crew(a: Aircraft) {
  const { p, d } = a;
  if (p.cockpit === "none" || p.interior === "none") return;
  const { start, end } = stations(p),
    center = (start + end) / 2;
  const { ry: h, y } = d.section(center),
    r = Math.min(d.section(start + 0.08 * (end - start)).rx, d.section(center).rx),
    run = (end - start) * p.length;
  const yf = y - 0.25 * h,
    z = d.z(center);
  a.box(
    "cockpit.floor",
    "CabinFloor",
    "dark",
    [0, yf - 0.025 * h, z],
    [1.39 * r, 0.05 * h, run * 0.84],
    1,
  );
  for (let i = 0; i < p.pilots; i++) {
    const x = 1.27 * r * ((i + 0.5) / p.pilots - 0.5),
      id = "cockpit.crew" + String(i);
    seat(a, id, [x, yf, z - 0.22 * run], (r * 1.04) / p.pilots, h * 0.72, run * 0.39);
    if (p.controlColumn !== "none") {
      const tip: V = [x, yf + 0.45 * h, z + 0.04 * run];
      a.add(
        id + ".column",
        "ControlColumn",
        tip,
        ["metal"],
        (m) => {
          m.rod("metal", [x, yf, z + 0.15 * run], tip, r * 0.015);
        },
        0,
      );
      if (p.controlColumn === "yoke")
        a.box(
          id + ".yoke",
          "ControlYoke",
          "dark",
          tip,
          [(0.46 * r) / p.pilots, 0.048 * h, 0.044 * run],
          0,
        );
    }
  }
  if (p.instruments === "none") return;
  const panel: V = [0, yf + 0.39 * h, z + 0.284 * run];
  a.box("cockpit.panel", "InstrumentPanel", "dark", panel, [1.22 * r, 0.23 * h, 0.17 * run], 1);
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.19 * r,
      id = "cockpit.panel.cell" + String(i);
    const at: V = [x, panel[1], z + 0.197 * run];
    if (p.instruments === "displays")
      a.box(id, "Display", "light", at, [r * 0.14, h * 0.12, run * 0.012], 0);
    else
      a.add(
        id,
        "Gauge",
        at,
        ["metal"],
        (m) => {
          m.rod("metal", at, [x, at[1], at[2] - 0.024 * run], Math.min(h, r) * 0.071, 12);
        },
        0,
      );
  }
  // A coaming masks the top edge in grazing views through the windscreen.
  const lip = point(a, 1, center, 0);
  a.box(
    "cockpit.panel.lip",
    "GlareShield",
    "rubber",
    [0, panel[1] + h * 0.124, panel[2]],
    [1.31 * Math.min(lip[0], r), h * 0.028, 0.22 * run],
    0,
  );
}
