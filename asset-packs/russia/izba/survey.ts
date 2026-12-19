import { timberRooms, annex, annexMouth } from "./interior";
import { Draft, type V } from "@scenurgy/buildings-pack/houses/draft";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import { Elevation } from "../elevation";
import type { Izba } from "./parameters";
import { layWall, type Bore } from "./wall";
import { windowBay } from "./window";
import { crown } from "./roof";
import { porch } from "./porch";

/** @param p - Fabrication controls. @param span - Full facade length in metres.
 * @param count - Nominal opening count. @param hasDoor - Reserve a doorway first.
 * @returns Fitted pitch and door index shared with the entry witness. */
function grid(p: Izba, span: number, count: number, hasDoor: boolean) {
  const available = span - 0.94;
  const n = Math.max(
    hasDoor ? 1 : 0,
    Math.min(
      Math.max(count, hasDoor ? 1 : 0),
      Math.floor(available / Math.max(1.12, p.trim * 2.85 + 0.62)),
    ),
  );
  const cell = available / Math.max(n, 1),
    door = hasDoor ? Math.round(p.doorPosition * (n - 1)) : -1;
  return { cell, n, door };
}

/** @param p - Resolved house. @returns Net entry dimensions for the surveyed porch. */
export function porchAccess(p: Izba) {
  if (!p.interior) return;
  const side = p.entrance === "east";
  const { cell } = grid(
    p,
    side ? p.depth : p.width,
    side ? p.returns : p.entrance === "front" ? p.front : p.rear,
    true,
  );
  return {
    doorWidth: Math.min(p.doorWidth, cell - 0.21) - 0.012,
    doorHeight: 2.08,
    wallThickness: 0.24,
  };
}

/** Lay out a complete aperture schedule before cutting *any* courses. Reserve
 * an entrance first, then partition the remaining frontage. A high bay count
 * on a short wall reduces actual count rather than crushing the door or
 * hiding one window behind another. Abandonment boards up existing openings;
 * an independent repair roll can return one in an otherwise derelict house. */
function facade(
  e: Elevation,
  p: Izba,
  side: string,
  span: number,
  count: number,
  floor: number,
  masonry: boolean,
) {
  const { d } = e,
    base = p.plinth + floor * p.storeyHeight,
    parent = side + ".f" + String(floor + 1);
  d.group(parent, "Storey", e.at(0, base), "building");
  const balcony = floor === 1 && side === "front" && p.balcony > 0;
  const entrance = !floor && side === p.entrance;
  const stacked = side === "front" && p.entrance === "front" && p.balcony > 0 && p.floors === 2;
  const hasDoor = entrance || balcony;
  const { cell, n, door } = grid(p, span, count, hasDoor);
  const openings: Bore[] = [];
  if (p.interior && !floor && side === "west" && p.wing >= 1) openings.push(annexMouth(p));
  for (let i = 0; i < n; i++) {
    const x = cell * (i + 0.5 - n / 2);
    if (i === door) {
      const w = Math.min(p.doorWidth, cell - 0.21);
      const o = { id: parent + ".entrance", x, y: base, w, h: 2.084 };
      const width = balcony
        ? Math.max(w + 0.43, Math.min(p.balcony * span, span - 0.33 - 2 * Math.abs(x)))
        : Math.max(w + 0.38, Math.min(p.canopy, cell + 0.32));
      porch(e, p, o, width, balcony, stacked);
      // The room floor stops at the inner log face and the balcony at
      // the outer one. A timber threshold bridges the full 240 mm reveal.
      if (p.interior && balcony)
        e.box(
          o.id,
          o.id + ".sill",
          "FloorSlab",
          "beam",
          x,
          base - 0.07,
          -0.12,
          w,
          0.14,
          0.24,
          true,
        );
      openings.push(o);
    } else {
      const id = parent + ".w" + String(i);
      const boarded =
        d.random(id + ".board") < 1 - (1 - p.boarding) * (1 - p.abandonment ** 2 * 0.9) &&
        d.random(id + ".repair") >= p.repairs;
      const shutter =
        !boarded && d.random(id + ".shutter") < p.shutters && cell > 1.68 + p.trim * 2;
      const w = Math.min(
        p.openingWidth,
        cell - 2.65 * p.trim - 0.08,
        shutter ? cell * 0.5 - p.trim * 1.49 - 0.04 : Infinity,
      );
      const h = Math.min(p.openingHeight, p.storeyHeight - p.sill - 0.47);
      const o = { id, x, w, y: base + p.sill, h };
      windowBay(e, p, o, boarded, shutter, masonry);
      openings.push(o);
    }
  }
  layWall(e, p, parent, span, base, openings, masonry, side === "east" || side === "west");
  if (entrance && p.interior)
    return {
      id: parent + ".threshold",
      position: e.at(cell * (door + 0.5 - n / 2), base),
      yaw: e.yaw,
    };
  return undefined;
}
/** @param d - Worker drawing. @param p - Current house.
 * @returns Nothing. Lean-tos of a metre or more admit a service passage. */
function wing(d: Draft, p: Izba) {
  const w = p.wing;
  if (!w) return;
  const length = p.depth * p.wingLength,
    z = (p.depth - length) * (p.wingOffset - 0.5),
    x = -(p.width + w) / 2,
    h = p.storeyHeight * 0.82,
    y = p.plinth + h,
    opts = { parent: "wing" };
  d.group("wing", "Outshot", [x, 0, z], "building");
  d.box(
    "wing.base",
    "Foundation",
    "stone",
    [x, p.plinth / 2, z],
    [w + 0.06, p.plinth, length + 0.08],
    { ...opts, solid: true },
  );
  if (p.interior && w >= 1) annex(d, p);
  else
    d.box("wing.core", "ExteriorWall", "panel", [x, p.plinth + h / 2, z], [w, h, length], {
      ...opts,
      solid: true,
    });
  const n = d.level === 2 ? 0 : Math.floor(length / p.plank);
  for (let i = 0; i < n; i++)
    d.box(
      "wing.b" + String(i),
      "SidingBoard",
      "wood",
      [x - w / 2, p.plinth + h / 2, z + length * ((i + 0.5) / n - 0.5)],
      [0.062, h, (length / n) * 0.938],
      opts,
    );
  const rise = Math.min(0.43, w * 0.27),
    slope = rise / w,
    over = 0.23,
    run = w + over;
  d.box(
    "wing.roof",
    "ShedRoof",
    "roof",
    [x - over / 2, y + (slope * (w - over)) / 2, z],
    [run * Math.hypot(1, slope), 0.14, length + 0.42],
    { ...opts, rotateZ: Math.atan(slope) },
  );
  for (const s of [-1, 1]) {
    const key = s > 0 ? "wing.front" : "wing.back",
      a = z + (length * s) / 2;
    d.face(
      key,
      "GableWall",
      "wood",
      [0, 0, s],
      [
        [x - w / 2, y, a],
        [x + w / 2, y, a],
        [x + w / 2, y + rise, a],
      ],
      opts,
    );
    d.beam(
      key + ".edge",
      "Bargeboard",
      "trim",
      [x - w / 2 - over, y - slope * over, a + s * 0.21],
      [x + w / 2, y + rise, a + s * 0.21],
      0.18,
      0.077,
      opts,
    );
  }
  if (w > 1.22 && !p.interior) {
    const id = "wing.window",
      u = x,
      v = y - h * 0.49,
      r = Math.min(w * 0.61, 1.21);
    d.group(id, "Window", [u, v, z + length / 2], "wing");
    d.box(
      id + ".trim",
      "WindowFrame",
      "trim",
      [u, v, z + length / 2 + 0.042],
      [r, h * 0.55, 0.105],
      { parent: id },
    );
    d.box(
      id + ".pane",
      "WindowPane",
      "glass",
      [u, v, z + length / 2 + 0.11],
      [r - 0.21, h * 0.55 - 0.23, 0.04],
      { parent: id },
    );
    d.box(
      id + ".bar",
      "GlazingBar",
      "light",
      [u, v, z + length / 2 + 0.14],
      [0.051, h * 0.55 - 0.16, 0.027],
      { parent: id },
    );
  }
}
/** @param p - Validated independent construction inputs. @param seed - Local
 * variation. @param level - 0/1/2, never an implicit material tier. @param
 * interactive - Build Models mechanisms. @param signal - Optional worker
 * cancellation. @returns The actual contact stock and one draw schedule.
 * Keep the masonry podium and timber storey independent even when painted
 * the same colour, so an inspection cut always reveals the proper substance. */
export function surveyIzba(
  p: Izba,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
): BuildingSurvey {
  signal?.throwIfAborted();
  const d = new Draft(level, seed, interactive);
  const entries: BuildingSurvey["entries"][number][] = [];
  const bearings: { id: string; center: V; size: V }[] = [];
  d.box(
    "base",
    "Foundation",
    "stone",
    [0, p.plinth / 2, 0],
    [p.width + 0.13, p.plinth, p.depth + 0.13],
    { solid: true },
  );
  for (let f = 0; f < p.floors; f++) {
    const masonry = f === 0 && p.floors === 2 && p.lower !== "timber";
    const id = "core" + String(f),
      center: V = [0, p.plinth + p.storeyHeight * (f + 0.5), 0];
    if (!p.interior)
      d.box(id, "ExteriorWall", masonry ? "plaster" : "dark", center, [
        p.width - 0.46,
        p.storeyHeight,
        p.depth - 0.46,
      ]);
    if (!p.interior) bearings.push({ id, center, size: [p.width, p.storeyHeight, p.depth] });
    const front = facade(
      new Elevation(d, 0, p.depth / 2),
      p,
      "front",
      p.width,
      p.front,
      f,
      masonry,
    );
    if (front) entries.push(front);
    const yard = facade(
      new Elevation(d, Math.PI, p.depth / 2),
      p,
      "yard",
      p.width,
      p.rear,
      f,
      masonry,
    );
    if (yard) entries.push(yard);
    signal?.throwIfAborted();
    const east = facade(
      new Elevation(d, Math.PI / 2, p.width / 2),
      p,
      "east",
      p.depth,
      p.returns,
      f,
      masonry,
    );
    if (east) entries.push(east);
    facade(
      new Elevation(d, -Math.PI / 2, p.width / 2),
      p,
      "west",
      p.depth,
      p.wing && !f ? 0 : p.returns,
      f,
      masonry,
    );
    if (!p.interior || f + 1 === p.floors)
      d.box(
        "plate" + String(f),
        "TieBeam",
        "floor",
        [0, p.plinth + (f + 1) * p.storeyHeight - 0.057, 0],
        [p.width + 0.13, 0.115, p.depth + 0.13],
      );
  }
  signal?.throwIfAborted();
  if (p.interior) timberRooms(d, p, entries[0]?.position);
  wing(d, p);
  crown(d, p, p.plinth + p.floors * p.storeyHeight);
  return {
    d,
    bearings,
    entries,
    area: p.width * p.depth * p.floors + p.wing * p.depth * p.wingLength,
  };
}
