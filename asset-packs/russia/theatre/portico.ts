import type { V } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import type { Datum } from "./datum";
import { column, crown, pediment } from "./orders";
import { doorway, fanlight, windowBay } from "./openings";

/** @param c - Current elevation and distance schedule.
 * Build one consistent stair landing with solid risers, whether the order
 * starts at the ground or on a piano nobile. The rise snaps to full steps. */
function steps(c: Datum) {
  const { d, p, base, span, rank } = c;
  const n = Math.max(1, Math.ceil(base / p.step));
  const h = base / n,
    depth = p.porch + p.bow + 1.06;
  d.box("porch.base", "Foundation", "floor", [0, base / 2, depth / 2], [span + 1.08, base, depth], {
    parent: "portico",
    solid: true,
  });
  for (let i = 0; i < n - 1; i++) {
    const top = (n - 1 - i) * h;
    const w = span * p.stairSpan + 0.31 * i;
    const z = depth + (i + 0.5) * p.tread;
    const id = "tread" + String(i);
    d.box(id, "StairTread", "floor", [0, top / 2, z], [w, top, p.tread], {
      parent: "portico",
      solid: true,
    });
    if (rank >= 1)
      d.box(
        id + ".nose",
        "Fillet",
        "stone",
        [0, top - 0.022, z + 0.5 * p.tread],
        [w, 0.044, 0.064],
        { parent: "portico" },
      );
  }
}

/** @param c - Current assembly. @param left - Index of left support.
 * @param x0 - Bay left; @param x1 - Bay right. @param depth - Soffit backset.
 * The bow is sampled at the same axial sockets as the column bases.
 * Corners and fascia panels therefore meet even on a narrow curved foyer. */
function canopy(c: Datum, left: number, x0: number, x1: number, depth: number) {
  const { p, d, cap, band, rank, lower, base } = c;
  const id = "bay" + String(left),
    mid = (x0 + x1) / 2;
  const edge = (x: number) => c.offset(x) + depth;
  const z0 = edge(x0),
    z1 = edge(x1);
  d.group(id, "PorticoBay", [mid, cap, edge(mid)], "portico");
  // Slabs with square back edges and a splayed outside edge. Close all six
  // faces; no triangles span an adjacent unsupported opening.
  function slab(key: string, y: number, t: number) {
    const a: V[] = [
      [x0, y, 0],
      [x1, y, 0],
      [x1, y, z1],
      [x0, y, z0],
    ];
    const b = a.map(([x, v, z]): V => [x, v + t, z]);
    d.face(key, "FloorSlab", "stone", [0, -1, 0], a, { parent: id });
    d.face(key, "FloorSlab", "stone", [0, 1, 0], b, { parent: id });
    const norm: V[] = [
      [0, 0, -1],
      [1, 0, 0],
      [0, 0, 1],
      [-1, 0, 0],
    ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        p0 = a[i],
        p1 = a[j],
        q0 = b[i],
        q1 = b[j],
        normal = norm[i];
      if (p0 && p1 && q0 && q1 && normal)
        d.face(key, "FloorSlab", "stone", normal, [p0, p1, q1, q0], { parent: id });
    }
  }
  slab(id + ".ceiling", cap - band * 0.21, 0.21 * band);
  if (p.spring > 0)
    slab(
      id + ".deck",
      lower - Math.min(0.36, (lower - base) * 0.8),
      Math.min(0.36, (lower - base) * 0.8),
    );
  const beam = (key: string, y: number, offset: number, t: number, r: number) => {
    d.beam(id + key, "Cornice", "plaster", [x0, y, z0 + offset], [x1, y, z1 + offset], t, r, {
      parent: id,
    });
  };
  const bottom = cap - band;
  // Carry the fascia back across each abacus: the curved front lip and the
  // narrowest paired shafts must not leave a visible slit above a capital.
  d.beam(
    id + ".bearing",
    "Frieze",
    "stone",
    [x0, bottom + 0.14, z0 - depth * 0.62],
    [x1, bottom + 0.14, z1 - depth * 0.62],
    Math.min(0.28, band),
    depth * 0.95,
    { parent: id },
  );
  d.beam(
    id + ".frieze",
    "Frieze",
    "stone",
    [x0, cap - 0.5 * band, z0 - 0.14],
    [x1, cap - 0.5 * band, z1 - 0.14],
    band,
    0.39,
    { parent: id },
  );
  if (p.capital > 0) {
    beam(".crown", cap - 0.034, 0.046, 0.15, 0.33);
    beam(".belt", bottom + 0.032, 0.048, 0.13, 0.24);
    if (rank >= 1) beam(".fillet", cap - band * 0.32, 0.054, 0.081, 0.18);
  }
  if (p.dentils && rank >= 1) {
    const n = Math.max(2, Math.min(24, Math.round((x1 - x0) / p.dentils)));
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      d.box(
        id + ".tooth",
        "Dentil",
        "plaster",
        [x0 + (x1 - x0) * f, cap - 0.19, z0 + (z1 - z0) * f + 0.11],
        [((x1 - x0) * 0.48) / n, 0.19, 0.21],
        { parent: id },
      );
    }
  }
  if (p.barrel) {
    const n = rank < 0 ? 4 : rank >= 2 ? 12 : 8;
    const v = (i: number, top: boolean): V => {
      const f = i / n;
      return [
        x0 + (x1 - x0) * f,
        bottom - (top ? 0 : 0.064 + p.barrel * (1 - Math.sin(f * Math.PI))),
        z0 + (z1 - z0) * f,
      ];
    };
    for (let i = 0; i < n; i++) {
      d.face(
        id + ".arch",
        "Spandrel",
        "stone",
        [0, 0, 1],
        [v(i, false), v(i, true), v(i + 1, true), v(i + 1, false)],
        { parent: id },
      );
      if (rank >= 0) {
        // Return the arched lining into the soffit. A flat cut-out disappears
        // from below and would reveal the rectangular slab from the arcade.
        const back = (q: V): V => [q[0], q[1], q[2] - 0.38];
        const l = v(i, false),
          r = v(i + 1, false);
        d.face(id + ".return", "Spandrel", "stone", [0, -1, 0], [l, r, back(r), back(l)], {
          parent: id,
        });
        d.face(
          id + ".return",
          "Spandrel",
          "stone",
          [0, 0, -1],
          [back(l), back(v(i, true)), back(v(i + 1, true)), back(r)],
          { parent: id },
        );
        if (rank === 3) {
          // A recessed metal drip rail traces the inner edge of the vault.
          d.beam(id + ".drip", "Fillet", "trim", back(l), back(r), 0.064, 0.073, { parent: id });
        }
      }
      d.beam(id + ".curve", "ArchMoulding", "plaster", v(i, false), v(i + 1, false), 0.151, 0.32, {
        parent: id,
      });
    }
  }
  // Fixtures connect to the down-facing soffit, not an invisible point in space.
  for (let i = 0; i < p.lamps; i++) {
    const x = x0 + ((x1 - x0) * (i + 1)) / (p.lamps + 1),
      z = edge(x) * 0.64;
    d.box(
      id + ".lamp" + String(i),
      "CanopyLight",
      "light",
      [x, cap - band * 0.21 - 0.06, z],
      [0.47, 0.145, 0.47],
      { parent: id },
    );
  }
}

/** @param c - One modular order. The whole entrance uses a common spacing
 * solution; no named venue selects which holes receive doors or a window.
 * A civic front can use wide piers, paired columns or a bowed second-storey
 * gallery without changing the rear volume. */
export function portico(c: Datum) {
  const {
    p,
    d,
    base,
    top,
    span,
    axes,
    diameter,
    lower,
    cap,
    band,
    landing,
    axis,
    offset,
    gap,
    arc,
    rank,
  } = c;
  const face = new Elevation(d, 0, 0);
  d.group("portico", "Portico", [0, base, 0], "building");
  steps(c);
  const n = axes - 1,
    entries = Math.min(p.doors, n),
    first = Math.floor((n - entries) / 2);
  const depth = 0.29 + diameter * 0.57;
  const clear = gap - diameter * (p.pair === 2 ? 2.42 : 1.17);
  const pane = Math.min(gap - 0.14, Math.max(0.49, gap * p.foyerWidth));
  for (let i = 0; i < axes; i++) {
    const x = axis(i),
      z = offset(x),
      id = "axis" + String(i);
    const height = cap - band - lower;
    if (p.spring > 0)
      d.box(
        id + ".leg",
        "Pier",
        "wall",
        [x, (base + lower) / 2, z],
        [diameter * 1.28, lower - base, diameter * 1.2],
        { parent: "portico", solid: true },
      );
    for (let j = 0; j < p.pair; j++)
      column(
        c,
        id + ".c" + String(j),
        x + (j - (p.pair - 1) / 2) * diameter * 1.23,
        z,
        lower,
        height,
        diameter,
      );
    if (p.barrel) {
      // Expressed pier returns interrupt the frieze at the structural axes.
      // Their height follows the canopy, not a preset or the main roof.
      d.box(
        id + ".return",
        "Pier",
        "plaster",
        [x, cap - band / 2, z + depth - 0.09],
        [diameter * 0.78, band + 0.16, 0.58],
        { parent: "portico" },
      );
    }
    if (p.pilasters) {
      const w = Math.min(diameter * 1.3, gap * 0.41);
      d.box(
        id + ".pilaster",
        "Pilaster",
        "brick",
        [x, base + p.height / 2, p.pilasters * 0.154],
        [w, p.height, p.pilasters * 0.322],
        { parent: "hall" },
      );
    }
    crown(c, id, x, cap, z, Math.min(gap * 0.63, 4.8));
    if (i === n) continue;
    const x1 = axis(i + 1),
      u = (x + x1) / 2;
    canopy(c, i, i === 0 ? -span / 2 : x, i === n - 1 ? span / 2 : x1, depth);
    const entry = i >= first && i < first + entries;
    if (entry) doorway(c, face, i, u, Math.min(p.doorWidth, gap - 0.5, Math.max(1.25, clear)));
    else
      windowBay(
        c,
        face,
        "hall",
        id + ".baseLight",
        u,
        base + 0.59,
        Math.min(gap * 0.62, pane),
        landing - 0.98,
        0,
      );
    const available = (arc ? cap : top) - base - landing - 0.22;
    const row = available / p.foyerRows;
    if (row > 0.48)
      for (let j = 0; j < p.foyerRows; j++) {
        const h = p.foyerHeight * row;
        windowBay(
          c,
          face,
          "hall",
          id + ".row" + String(j),
          u,
          base + landing + 0.055 + j * row + (row - h) / 2,
          pane,
          h,
          p.roundness,
          true,
        );
      }
    if (entry && rank >= 0) {
      const v = base + Math.min(landing - 0.3, p.doorHeight) * 0.76;
      const arm = Math.min(p.doorWidth / 2 + 0.28, gap * 0.41);
      for (const sign of [-1, 1]) {
        const name = id + (sign > 0 ? ".rightLamp" : ".leftLamp");
        d.box(name + ".arm", "LampArm", "rail", [u + arm * sign, v, 0.24], [0.058, 0.066, 0.53], {
          parent: "hall",
        });
        d.box(
          name + ".globe",
          "WallLight",
          "light",
          [u + arm * sign, v + 0.24, 0.45],
          [0.21, 0.49, 0.21],
          { parent: "hall" },
        );
        if (rank >= 2)
          d.box(
            name + ".cap",
            "Coping",
            "metal",
            [u + arm * sign, v + 0.48, 0.45],
            [0.265, 0.095, 0.265],
            { parent: "hall" },
          );
      }
    }
  }
  if (arc)
    fanlight(c, face, "hall", "hall.fanlight", 0, cap + 0.1, 0.115, span * 0.94, arc, 0.48, 15);
  pediment(
    c,
    "portico",
    "portico.gable",
    span + 0.6,
    cap + 0.075,
    p.pediment,
    p.porch + p.bow + depth,
    p.porch + p.bow + depth,
  );
}

/** @param c - Site. @param parent - Wing block.
 * @param x - Local portico centre. @param w - Available frontage.
 * The two half-round loggias are independently sized to the short wing
 * blocks. Front projections cannot run into the centre stair landing. */
export function sideOrder(c: Datum, parent: string, x: number, w: number) {
  const { p, d, wingTop, base, landing, rank } = c;
  const width = w * 0.78,
    z = -p.setback,
    rise = Math.min(landing, (wingTop - base) * 0.48);
  const bottom = base + rise,
    height = wingTop - bottom - 0.32;
  const radius = Math.min(width * 0.45, p.loggia * 3.5);
  if (!p.loggia || width < 3 || height < 1.7) return;
  const count = rank < 0 ? 6 : 12;
  const point = (i: number, y: number): V => [
    x + width * 0.5 * Math.cos((i * Math.PI) / count),
    y,
    z + radius * Math.sin((i * Math.PI) / count),
  ];
  for (const side of [0, 1]) {
    const v = bottom + side * height;
    const id = parent + (side ? ".hood" : ".platform");
    for (let i = 0; i < count; i++) {
      d.face(id, "FloorSlab", "brick", [0, 1, 0], [[x, v, z], point(i, v), point(i + 1, v)], {
        parent,
      });
      d.face(
        id,
        "FloorSlab",
        "brick",
        [0, -1, 0],
        [[x, v - 0.22, z], point(i, v - 0.22), point(i + 1, v - 0.22)],
        { parent },
      );
      d.beam(
        id + ".fascia",
        "Frieze",
        "plaster",
        point(i, v - 0.1),
        point(i + 1, v - 0.1),
        0.33,
        0.32,
        { parent },
      );
      if (!side)
        d.beam(
          id + ".rail",
          "Handrail",
          "rail",
          point(i, v + 0.92),
          point(i + 1, v + 0.92),
          0.083,
          0.089,
          { parent },
        );
      if (!side && rank >= 0)
        d.beam(id + ".uprights", "Baluster", "rail", point(i, v), point(i, v + 0.92), 0.05, 0.05, {
          parent,
        });
    }
  }
  for (let i = 1; i <= 3; i++) {
    const [u, , v] = point(((i - 0.5) * count) / 3, bottom);
    column(
      c,
      parent + ".col" + String(i),
      u,
      v,
      bottom,
      height,
      Math.min(width * 0.094, c.diameter),
    );
  }
}
