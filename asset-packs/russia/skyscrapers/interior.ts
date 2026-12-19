import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import { flight } from "@scenurgy/buildings-pack/architecture";
import type { Draft, V, Finish } from "@scenurgy/buildings-pack/houses/draft";
import { Bay } from "../elevation";
import type { Skyscrapers } from "./parameters";
import { towerPlan, type TowerPlan } from "./fit";

/** Inner skin extents in the site frame, metres. */
interface Bounds {
  /** Left abutment. */ west: number;
  /** Right abutment. */ east: number;
  /** Back wall. */ back: number;
  /** Street wall. */ front: number;
}

/** @param d - Worker survey. @param parent - One stair and landing.
 * @param t - Vertical axis shared by both levels. @param bounds - Plate outline.
 * @param y - Finished surface elevation. @param thickness - Full thickness.
 * @param finish - Top stock. @returns Nothing. Four disjoint load strips
 * leave the turning landing clear. Split the slab at transfers so the upper
 * floor and the ceiling below can have different rectangular outlines. */
function deck(
  d: Draft,
  parent: string,
  t: TowerPlan,
  bounds: Bounds,
  y: number,
  thickness: number,
  finish: Finish,
) {
  const { x, z, well } = t,
    { west, east, back, front } = bounds;
  const left = x - well.width / 2,
    right = x + well.width / 2,
    a = z - well.length / 2,
    b = z + well.length / 2;
  const slab = (lo: number, hi: number, start: number, end: number) => {
    d.box(
      parent + ".deck",
      "FloorSlab",
      finish,
      [(lo + hi) / 2, y - thickness / 2, (start + end) / 2],
      [hi - lo, thickness, end - start],
      { parent, solid: true },
    );
  };
  slab(west, east, b, front);
  slab(west, east, back, a);
  slab(west, left, a, b);
  slab(right, east, a, b);
}

/** @param d - Current schedule. @param parent - Stair group. @param t - Shaft.
 * @param y - Elevation. @param rise - Next level pitch, absent at the top.
 * @returns Nothing. The left flight recedes from the street-facing landing. */
function stair(d: Draft, parent: string, t: TowerPlan, y: number, rise?: number) {
  flight(d, parent, t.well, rise, (x, h, u) => [t.x + x, y + h, t.z + t.well.length / 2 - u]);
}

/** @param d - Survey. @param id - Stable owner. @param e - Outward chart.
 * @param span - Clear facade length. @param h - Head height.
 * @param pitch - Glazing module metres. @param entrance - Leave the central portal.
 * @returns Nothing. Inner wall and podium panes are independently breakable boxes.
 * Even Far retains all panes. Only face strips and mullion covers can disappear. */
function thermalWall(
  d: Draft,
  id: string,
  e: Bay,
  span: number,
  h: number,
  pitch: number,
  entrance = false,
) {
  const sill = Math.min(0.65, h * 0.2);
  const spanBay = (a: number, b: number) => {
    const count = Math.ceil((b - a) / pitch),
      w = (b - a) / count;
    e.box(
      id,
      id + ".sill",
      "ExteriorWall",
      "wall",
      (a + b) / 2,
      sill / 2,
      -0.075,
      b - a,
      sill,
      0.15,
      true,
    );
    for (let i = 0; i < count; i++) {
      const x = a + w * (i + 0.5);
      e.box(
        id,
        id + ".glass",
        "WindowPane",
        "glass",
        x,
        (h + sill) / 2,
        -0.064,
        w,
        h - sill,
        0.042,
        true,
      );
      if (!d.level)
        e.box(
          id,
          id + ".post",
          "WindowFrame",
          "metal",
          x - w / 2,
          (h + sill) / 2,
          -0.067,
          0.085,
          h - sill,
          0.138,
        );
    }
  };
  if (!entrance) {
    spanBay(-span / 2, span / 2);
    return;
  }
  spanBay(-span / 2, -1.7);
  spanBay(1.7, span / 2);
  e.box(
    id,
    id + ".head",
    "DoorLintel",
    "panel",
    0,
    (h + 2.35) / 2,
    -0.09,
    3.4,
    h - 2.35,
    0.18,
    true,
  );
  for (const side of [-1, 1])
    e.box(id, id + ".jamb", "DoorJamb", "metal", side * 1.63, 1.175, -0.1, 0.14, 2.35, 0.22, true);
}

/** @param d - Survey. @param id - Floor or podium owner. @param b - Envelope.
 * @param y - Feet. @param h - Clear rise. @param pitch - Window width target.
 * @param door - Open street entry. @returns Nothing. End walls own the corners. */
function skin(d: Draft, id: string, b: Bounds, y: number, h: number, pitch: number, door = false) {
  const { west, east, back, front } = b;
  for (const s of [-1, 1]) {
    const end = new Bay(d, [(west + east) / 2, y, s > 0 ? front : back], s > 0 ? 0 : Math.PI);
    const side = new Bay(d, [s > 0 ? east : west, y, (front + back) / 2], (s * Math.PI) / 2);
    thermalWall(d, id, end, east - west, h, pitch, s > 0 && door);
    thermalWall(d, id, side, front - back - 0.3, h, pitch);
  }
}

/** @param d - Survey. @param parent - One shaft reservation.
 * @param t - Core whose axis must stay accessible. @param b - Concourse limits.
 * @param y - Floor elevation. @param h - Clear height. @returns Nothing.
 * Space piers in pairs about the main walking line. The final row is set
 * back from the common transverse aisle and the door sightline stays clear. */
function arcade(d: Draft, parent: string, t: TowerPlan, b: Bounds, y: number, h: number) {
  const { x, z, well } = t;
  const n = Math.max(1, Math.floor((b.front - z) / 9));
  const options = { parent, solid: true };
  for (const hand of [-1, 1]) {
    const length = hand < 0 ? x - b.west : b.east - x;
    for (let u = 4.4; u < length - 1.6; u += 8.2) {
      const axis = x + hand * u;
      if (Math.abs(axis) < 2.1) continue;
      const start = z + well.length / 2 + 1.9,
        end = b.front - 2;
      if (end - start < 2) continue;
      d.box(
        parent + ".stringer",
        "Spandrel",
        "panel",
        [axis, y + h - 0.14, (start + end) / 2],
        [0.58, 0.28, end - start + 1],
        options,
      );
      for (let i = 0; i < n; i++) {
        const at = start + ((end - start) * (i + 0.5)) / n;
        d.box(
          parent + ".support",
          "Column",
          "stone",
          [axis, y + (h - 0.28) / 2, at],
          [0.52, h - 0.28, 0.52],
          options,
        );
        if (d.level === 2) continue;
        d.box(parent + ".shoe", "Skirting", "metal", [axis, y + 0.2, at], [0.56, 0.4, 0.56], {
          parent,
        });
        d.box(
          parent + ".capital",
          "CornerBand",
          "metal",
          [axis, y + h - 0.39, at],
          [0.76, 0.22, 0.76],
          { parent },
        );
        if (!d.level)
          d.box(
            parent + ".lamp",
            "CanopyLight",
            "accent",
            [axis - hand * 0.68, y + h - 0.054, at],
            [0.26, 0.105, 2.38],
            { parent },
          );
      }
    }
  }
}

/** @param d - Survey. @param p - Fabrication and programme pins.
 * @param layout - Fitted common base. @returns The street attachment.
 * Divide the podium along shaft reservations. Full-width concourses connect
 * every flight even if consecutive towers are staggered in depth. */
export function concourse(d: Draft, p: Skyscrapers, layout: ReturnType<typeof towerPlan>) {
  const { base, lobby, shafts } = layout,
    { width, depth, z } = base;
  const back = z - depth / 2,
    front = z + depth / 2,
    b = { west: -width / 2, east: width / 2, back, front };
  d.group("podium", "Podium", [0, 0, z], "building", "retail");
  const o = { parent: "podium", solid: true };
  d.box("podium.base", "Foundation", "floor", [0, 0.27, z], [width + 0.45, 0.54, depth + 0.45], o);
  for (let f = 0; f < lobby.floors; f++) {
    const id = "podium.f" + String(f),
      y = 0.54 + lobby.rise * f;
    d.group(id, "OfficeSuite", [0, y, z], "podium", "retail");
    skin(d, id, b, y, lobby.rise - 0.16, p.bay, !f);
    for (const [k, t] of shafts.entries()) {
      const key = id + ".s" + String(k),
        { s, x } = t;
      const west = k === 0 ? b.west : s.x - (s.width + p.gap) / 2;
      const east = k + 1 === shafts.length ? b.east : s.x + (s.width + p.gap) / 2;
      const strip = { west, east, back, front };
      d.group(key, "Stairwell", [x, y, t.z], id);
      if (f) deck(d, key, t, strip, y, 0.16, "floor");
      if (f + 1 === lobby.floors) deck(d, key, t, strip, base.height - 0.08, 0.08, "stone");
      stair(d, key, t, y, lobby.rise);
      arcade(d, key, t, { west, east, back, front }, y, lobby.rise - 0.16);
      // A rear row of structural piers and glazed shop screens flank a
      // through shopping gallery. Keep the cross aisle clear of every core.
      const limit = Math.min(...shafts.map((a) => a.z - a.well.length / 2)) - 2;
      if (limit - back > 3) {
        const n = Math.max(1, Math.floor((east - west) / 8)),
          w = (east - west) / n;
        for (let i = 0; i < n; i++) {
          const X = west + w * i;
          if (i || k)
            d.box(
              key + ".pier",
              "Column",
              "stone",
              [X, y + (lobby.rise - 0.16) / 2, limit],
              [0.46, lobby.rise - 0.16, 0.46],
              { parent: key, solid: true },
            );
          d.box(
            key + ".shop",
            "Partition",
            "glass",
            [X + w / 2, y + 1.16, limit],
            [w - 2.45, 2.32, 0.07],
            { parent: key, solid: true },
          );
          if (i)
            d.box(
              key + ".return",
              "Partition",
              "plaster",
              [X, y + (lobby.rise - 0.16) / 2, (back + limit) / 2],
              [0.12, lobby.rise - 0.16, limit - back - 0.35],
              { parent: key, solid: true },
            );
        }
      }
    }
  }
  const span = Math.min(width * 0.58, 17),
    h = Math.min(4.5, lobby.rise - 0.28);
  d.box("podium.awning", "Canopy", "trim", [0, h, front + p.canopy / 2], [span, 0.35, p.canopy], o);
  d.box(
    "podium.landing",
    "Landing",
    "stone",
    [0, 0.27, front + p.canopy / 2 + 0.43],
    [span, 0.54, p.canopy + 0.41],
    o,
  );
  for (let i = 0; i < 3; i++) {
    const height = 0.18 * (3 - i);
    d.box(
      "podium.step" + String(i),
      "StairTread",
      "stone",
      [0, height / 2, front + p.canopy + 0.635 + (i + 0.5) * 0.38],
      [span * 0.62, height, 0.38],
      o,
    );
  }
  for (const s of [-1, 1])
    d.box(
      "podium.pier",
      "Column",
      "metal",
      [s * span * 0.46, (h + 0.54) / 2, front + p.canopy * 0.86],
      [0.32, h - 0.54, 0.32],
      o,
    );
  return { id: "podium.entry", position: [0, 0.54, front] as V, yaw: 0 };
}

/** @param d - Worker survey. @param p - Programme. @param t - Core dimensions.
 * @param stage - One surveyed transfer block. @param signal - Worker cancellation.
 * @returns Nothing. The walking envelope is separated from the rain screen.
 * Retail and service decks stay open. Private suites use communicating bedrooms
 * while office and hotel doors address a central passage. */
export function occupiedStage(
  d: Draft,
  p: Skyscrapers,
  t: TowerPlan,
  stage: TowerPlan["stages"][number],
  signal?: AbortSignal,
) {
  const { b, depth, left, right, floors, rise, bottom, top } = stage;
  const { x, z } = t,
    bounds = { west: x - left, east: x + right, back: z - depth, front: z + depth };
  const home = p.use === "residential",
    finish = home || p.use === "hotel" ? "wood" : "floor";
  for (let f = 0; f < floors; f++) {
    signal?.throwIfAborted();
    const y = bottom + f * rise,
      parent = b.id + ".level" + String(f),
      h = rise - 0.16;
    d.group(parent, "Stairwell", [x, y, z], b.id);
    deck(d, parent, t, bounds, y, f ? 0.16 : 0.08, finish);
    const last = f + 1 === floors;
    if (last && !b.final) deck(d, parent, t, bounds, top - 0.08, 0.08, "stone");
    if (last && b.final)
      d.box(
        parent + ".cap",
        "RoofDeck",
        "roof",
        [x + (right - left) / 2, top - 0.08, z],
        [left + right, 0.16, 2 * depth],
        { parent, solid: true },
      );
    stair(d, parent, t, y, last && b.final ? undefined : rise);
    skin(d, parent, bounds, y, h, Math.max(4, p.bay * 1.8));
    // A suspended strip lights the passage. It stops outside the well
    // and is split by floor so a failed bay cannot take out another level.
    if (d.level < 2)
      for (const side of [-1, 1]) {
        const u = x + side * (t.well.width / 2 + 0.71),
          length = 2 * depth - 0.35;
        d.box(
          parent + ".soffit",
          "Cornice",
          "plaster",
          [u, y + h - 0.041, z],
          [1.41, 0.082, length],
          { parent },
        );
        if (!d.level)
          d.box(
            parent + ".strip",
            "CanopyLight",
            "accent",
            [u, y + h - 0.101, z],
            [0.145, 0.04, length - 0.42],
            { parent },
          );
      }
    suites(d, p, parent, t, stage, y, h);
  }
}

/** @param d - Survey. @param p - Occupancy. @param floor - Landing owner.
 * @param t - Shaft. @param stage - Fitted room boundaries. @param y - Datum.
 * @param h - Ceiling height. @returns Nothing. Keep the access passage continuous.
 * A broad residential lease has a separate sleeping room behind its day room. */
function suites(
  d: Draft,
  p: Skyscrapers,
  floor: string,
  t: TowerPlan,
  stage: TowerPlan["stages"][number],
  y: number,
  h: number,
) {
  if (p.use === "service" || p.use === "retail") return;
  const home = p.use === "residential",
    privateRoom = home || p.use === "hotel";
  const { x, z } = t,
    { depth } = stage;
  const inside = t.well.width / 2 + 1.42;
  const pitch = home ? 8.2 : p.use === "hotel" ? 4.6 : p.use === "civic" ? 10 : 6.8;
  const n = Math.max(1, Math.round((2 * depth) / pitch)),
    run = (2 * depth - 0.3) / n;
  for (const s of [-1, 1]) {
    const outer = (s < 0 ? stage.left : stage.right) - 0.15,
      span = outer - inside;
    if (span < 1.6) continue;
    for (let k = 0; k < n; k++) {
      const id = floor + (s < 0 ? ".left" : ".right") + String(k),
        start = z + depth - 0.15 - k * run;
      const door = start - run * (0.39 + 0.22 * d.random(id));
      const at = (u: number, v: number, w: number): V => [x + s * u, y + v, w];
      d.group(id, privateRoom ? "Apartment" : "OfficeSuite", at(inside, 0, door), floor, p.use);
      const o = { parent: id, solid: true };
      const divide = (u: number, centre: number) => {
        for (const [lo, hi] of [
          [start - run + 0.06, centre - 0.55],
          [centre + 0.55, start - 0.06],
        ] as const) {
          d.box(
            id + ".wall",
            "Partition",
            "plaster",
            at(u, h / 2, (lo + hi) / 2),
            [0.12, h, hi - lo],
            o,
          );
          if (!d.level && u === inside) {
            // A finish applied to the corridor side needs no hidden faces.
            const face = new Bay(d, at(u - 0.063, 0, (lo + hi) / 2), (-s * Math.PI) / 2);
            face.face(
              id,
              id + ".plinth",
              "Skirting",
              privateRoom ? "wood" : "metal",
              0,
              0.08,
              0,
              hi - lo,
              0.16,
            );
            face.face(
              id,
              id + ".frieze",
              "CornerBand",
              privateRoom ? "wood" : "panel",
              0,
              2.17,
              0,
              hi - lo,
              0.085,
            );
          }
        }
        d.box(
          id + ".lintel",
          "DoorLintel",
          "plaster",
          at(u, (h + 2.12) / 2, centre),
          [0.12, h - 2.12, 1.1],
          o,
        );
        if (d.level === 0 && u === inside)
          for (const side of [-1, 1])
            d.box(
              id + ".trim",
              "DoorJamb",
              privateRoom ? "wood" : "panel",
              at(u, 1.06, centre + side * 0.52),
              [0.18, 2.12, 0.06],
              o,
            );
      };
      divide(inside, door);
      if (k)
        d.box(
          id + ".return",
          "Partition",
          "plaster",
          at((inside + outer) / 2, h / 2, start),
          [span + 0.12, h, 0.12],
          o,
        );
      if (home && span >= 5.1) divide(inside + span * 0.55, start - run * 0.63);
      else if (home && run >= 5.2) {
        const long = span - 1.26;
        if (long > 0.3)
          d.box(
            id + ".screen",
            "Partition",
            "plaster",
            at(outer - long / 2, h / 2, start - run * 0.67),
            [long, h, 0.12],
            o,
          );
      }
    }
  }
}

/** @param p - Fitted tower controls. @returns Two eye-level inspection positions. */
export function views(p: Skyscrapers): readonly GalleryCameraLocation[] {
  const { base, shafts } = towerPlan(p),
    t = shafts[0],
    stage = t?.stages[0];
  if (!t || !stage) throw Error("Missing shaft");
  const y = stage.bottom + 1.57,
    x = t.x + 1.67,
    z = t.z + stage.depth - 0.88;
  return [
    {
      id: "concourse",
      label: "Podium",
      description: "Retail concourse and rising flights",
      eye: [t.x + 1.35, 2.15, Math.min(t.z + 17, base.z + base.depth / 2 - 2)],
      target: [t.x - 1, 2.6, t.z],
      fov: 1.28,
      owners: ["podium.base"],
    },
    {
      id: "landing",
      label: "Tower passage",
      description: "Suite doors and thermal glazing",
      eye: [x, y, z],
      target: [x + 0.6, y + 0.08, t.z - stage.depth],
      fov: 1.5,
      owners: [stage.b.id + ".level0.deck"],
    },
  ];
}
