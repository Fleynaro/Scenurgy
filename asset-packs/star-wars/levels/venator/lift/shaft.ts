import { gateTracks } from "./travel";
import type { TowerStock } from "../bridge/stock";
import type { VenatorLiftControls as Lift } from "./controls";

/** Both landings share exactly the same section. The public passage is
 * always a floor-backed opening at the outer end of a short vestibule. A
 * closed leaf belongs *inside* that recess, not in the neighbour's sweep.
 * @param sign - Lower station looks aft, upper faces the observation deck.
 * @param y - Finished floor. @param occupied - One and only one open stop. */
function landing(f: TowerStock, c: Lift, sign: -1 | 1, y: number, occupied: boolean) {
  const W = c.width / 2,
    D = c.depth / 2,
    w = c.portalWidth / 2,
    h = c.portalHeight;
  const id = sign < 0 ? "lift.lower" : "lift.upper";
  const lip = D - c.sillDepth,
    z = (offset: number) => sign * (lip + offset);
  // Reserve the last 75 mm for physical lip and lamp housings so no
  // emissive lens is buried inside a coplanar opaque header.
  const core = c.sillDepth - 0.075;
  const centre = z(core / 2);
  f.name(id, "landing", [0, y, sign * D]);
  // Sills end at the car footprint, not the passenger centre line. 18 cm
  // matches the adjacent cabin slab; there is no step at either interface.
  f.box(
    id + ".sill",
    "threshold",
    "deck",
    [0, y - 0.09, z(c.sillDepth / 2)],
    [2 * W - 0.32, 0.18, c.sillDepth],
    true,
  );
  f.box(
    id + ".header",
    "housing",
    "rib",
    [0, y + h + 0.2, centre],
    [2 * W - 0.32, 0.4, core],
    true,
  );
  for (const s of [-1, 1]) {
    const wing = id + (s > 0 ? ".right" : ".left");
    // The shaft side walls occupy the outer 160 mm on each side.
    const width = W - 0.16 - w;
    f.box(wing, "jamb", "shell", [s * (w + width / 2), y + h / 2, centre], [width, h, core], true);
    // Uprights continue to the seam but remain outboard of the public
    // clear width. Keep the interior side of the passage completely flush.
    f.box(
      wing + ".edge",
      "seal",
      "matte",
      [s * (w + 0.075), y + h / 2, sign * (D - 0.0375)],
      [0.15, h, 0.075],
      true,
    );
    f.box(
      wing + ".frame",
      "jamb",
      "rib",
      [s * (w + 0.285), y + h / 2, sign * (D - 0.045)],
      [0.27, h, 0.06],
    );
    // Deck colours are fixed wayfinding marks; they are not occupancy flags.
    f.box(
      wing + ".lens",
      "lamp",
      sign < 0 ? "lamp" : "blue",
      [s * (w + 0.285), y + h * 0.59, sign * (D - 0.009)],
      [0.041, h * 0.58, 0.012],
    );
    f.box(
      wing + ".panel",
      "plate",
      "rib",
      [s * (w + width * 0.65), y + h / 2, sign * (D - 0.054)],
      [width * 0.49, h - 0.16, 0.042],
    );
    if (f.lod < 2) {
      for (let j = 0; j < 4; j++)
        f.box(
          wing + ".panel.rib." + String(j),
          "trim",
          "matte",
          [s * (w + width * 0.65), y + h * (0.22 + j * 0.19), sign * (D - 0.028)],
          [width * 0.46, 0.018, 0.01],
        );
      f.box(
        wing + ".panel.pad",
        "panel",
        "matte",
        [s * (w + 0.59), y + 1.33, sign * (D - 0.019)],
        [0.21, 0.49, 0.028],
      );
      for (let j = 0; j < 3; j++)
        f.box(
          wing + ".panel.pad." + String(j),
          "button",
          j === 1 ? "blue" : "lamp",
          [s * (w + 0.59), y + 1.213 + j * 0.116, sign * (D - 0.003)],
          [0.126, 0.051, 0.006],
        );
    }
    // Retain both landing pairs. The occupied stop parks its blades
    // behind the reveal; the vacant stop has a physical barrier.
    const leaf = wing + ".leaf";
    f.name(leaf, "leaf", [s * w, y, z(c.leafInset)]);
    for (const blade of gateTracks(c, false)) {
      const x = s * (blade.closed + (occupied ? blade.travel : 0));
      const owner = leaf + "." + blade.name;
      const front = c.leafInset + blade.inset + blade.depth / 2;
      f.box(
        owner,
        "leaf",
        "panel",
        [x, y + h / 2, z(c.leafInset + blade.inset)],
        [blade.width, h, blade.depth],
        true,
      );
      f.box(
        owner + ".bead",
        "trim",
        "rib",
        [x - s * (blade.width / 2 - 0.023), y + h / 2, z(front + 0.001)],
        [0.046, h, 0.002],
      );
      if (f.lod < 2) {
        for (let i = 0; i < 3; i++)
          f.box(
            owner + ".field." + String(i),
            "plate",
            "shell",
            [x + s * 0.018, y + ((i + 0.5) * h) / 3, z(front + 0.001)],
            [blade.width - 0.095, h / 3 - 0.08, 0.002],
          );
        f.box(
          owner + ".status",
          "indicator",
          "red",
          [x, y + h * 0.55, z(front + 0.003)],
          [blade.width * 0.54, 0.045, 0.002],
        );
      }
    }
  }
  f.box(
    id + ".fascia",
    "trim",
    "panel",
    [0, y + h + 0.19, sign * (D - 0.052)],
    [2 * w + 0.9, 0.345, 0.046],
  );
  f.box(
    id + ".threshold",
    "trim",
    "bevel",
    [0, y + 0.001, sign * (D - 0.083)],
    [2 * w - 0.02, 0.002, 0.08],
  );
  // Header lights are flush with the reveal, so their coating never
  // pretends the whole surrounding frame is emitting light.
  for (let i = 0; i < c.lampCount; i++) {
    const pitch = (1.6 * w) / c.lampCount;
    f.box(
      id + ".bar." + String(i),
      "lamp",
      "lamp",
      [(i - (c.lampCount - 1) / 2) * pitch, y + h + 0.15, sign * (D - 0.016)],
      [pitch * 0.8, 0.08, 0.026],
    );
  }
  if (f.lod === 0)
    for (const s of [-1, 1])
      for (let j = 0; j < 6; j++)
        f.box(
          id + ".groove." + String(s) + "." + String(j),
          "grille",
          "matte",
          [s * (w + 0.24), y + h + 0.19 + (j - 2.5) * 0.037, sign * (D - 0.014)],
          [0.27, 0.02, 0.028],
        );
}

/** Fabricate a single parked cabin, including a solid blind-side car door.
 * Both station poses use the same orientation; no invisible 180° reversal.
 * The vacant landing has a separate structural closure, even at far LOD. */
function car(f: TowerStock, c: Lift) {
  const sign = c.parkedAt === "lower" ? -1 : 1,
    y = sign === 1 ? c.rise : 0;
  const W = c.width / 2 - 0.67,
    D = c.depth / 2 - c.sillDepth,
    H = c.cabinHeight;
  const w = c.portalWidth / 2,
    h = c.portalHeight,
    id = "lift.car";
  f.name(id, "car", [0, y, 0]);
  f.box(id + ".floor", "floor", "deck", [0, y - 0.09, 0], [2 * W, 0.18, 2 * D], true);
  f.box(id + ".roof", "roof", "panel", [0, y + H + 0.07, 0], [2 * W, 0.14, 2 * D], true);
  for (const s of [-1, 1]) {
    const side = id + (s > 0 ? ".right" : ".left");
    f.box(side, "wall", "shell", [s * (W - 0.075), y + H / 2, 0], [0.15, H, 2 * D], true);
    const inner = W - 0.15;
    f.box(
      side + ".runner",
      "rail",
      "rib",
      [s * (inner - 0.035), y + 1.05, 0],
      [0.07, 0.105, 2 * D - 0.35],
      true,
    );
    for (let row = 0; row < c.guideRows; row++) {
      const lift = y + 1.45 + ((H - 1.7) * (row + 0.5)) / c.guideRows;
      f.box(
        side + ".band." + String(row),
        "housing",
        "panel",
        [s * (inner - 0.012), lift, 0],
        [0.024, 0.18, 2 * D - 0.55],
      );
      f.box(
        side + ".band." + String(row) + ".lens",
        "lamp",
        "lamp",
        [s * (inner - 0.031), lift, 0],
        [0.014, 0.066, 2 * D - 0.7],
      );
    }
    if (f.lod < 2)
      for (let j = 0; j < 5; j++) {
        const z = ((j - 2) * 2 * (D - 0.3)) / 5;
        f.box(
          side + ".plate." + String(j),
          "plate",
          "panel",
          [s * (inner - 0.008), y + 0.5, z],
          [0.016, 0.84, (2 * (D - 0.3)) / 5 - 0.06],
        );
        if (f.lod === 0)
          for (let k = 0; k < 6; k++)
            f.box(
              side + ".plate." + String(j) + ".slat." + String(k),
              "grille",
              "matte",
              [s * (inner - 0.022), y + 0.39 + k * 0.055, z],
              [0.012, 0.026, (D - 0.3) * 0.28],
            );
      }
    // Door returns are fixed to the car, two at each end.
    for (const facing of [-1, 1]) {
      const leaf = id + (facing === 1 ? ".fore" : ".aft") + (s === 1 ? ".r" : ".l");
      const gap = inner - w;
      f.box(
        leaf,
        "jamb",
        "rib",
        [s * (w + gap / 2), y + h / 2, facing * (D - 0.08)],
        [gap, h, 0.16],
        true,
      );
      const x = s * (w + Math.min(0.18, gap * 0.5)),
        z = facing * (D - 0.177);
      f.box(leaf + ".pad", "panel", "matte", [x, y + 1.29, z], [0.19, 0.78, 0.034]);
      if (f.lod < 2)
        for (let j = 0; j < c.buttonRows; j++)
          for (const col of [-1, 1])
            f.box(
              leaf + ".pad.key." + String(j) + "." + String(col),
              "button",
              j === 0 ? "blue" : "lamp",
              [
                x + 0.041 * col,
                y + 1.29 + ((j - (c.buttonRows - 1) / 2) * 0.65) / c.buttonRows,
                z - facing * 0.022,
              ],
              [0.052, 0.045, 0.012],
            );
      // Both car sides travel with the cabin. Each blade also has a
      // side-specific slide; the wall, jamb and keypad never slide.
      const gate = leaf + ".gate";
      f.name(gate, "leaf", [s * w, y, facing * D]);
      for (const blade of gateTracks(c, true)) {
        const x = s * (blade.closed + (facing === sign ? blade.travel : 0));
        const owner = gate + "." + blade.name;
        const front = D - 0.01 - blade.inset - blade.depth / 2;
        f.box(
          owner,
          "leaf",
          "shell",
          [x, y + h / 2, facing * (D - 0.01 - blade.inset)],
          [blade.width, h, blade.depth],
          true,
        );
        f.box(
          owner + ".line",
          "trim",
          "panel",
          [x - s * (blade.width / 2 - 0.022), y + h / 2, facing * (front - 0.001)],
          [0.044, h, 0.002],
        );
        f.box(
          owner + ".belt",
          "trim",
          "rib",
          [x + s * 0.02, y + h * 0.42, facing * (front - 0.001)],
          [blade.width - 0.09, 0.24, 0.002],
        );
      }
    }
    f.box(
      id + ".lintel." + String(s),
      "beam",
      "panel",
      [0, y + (h + H) / 2, s * (D - 0.08)],
      [inner * 2, H - h, 0.16],
      true,
    );
    f.box(
      id + ".lamp." + String(s),
      "lamp",
      "lamp",
      [0, y + H - 0.035, s * D * 0.46],
      [inner * 1.56, 0.07, c.coveWidth],
    );
  }
  if (f.lod < 2) {
    for (let i = 1; i < 6; i++)
      f.box(
        id + ".seam." + String(i),
        "seam",
        "rib",
        [0, y + 0.002, 2 * D * (i / 6 - 0.5)],
        [2 * W - 0.3, 0.004, 0.015],
      );
  }
}

/** @param f - Module-local structural/visual writer. @param c - Checked
 * shared controls. The full-height side walls and guide strips have fixed
 * topology; only the sparse frame cadence grows with shaft height. */
export function drawLift(f: TowerStock, c: Lift) {
  const W = c.width / 2,
    D = c.depth / 2,
    top = c.rise + 4.6,
    bottom = -0.6;
  const id = "lift.shaft";
  f.name(id, "shaft", [0, 0, 0]);
  f.box(id + ".foot", "cap", "panel", [0, bottom + 0.09, 0], [2 * W, 0.18, 2 * D], true);
  f.box(id + ".head", "cap", "panel", [0, top - 0.09, 0], [2 * W, 0.18, 2 * D], true);
  for (const sign of [-1, 1] as const) {
    const name = id + (sign === 1 ? ".right" : ".left");
    f.box(
      name,
      "wall",
      "rib",
      [sign * (W - 0.08), (top + bottom) / 2, 0],
      [0.16, top - bottom - 0.36, 2 * D],
      true,
    );
    for (const side of [-1, 1])
      f.box(
        name + ".runner." + String(side),
        "runner",
        "bevel",
        [sign * (W - 0.32), (top + bottom) / 2, side * D * 0.54],
        [0.32, top - bottom - 0.36, c.runnerWidth],
        true,
      );
    const y = sign < 0 ? 0 : c.rise;
    const stern = sign === -1 ? "aft" : "fore";
    // Each end bulkhead is split around only its own vestibule. The lower
    // face starts exactly on the pit cap, the upper ends on the head plate.
    const sheet = (key: string, lo: number, hi: number) => {
      f.box(
        id + "." + stern + "." + key,
        "wall",
        "panel",
        [0, (lo + hi) / 2, sign * (D - 0.08)],
        [2 * W - 0.32, hi - lo, 0.16],
        true,
      );
    };
    sheet("low", bottom + 0.18, y - 0.18);
    sheet("high", y + c.portalHeight + 0.4, top - 0.18);
    landing(f, c, sign, y, sign === (c.parkedAt === "lower" ? -1 : 1));
  }
  if (f.lod < 2) {
    const bands = Math.ceil(c.rise / c.bandPitch);
    for (let j = 0; j < bands; j++) {
      const y = ((j + 0.5) * c.rise) / bands;
      for (const sign of [-1, 1]) {
        const name = id + ".band." + String(j) + "." + String(sign);
        f.box(name, "guide", "shell", [sign * (W - 0.19), y, 0], [0.06, 0.14, 2 * D - 0.16]);
        if (f.lod === 0)
          for (const side of [-1, 1])
            f.box(
              name + ".marker." + String(side),
              "marker",
              "blue",
              [sign * (W - 0.235), y, side * D * 0.79],
              [0.03, 0.04, 0.23],
            );
      }
    }
  }
  car(f, c);
}
