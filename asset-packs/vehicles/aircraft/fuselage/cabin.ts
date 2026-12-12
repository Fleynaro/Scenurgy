import type { Aircraft, Paint, V } from "../mesh";
import { bays, floor } from "./barrel";
import { stations } from "./profile";
import { mix, point } from "./skin";

/** @param a - Assembly. @param id - Fully qualified seat path.
 * @param at - Centre of mounting footprint in metres.
 * @param w - Available seat width. @param h - Overall upholstery height.
 * @param l - Allocated longitudinal depth. @param compact - Share slot
 * owner for all constituent pieces in high-occupancy saloons.
 * The base and cushion occupy the lower third. The shoulder back
 * leans aft by one tenth of the seat depth. Crew stations always
 * keep their separate cushion and mounting components. */
function seat(a: Aircraft, id: string, at: V, w: number, h: number, l: number, compact = false) {
  const [x, y, z] = at;
  const stock: { name: string; type: string; paint: Paint; center: V; size: V }[] = [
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
        if (!compact) {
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
      m.beam("seat", [x, y + 0.31 * h, z - 0.29 * l], [x, y + 0.88 * h, z - 0.4 * l], w, 0.17 * l);
      if (compact) for (const part of stock) m.box(part.paint, part.center, part.size);
    },
    1,
  );
  if (!compact)
    for (const part of stock)
      a.box(id + "." + part.name, part.type, part.paint, part.center, part.size, 0);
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
    const aisles = Math.min(p.aisles, p.seatsAcross - 1),
      gap = 0.5 + 0.013 * p.aisleWidth;
    const width = 2 * Math.min(half * 0.95, d.r * (index === 0 ? 0.9 : 0.75));
    const pitch = width / (p.seatsAcross + gap * aisles),
      height = h * (0.4 + 0.0025 * p.seatHeight);
    runs(a, p.rows, start, split).forEach(({ t, pitch: run }, row) => {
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
          // At 200 seats four child records per place already consume
          // 800 inventory entries. Keep each chair addressable while
          // sharing just its subordinate stock on denser decks.
          p.rows * p.seatsAcross * p.decks > 200,
        );
      }
    });
    for (const side of [-1, 1]) {
      const name = id + (side < 0 ? ".left" : ".right"),
        z = d.z((start + split) / 2);
      const length = p.length * (split - start);
      if (p.bins)
        a.box(
          name + "Bin",
          "OverheadBin",
          "liner",
          [d.r * 0.53 * side, y + h * 0.9, z],
          [d.r * 0.29, h * 0.155, length],
          1,
        );
      if (p.readingLights)
        a.box(
          name + "Light",
          "CabinLamp",
          "light",
          [d.r * 0.345 * side, y + h * 0.922, z],
          [d.r * 0.029, h * 0.026, length],
          0,
        );
    }
  }
  if (p.interior === "freight" || p.interior === "combi")
    runs(a, p.cargoRows, split, tail).forEach(({ pitch, t }, row) => {
      const z = d.z(t),
        w = Math.min(half * 1.64, d.r * 1.41),
        high = h * (0.26 + 0.0053 * p.cargoHeight);
      const cargo = id + ".pallet" + String(row);
      a.box(cargo, "Pallet", "metal", [0, y + h * 0.028, z], [w, h * 0.056, pitch * 0.9], 1);
      a.box(
        cargo + ".load",
        "Freight",
        "cargo",
        [0, y + h * 0.056 + high / 2, z],
        [w * 0.93, high, pitch * 0.83],
        1,
      );
      if (p.cargoStraps)
        for (const sign of [-1, 1])
          a.box(
            cargo + (sign < 0 ? ".front" : ".back"),
            "CargoStrap",
            "dark",
            [0, y + h * 0.056 + high / 2, z + sign * pitch * 0.21],
            [w * 0.94, high * 1.018, pitch * 0.036],
            0,
          );
    });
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
