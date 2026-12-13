import type { Socket } from "@scenurgy/levels-pack";
import { controls, type HallDetail } from "../controls";
import { endWall, windowBay, arch, blindDoor, column, effigy } from "../kit/masonry";
import { sides, Stock, type Piece } from "../kit/stock";
import { seal } from "../kit/seal";
import { capsuleLight, runnerChart } from "./roof";
import { flight, sideFlights } from "./stairs";

export const skylightProfile = controls(
  {
    width: [32, 54, 0.1, 40, "Hall span (m)", "Scale"],
    depth: [32, 54, 0.1, 38, "Length (m)", "Scale"],
    height: [9.2, 15, 0.1, 11.5, "Ceiling (m)", "Scale"],
    lights: [1, 7, 1, 4, "Ovoid roof lights", "Roof"],
    lengthRatio: [0.38, 0.84, 0.01, 0.69, "Glazed span / width", "Roof"],
    slotRatio: [0.22, 0.82, 0.01, 0.53, "Oval width / pitch", "Roof"],
    lip: [0.08, 0.65, 0.01, 0.32, "Bronze rim drop (m)", "Roof"],
    doorPairs: [1, 3, 1, 2, "Arched door pairs", "Stage"],
    ribs: [1, 5, 1, 4, "Proscenium ribs", "Stage"],
    rise: [1.6, 3, 0.1, 2.4, "Main rise (m)", "Stage"],
    stairs: [10, 22, 1, 15, "Main steps", "Stage"],
    stageRatio: [0.52, 0.88, 0.01, 0.76, "Stepped span / width", "Stage"],
    flanks: [1, 2, 1, 2, "Paired flights per wall", "Side terraces"],
    balcony: [2.5, 3.5, 0.1, 2.9, "Terrace height (m)", "Side terraces"],
    treads: [12, 24, 1, 16, "Side steps", "Side terraces"],
    windows: [2, 6, 1, 5, "Windows per side", "Side terraces"],
    effigies: [0, 2, 1, 2, "Votive pairs", "Fittings"],
    statueHeight: [3, 6.7, 0.1, 4.8, "Statue height (m)", "Fittings"],
  },
  {
    wall: 0x998c7c,
    stone: 0x706963,
    floor: 0xd9b882,
    trim: 0xe8d9bf,
    fabric: 0x1e3d92,
    inlay: 0x724339,
    gold: 0xe5ba79,
    softLight: 0xffefd6,
    glass: 0x336996,
  },
);
/** Independent pairs of radial ribs recall the reference's folded
 * proscenium. The arch begins at least one headroom above the stage and
 * springs into actual columns, not an unsupported sheet across the nave. */
function arcade(p: Piece, r: number, h: number, n: number) {
  const spring = h * 0.56,
    head = h - spring - 0.31;
  for (let j = 0; j < n; j++) {
    const row = p.child("arc" + String(j), "arch", [0, spring, j * 0.85]);
    arch(row, "wall", r, head, 0.31, 0.52);
    arch(row.child("gold", "inlay", [0, 0, 0.47]), "gold", r - 0.028, head - 0.028, 0.078, 0.06);
    if (!p.w.lod)
      arch(row.child("line", "inlay", [0, 0, 0.18]), "bronze", r - 0.019, head - 0.019, 0.04, 0.17);
    for (const s of sides) {
      const post = p.child("column" + String(j) + "-" + String(s), "column", [
        s * (r + 0.16),
        0,
        j * 0.85 + 0.25,
      ]);
      column(post, spring, 0.32, "shade", 12);
    }
  }
}

/** The room opens at its low −Z end. The opposite native passage, if
 * enabled, meets the top landing at its ACTUAL rise, not at the entry Y.
 * Two distinct routes remain independent: stair terraces do not imply
 * more Levels exits. */
export async function buildTempleSkylightHall(
  lod: HallDetail = 0,
  edits: Partial<ReturnType<typeof skylightProfile.resolve>> = {},
) {
  const c = skylightProfile.resolve({ ...edits, lod });
  const w = new Stock(c, lod),
    sockets: Socket[] = [];
  const x = c.width / 2,
    d = c.depth / 2,
    h = c.height;
  const stage = x * c.stageRatio,
    landing = 3.05,
    run = 5.15;
  const start = d - landing - run,
    limit = -d + 1.8;
  const floor = w.room.child("floor", "pavement");
  floor.box("carpet", -x, x, -0.29, 0, -d, d, "solid");
  endWall(w, sockets, -1, [0]);
  const rear = endWall(w, sockets, 1, c.rearExit ? [c.rise] : []);
  const back = rear.child("arcade", "structure", [0, c.rise, 0.25]);
  // Reserve a complete centre bay first, even in a narrow hall. Lamps
  // placed at uniform pitch from X=0 can otherwise intrude into wide ports.
  const throat = Math.max(
    c.portalWidth / 2 + 0.39,
    Math.min(1.87, (0.74 * stage) / (2 * c.doorPairs + 1)),
  );
  const spacing = (stage - throat - 0.38) / c.doorPairs;
  const radius = Math.min(1.87, spacing * 0.35);
  const doorH = (h - c.rise) * 0.77;
  const upper = w.room.child("landing", "landing", [0, 0, d - landing]);
  upper.box("carpet", -x, x, 0, c.rise, 0, landing, "solid");
  flight(
    w.room.child("stairs", "flight", [0, 0, start], Math.PI),
    stage * 2,
    run,
    c.rise,
    c.stairs,
  );
  for (let i = -c.doorPairs; i <= c.doorPairs; i++) {
    const offset = Math.sign(i) * (throat + 0.28 + (Math.abs(i) - 0.5) * spacing);
    const at = back.child("bay" + String(i), "structure", [offset, 0, 0]);
    if (i || !c.rearExit) blindDoor(at.child("door", "door"), i ? radius : throat, doorH, "timber");
    else {
      const r = throat;
      const spring = Math.max(c.portalHeight + 0.29, doorH - r);
      arch(at.child("arch", "arch", [0, spring, 0]), "gold", r, doorH - spring, 0.14, 0.21);
      for (const sign of sides) {
        const reveal = at.child("edge" + String(sign), "jamb", [sign * (r + 0.07), 0, 0]);
        reveal.box("gold", -0.07, 0.07, 0, spring, 0, 0.21);
      }
    }
    for (const s of sides) {
      if (i && Math.sign(i) !== s) continue;
      const lamp = at.child("lamp" + String(s), "sconce", [
        s * (i ? spacing * 0.5 : throat + 0.28),
        2,
        0.32,
      ]);
      lamp.box("gold", -0.075, 0.075, -0.15, 0.8, -0.31, -0.1);
      lamp.child("lens", "lamp").box("light", -0.067, 0.067, 0, 0.75, -0.09, 0.02);
      // A small, cool register below each warm vertical diffuser breaks the
      // otherwise continuous warm row without introducing another draw per light.
      lamp.child("diode", "beacon").box("cool", -0.062, 0.062, -0.11, -0.045, -0.09, 0.015);
    }
  }
  // The proscenium crosses the lower stair at the foot and frames the
  // opposite approach. Side stairs stop before the large flight begins.
  arcade(w.room.child("stage", "arch", [0, 0, start - 0.25], Math.PI), stage + 0.24, h, c.ribs);
  arcade(
    w.room.child("canopy", "arch", [0, 0, -d + 0.65], 0, true),
    stage + 0.24,
    h,
    Math.min(3, c.ribs),
  );
  const rowStart = limit + 2.35,
    rowEnd = start - 3.6;
  const span = (rowEnd - rowStart) / c.flanks;
  // Maintain the throat between the flights if walls are shortened.
  if (span < 8.8 || c.rise / c.stairs > 0.24 || c.balcony / c.treads > 0.24)
    throw RangeError("Temple stair rise or spacing exceeds its clear envelope");
  for (const s of sides) {
    floor
      .child("wing" + String(s), "landing")
      .box("stone", s < 0 ? -x : stage, s < 0 ? -stage : x, 0, c.rise, start, d - landing, "solid");
    const side = w.room.child("side" + String(s), "wall", [s * x, 0, 0], (-s * Math.PI) / 2, s > 0);
    const windowW = c.depth / c.windows;
    for (let i = 0; i < c.windows; i++) {
      const z = windowW * (i + 0.5) - d;
      const bay = side.child("bay" + String(i), "window", [z, 0, 0]);
      const sill = c.balcony + 0.78;
      windowBay(bay, windowW, h, sill, h - 1.63, windowW * 0.36, 0.52, 2);
      const pier = bay.child("pier", "pier", [-windowW * 0.48, 0, 0.2]);
      pier.box("stone", -0.28, 0.28, 0, h, 0, 0.44, "solid");
      if (lod !== 2) pier.child("bead", "inlay").rect("gold", -0.028, 0.028, 0, h, 0.45);
    }
    for (let j = 0; j < c.flanks; j++) {
      const mid = rowStart + span * (j + 0.5);
      const flank = w.room.child(
        "terrace" + String(s) + "-" + String(j),
        "flight",
        [s * (x - 0.26), 0, mid],
        (-s * Math.PI) / 2,
      );
      sideFlights(flank, span, c.balcony, h, c.treads);
      // Gold-edged stepping island, scalloped into the main blue carpet.
      const med = flank.child("island", "medallion", [0, 0, 0.38]);
      const r = c.balcony * 1.34 + 2.5;
      const n = med.steps(36, 20, 12);
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * i) / n,
          b = (Math.PI * (i + 1)) / n;
        med.face(
          "floor",
          [0, 0.005, 0],
          [span * 0.49 * Math.cos(b), 0.005, r * Math.sin(b)],
          [span * 0.49 * Math.cos(a), 0.005, r * Math.sin(a)],
        );
      }
    }
    for (let i = 0; i < c.effigies; i++) {
      const z = i === 0 ? rowStart + 0.86 : rowEnd - 0.86;
      const plinth = floor.mount(
        "statue" + String(s) + "-" + String(i),
        "plinth",
        [s * (x - 7.3), 0, z],
        (-s * Math.PI) / 2,
        16000,
      );
      plinth.box("stone", -1.06, 1.06, 0, 0.24, -1.06, 1.06, "solid");
      effigy(plinth.child("figure", "sculpture", [0, 0.24, 0]), c.statueHeight);
    }
  }
  const roof = w.room.child("roof", "roof", [0, h, 0], 0, true);
  // Reserve the entire rib bands; even the longest ovals cannot cut them.
  const roofA = -d + 3.7,
    roofB = start - 3.7;
  const b = (roofB - roofA) / (2 * c.lights),
    r = b * c.slotRatio;
  if (x * c.lengthRatio <= r + 0.2)
    throw RangeError("Requested roof light has no straight section");
  if (lod !== 2)
    w.carpetChart = runnerChart(
      c.width,
      c.depth,
      roofA,
      b,
      c.lights,
      x * c.lengthRatio,
      r,
      512 >> lod,
    );
  roof.box("wall", -x, x, -0.02, 0.22, -d, roofA, "solid");
  roof.box("wall", -x, x, -0.02, 0.22, roofB, d, "solid");
  for (let i = 0; i < c.lights; i++) {
    const z = roofA + b * (i * 2 + 1);
    capsuleLight(
      roof.child("oval" + String(i), "oculus", [0, 0, z]),
      x,
      b,
      x * c.lengthRatio,
      r,
      c.lip,
    );
  }
  return seal(w, sockets);
}
