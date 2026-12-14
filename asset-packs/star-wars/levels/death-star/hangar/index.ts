import { type Vec3 } from "@scenurgy/contracts";
import {
  cast,
  door,
  faces,
  hands,
  schema,
  socket,
  surface,
  writer,
  type Detail,
  type Sign,
} from "../shared/casting";
import { bulkhead, pilaster } from "../shared/bulkhead";
import type { StationFinish } from "../shared/finish";
import type { StationWriter } from "../station/writer";
import { dais, hoist, markings, mouth } from "./fittings";

export const glazing = {
  depth: [34, 56, 0.5, 42, "Run length (m)", "Structure"],

  window: [0.48, 0.86, 0.01, 0.76, "Glazed fraction", "Sightline"],
  glassHeight: [2.8, 4, 0.1, 3.5, "Pane height (m)", "Sightline"],
  sill: [0.5, 1, 0.05, 0.75, "Sill (m)", "Sightline"],
  panes: [3, 9, 1, 5, "Glazing divisions", "Sightline"],
  west: [true, "Observation deck on west", "Sightline"],
} as const;
export const bayProfile = schema({
  ...surface,
  ...glazing,
  upper: [6.4, 8.4, 0.1, 7.2, "Observation deck (m)", "Sightline"],
  width: [46, 60, 0.5, 52, "Span (m)", "Structure"],
  height: [17, 26, 0.5, 20, "Headroom (m)", "Structure"],
  cheek: [1.5, 4, 0.1, 2.3, "Apron margin (m)", "Portal"],
  corner: [0.75, 4, 0.05, 1.6, "Corner radius (m)", "Portal"],
  pitch: [5, 9, 0.25, 6, "Inner door spacing (m)", "Portal"],
  bridges: [1, 5, 1, 3, "Suspension gantries", "Rigging"],
  seats: [1, 4, 1, 3, "Saddles per gantry", "Rigging"],
  drop: [3, 5, 0.25, 3.25, "Suspension drop (m)", "Rigging"],
  lamps: [2, 8, 1, 5, "Strip groups per wall", "Lighting"],
  panels: [5, 14, 1, 8, "Wall cassettes", "Structure"],
  size: [5, 10, 0.25, 7, "Platform span (m)", "Deck"],
  steps: [4, 10, 1, 7, "Platform steps", "Deck"],
  rise: [0.12, 0.18, 0.005, 0.16, "Platform riser (m)", "Deck"],
  centre: [-5, 5, 0.25, 2, "Platform station (m)", "Deck"],
  lane: [9, 16, 0.5, 12, "Approach half-span (m)", "Deck"],
  stripes: [2, 8, 1, 5, "Apron marks", "Deck"],
  platform: [true, "Show raised station", "Deck"],
});
type Bay = ReturnType<typeof bayProfile.resolve>;
export type BayEdits = Partial<Bay>;

/** Cut the entire side wall into four solids. A real glass panel fills the
 * hole and blocks physical contact; its sightline is transmissive. */
function longWall(w: StationWriter, c: Bay, side: Sign, open: boolean) {
  const x = side * (c.width / 2 - 0.15),
    z = c.depth / 2,
    id = side === 1 ? "east" : "west",
    edge = z * c.window;
  const bottom = c.upper + c.sill,
    top = bottom + c.glassHeight;
  if (open) {
    for (const s of hands)
      w.box(
        id + ".return" + String(s),
        "wall",
        "wall",
        [x, c.height / 2, (s * (z + edge)) / 2],
        [0.3, c.height, z - edge],
        true,
      );
    w.box(id + ".low", "wall", "wall", [x, bottom / 2, 0], [0.3, bottom, 2 * edge], true);
    w.box(
      id + ".upper",
      "wall",
      "wall",
      [x, (top + c.height) / 2, 0],
      [0.3, c.height - top, 2 * edge],
      true,
    );
    w.box(
      id + ".observation",
      "glass",
      "glass",
      [x, (bottom + top) / 2, 0],
      [0.072, c.glassHeight, 2 * edge],
      true,
    );
    for (let k = 0; k <= c.panes; k++)
      w.box(
        id + ".bar" + String(k),
        "frame",
        "frame",
        [x - side * 0.08, (bottom + top) / 2, edge * ((2 * k) / c.panes - 1)],
        [0.45, c.glassHeight, 0.145],
        true,
      );
    for (const [k, v] of [bottom, top].entries())
      w.box(
        id + ".lip" + String(k),
        "frame",
        "ink",
        [x - side * 0.11, v, 0],
        [0.5, 0.2, 2 * edge + 0.15],
        true,
      );
  } else {
    w.box(id + ".closed", "wall", "wall", [x, c.height / 2, 0], [0.3, c.height, c.depth], true);
  }
  // Lower lamps stay under the sill and the top fluting starts above the
  // entire window, even with an unusually high director-specified deck.
  for (let i = 0; i < c.panels; i++) {
    const p = id + ".field" + String(i),
      t = ((i + 0.5) * c.depth) / c.panels - z,
      a = c.depth / c.panels;
    w.box(p, "plate", "frame", [x - side * 0.155, 3.3, t], [0.1, 5.95, a - 0.15]);
    w.box(p + ".leaf", "plate", "wall", [x - side * 0.216, 3.3, t], [0.04, 5.41, a - 0.36]);
    w.box(p + ".reveal", "frame", "ink", [x - side * 0.226, 5.6, t], [0.061, 0.48, a - 0.47]);
    if (w.lod < 2)
      for (let j = 0; j < 3; j++) {
        w.box(
          p + ".slit" + String(j),
          "grille",
          "alloy",
          [x - side * 0.26, 5.46 + 0.14 * j, t],
          [0.035, 0.037, a - 0.65],
        );
        w.box(
          p + ".rail" + String(j),
          "trim",
          "alloy",
          [x - side * 0.19, (top + c.height) / 2, t + (j - 1) * a * 0.3],
          [0.1, c.height - top, 0.08],
        );
      }
  }
  for (let k = 0; k < c.lamps; k++)
    pilaster(
      w,
      id + ".lamp" + String(k),
      x - side * 0.33,
      0.45,
      ((k + 0.5) * c.depth) / c.lamps - z,
      -side,
      4.7,
      k % 3 === 1,
    );
}
function flightDeck(w: StationWriter, c: Bay, at: Vec3[][]) {
  const { height: h, bridges: b } = c,
    x = c.width / 2,
    z = c.depth / 2;
  w.box("flight", "deck", "deck", [0, -0.13, 0], [2 * x, 0.26, 2 * z], true);
  bulkhead(w, "entrance", x, -z, h, [-c.pitch / 2, c.pitch / 2]);
  for (const s of hands) longWall(w, c, s, s === (c.west ? -1 : 1));
  mouth(w, x, z, h, c.cheek, c.corner);
  markings(w, x, z, c.lane, c.stripes);
  if (c.platform) dais(w, c.centre, c.size, c.steps, c.rise);
  w.box("roof.lid", "shell", "ink", [0, h + 0.14, 0], [2 * x, 0.28, 2 * z], true);
  for (const [i, row] of at.entries()) {
    const a = row[0];
    if (!a) throw Error("Empty cradle row");
    hoist(w, "roof.hoist" + String(i), x, h, a[2], (c.width - 5) / c.seats, c.drop, c.seats);
  }
  for (let i = 0; i <= b; i++) {
    const p = "roof.light" + String(i),
      u = -z + 1.75 + (i * (2 * z - 3.5)) / b;
    w.box(p, "plate", "frame", [0, h - 0.1, u], [c.width - 0.35, 0.2, 1.32]);
    const groups = faces(w, 14, 8, 4);
    for (let k = 0; k < groups; k++) {
      const step = (c.width - 1.25) / groups;
      w.box(
        p + ".bar" + String(k),
        "light",
        "lamp",
        [(k - (groups - 1) / 2) * step, h - 0.23, u],
        [step - 0.24, 0.065, 0.45],
      );
    }
  }
  // Rear wall: shallow service recesses, status boards and a raised
  // warning band. Keep them outside both passenger clearances.
  for (const side of hands) {
    const id = "back" + String(side),
      u = x * 0.61 * side;
    w.box(id, "frame", "ink", [u, 2.34, 0.33 - z], [9.1, 4.68, 0.14]);
    w.box(id + ".plate", "console", "alloy", [u, 2.34, 0.43 - z], [8.8, 4.36, 0.08]);
    const n = faces(w, 11, 7, 3);
    for (let i = 0; i < n; i++) {
      const a = u - 4 + ((i + 0.5) * 8) / n;
      w.box(
        id + ".strip" + String(i),
        "grille",
        "frame",
        [a, 2.42, 0.5 - z],
        [7.5 / n, 3.68, 0.12],
      );
      for (let j = 0; j < faces(w, 4, 2, 1); j++)
        w.box(
          id + ".status" + String(4 * i + j),
          "light",
          i % 3 ? "blue" : "accent",
          [a, 1 + j * 0.48, 0.58 - z],
          [6 / n, 0.12, 0.05],
        );
    }
    for (let j = 0; j < 5; j++)
      w.box(
        id + ".rib" + String(j),
        "post",
        "frame",
        [side * (2 + (j * (x - 3)) / 5), h * 0.625, 0.36 - z],
        [0.26, h * 0.62, 0.31],
      );
  }
}
/** The same rear door spacing and glass seat serve the two mirror wings.
 * Width and suspension count alter the attachment graph, never a reused
 * airframe. All metal finishes may share an assembly-owned tile. */
export async function buildFlightBay(lod: Detail = 1, edits: BayEdits = {}, paint?: StationFinish) {
  const c = bayProfile.resolve(lod, edits),
    z = c.depth / 2;
  const side: Sign = c.west ? -1 : 1;
  const window: Vec3 = [(side * c.width) / 2, c.upper + c.sill + c.glassHeight / 2, 0];
  const rows = Array.from({ length: c.bridges }, (_, i) =>
    Array.from(
      { length: c.seats },
      (_, j): Vec3 => [
        ((j - (c.seats - 1) / 2) * (c.width - 5)) / c.seats,
        c.height - c.drop,
        c.depth * ((i + 0.5) / c.bridges - 0.5),
      ],
    ),
  );
  const sockets = hands.map((s) => door(s < 0 ? "west" : "east", [(s * c.pitch) / 2, 0, -z]));
  const anchors = rows.flatMap((row, i) =>
    row.map((at, j) => socket("cradle." + String(i) + "." + String(j), "cradle", at, -1)),
  );
  const w = writer(lod, c, paint);
  const model = await cast(
    w,
    () => {
      flightDeck(w, c, rows);
    },
    sockets,
    [socket("observation", "window", window, side), ...anchors],
    c.cutaway,
  );
  return {
    ...model,
    window,
    rows,
    c,
    facts: { ...model.facts, "Suspension sockets": anchors.length, "Window centre (m)": window[1] },
  };
}
