import type { HallDetail } from "../../halls/controls";
import { Stock, profile, seal, arc, descent, display, type Piece, sides, walls } from "../kit";
import { instrumentPier, pedestalScreen } from "../colonnade";

/** Paired control stations below a raised, level spine. The inspector
 * controls the actual bridge width and rise separately from its finish. */
export const beaconProfile = profile(
  {
    width: [13, 20, 0.1, 14, "Room width (m)", "Plan"],
    depth: [9, 16, 0.1, 11, "Room depth (m)", "Plan"],
    height: [4.3, 7, 0.1, 4.7, "Ceiling (m)", "Plan"],
    spine: [3.2, 4.6, 0.1, 3.5, "Bridge width (m)", "Bridge"],
    drop: [0.35, 0.79, 0.01, 0.54, "Recess depth (m)", "Bridge"],
    steps: [3, 5, 1, 3, "Steps per flank", "Bridge"],
    screenPairs: [1, 4, 1, 3, "Console pairs", "Workstations"],
    displayWidth: [1.12, 2.08, 0.01, 1.73, "Wall display span (m)", "Workstations"],
    lensRadius: [0.33, 0.57, 0.01, 0.47, "Lens radius (m)", "Workstations"],
    decks: [1, 2, 1, 2, "Equipped sides", "Workstations"],
  },
  {
    trim: 0xd3d6e4,
    inlay: 0x46698c,
    wall: 0x9da6b7,
    floor: 0x9b9cab,
    stone: 0x182537,
    polish: 0.56,
  },
);
type Settings = typeof beaconProfile.defaults;

/** Reusable recessed station facing local +Z. Suspended head and base
 * share a single axis, with two clear sight lines to the large screens. */
export function beaconStation(p: Piece, c: Settings) {
  const h = c.height + c.drop,
    r = c.lensRadius;
  p.box("stone", -3.25, 3.25, 0, h, 0, 0.13, "solid");
  const desk = p.mount("reader", "console", [0, 0, 1.13]);
  desk.turn("alloy", [
    [0, 0.62],
    [1.21, 0.62],
    [1.21, 0],
  ]);
  desk.turn(
    "alloy",
    [
      [0, 0.62],
      [1.21, 0.62],
      [1.21, 0],
    ],
    16,
    1,
    0,
    "proxy",
  );
  desk.child("lens", "lamp").turn("light", [
    [1.23, r * 0.85],
    [1.23, 0],
  ]);
  desk.child("ring", "collar").turn("ink", [
    [1.21, r],
    [1.26, r],
    [1.26, r * 0.85],
    [1.22, r * 0.85],
  ]);
  const head = p.child("head", "device", [0, h, 1.13]);
  head.turn("wall", [
    [-1.13, 0],
    [-1.13, 0.45],
    [-0.88, 0.64],
    [0, 0.64],
  ]);
  head.child("optic", "lamp").turn("light", [
    [-1.14, 0],
    [-1.14, r * 0.69],
  ]);
  const ledge = p.child("bridge", "panel", [0, 0, 0.13]);
  ledge.box("trim", -0.69, 0.69, 0, h - 0.62, 0, 0.43, "solid");
  display(ledge.child("readout", "console", [0, 1.66, 0.44]), 1.05, 0.74);
  for (const s of sides) {
    const x = s * (0.82 + c.displayWidth / 2),
      y = 1.65;
    const panel = p.child("screen" + String(s), "screen", [x, y, 0.16]);
    panel.box("alloy", -c.displayWidth / 2, c.displayWidth / 2, 0, h - y - 0.62, 0, 0.27, "solid");
    panel.rect(
      "trim",
      0.055 - c.displayWidth / 2,
      c.displayWidth / 2 - 0.055,
      0.066,
      h - y - 0.71,
      0.275,
    );
    const lamp = p.child("strip" + String(s), "lamp", [x, h - 0.014, 1.38]);
    lamp.tile("light", -0.65, 0.65, -0.45, 0.45, 0);
    for (const k of sides)
      for (const j of [0, 1]) {
        const signal = panel.child("lamp" + String(k) + "-" + String(j), "lamp", [
          k * (c.displayWidth / 2 - 0.14),
          0.13 + j * 0.11,
          0.28,
        ]);
        signal.rect(j ? "signal" : "light", -0.032, 0.032, 0, 0.06, 0);
      }
    const width = 2.34 / c.screenPairs;
    for (let i = 0; i < c.screenPairs; i++)
      pedestalScreen(
        p.mount("console" + String(s) + "-" + String(i), "console", [
          s * (0.75 + width * (i + 0.5)),
          0,
          0.19,
        ]),
        width - 0.071,
        1.29,
      );
  }
}

/** A strip of level floor joins both sockets even though both side bays
 * have a different datum. Steps are actual contact triangles, not decals. */
export function buildBeaconRoom(lod: HallDetail, edits: Partial<Settings> = {}) {
  const c = beaconProfile.resolve({ ...edits, lod }),
    w = new Stock(c, lod),
    sockets = walls(w, -c.drop);
  const x = c.width / 2,
    d = c.depth / 2,
    a = c.spine / 2;
  const floor = w.room.child("deck", "pavement");
  floor.box("floor", -x, x, -c.drop - 0.2, -c.drop, -d, d, "solid");
  const walk = floor.child("bridge", "landing");
  walk.box("floor", -a, a, -c.drop, 0, -d, d, "solid");
  walk.child("runner", "runner").tile("inset", -0.71, 0.71, 0.31 - d, d - 0.31);
  for (const s of sides) {
    const stair = walk.child("descent" + String(s), "flight", [s * a, 0, 0], (s * Math.PI) / 2);
    descent(stair, d - 1.54, c.drop, 0.31 * c.steps, c.steps);
    if (s < 0 || c.decks === 2)
      beaconStation(
        floor.mount(
          "station" + String(s),
          "console",
          [s * (x - 0.233), -c.drop, 0],
          (-s * Math.PI) / 2,
        ),
        c,
      );
    const rail = walk.child("line" + String(s), "joint", [s * 0.57, 0, 0]);
    rail.tile("trim", -0.072, 0.072, 0.35 - d, d - 0.35, 0.006);
    for (const t of sides) {
      const pier = walk.mount(
        "post" + String(s) + "-" + String(t),
        "column",
        [s * (a + 0.74), -c.drop, t * (d - 0.24)],
        t === 1 ? Math.PI : 0,
      );
      instrumentPier(pier, c.height + c.drop, 0.247);
    }
  }
  // Ringed service decks and small recessed edge lamps distinguish
  // the well height from its raised pedestrian spine.
  for (const s of sides) {
    if (s < 0 || c.decks === 2) {
      const target = floor.child("service" + String(s), "medallion", [s * (x - 1.36), -c.drop, 0]);
      arc(target, "inset", 0.79, 1.39, 0.006);
      arc(target, "alloy", 1.21, 1.24, 0.009);
    }
    for (const k of sides) {
      const lamp = floor.child(
        "light" + String(s) + "-" + String(k),
        "lamp",
        [s * (x - 1.81), -c.drop, k * (d - 0.248)],
        k < 0 ? 0 : Math.PI,
      );
      lamp.box("alloy", -1.38, 1.38, 0, 0.44, 0, 0.11, "solid");
      lamp.rect("light", -1.18, 1.18, 0.12, 0.34, 0.114);
    }
  }
  const boss = walk.child("roundel", "medallion");
  arc(boss, "stone", 0, 1.18, 0.009);
  arc(boss, "inset", 0, 0.96, 0.012);
  arc(boss, "alloy", 0.65, 0.74, 0.015);
  return seal(w, sockets);
}
