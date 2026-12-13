import { sides, type Piece } from "../kit/stock";
import { effigy } from "../kit/masonry";

/** Perpendicular, double-faced memory stack. Inputs are dimensions in
 * metres and counts for ONE rack; it has no knowledge of gallery spacing.
 * Reuse this same builder at either storey, oriented along local X. */
export function archiveStack(
  p: Piece,
  w: number,
  h: number,
  rows: number,
  cells: number,
  lightFraction: number,
  seed: number,
) {
  const bottom = 0.15,
    pitch = (h - 0.24) / rows,
    span = w - 0.14;
  p.box("ink", -w / 2, w / 2, 0, h, -0.205, 0.205, "solid");
  p.child("footing", "plinth").box(
    "alloy",
    -w / 2 - 0.04,
    w / 2 + 0.04,
    0,
    bottom,
    -0.245,
    0.245,
    "solid",
  );
  for (const s of sides) {
    const side = p.child(
      s === 1 ? "front" : "back",
      "frame",
      [0, 0, s * 0.206],
      s === 1 ? 0 : Math.PI,
    );
    // Each crystal row is individually addressable on each face. Spine
    // stripes are illumination data on that row, not inventory objects.
    for (let i = 0; i < rows; i++) {
      const y = bottom + i * pitch;
      const row = side.child("row" + String(i), "recordRow", [0, y, 0]);
      const n = p.steps(cells, Math.ceil(cells / 2), Math.ceil(cells / 4));
      const dx = span / n;
      for (let cell = 0; cell < n; cell++) {
        // A stable 32-bit mix keeps shelf occupancy unrelated to emission
        // order, other rooms, neighbouring bays and the other side.
        let v = seed + Math.imul(i + 1, 0x85ebca6b) + Math.imul(cell + 1, 0x9e3779b1) + s * 47;
        v = Math.imul(v ^ (v >>> 15), 0x7feb352d);
        const f = ((v ^ (v >>> 16)) >>> 0) / 4294967296;
        const x = -span / 2 + dx * cell;
        if (f < lightFraction)
          row.rect(
            f > lightFraction * 0.8 ? "cool" : "data",
            x + dx * 0.12,
            x + dx * (0.5 + f * 0.3),
            pitch * 0.095,
            pitch * 0.92,
            0.012,
          );
        else if (!p.w.lod)
          row.rect("alloy", x + dx * 0.22, x + dx * 0.41, pitch * 0.12, pitch * 0.86, 0.007);
      }
      if (p.w.lod === 0 || (p.w.lod === 1 && i % 2 === 0))
        row
          .child("edge", "shelf")
          .box("ink", -w / 2, w / 2, 0, Math.min(0.043, pitch * 0.11), 0, 0.036);
    }
    // One readable edge even on a fully dark rack: the foot and top
    // frames remain present when lightFraction is explicitly zero.
    side.child("top", "shelf").box("alloy", -w / 2, w / 2, h - 0.085, h, 0, 0.046);
    const divisions = p.steps(5, 3, 1);
    for (let i = 0; i <= divisions; i++) {
      const x = span * (i / divisions - 0.5);
      side
        .child("bar" + String(i), "frame", [x, 0, 0])
        .box("ink", -0.024, 0.024, bottom, h, 0.018, 0.048);
    }
  }
}

/** Double-ended reading station. A capsule-shaped stone top over an inset
 * core, curved end seats, a reader, and a separate pair of small lamps.
 * Both readers face into their own seat rather than through the worktop. */
export function readingStation(p: Piece, length: number) {
  const half = length / 2,
    fillet = 0.45,
    run = half - fillet;
  p.child("support", "foot").box("shade", -0.27, 0.27, 0, 0.8, -run, run, "solid");
  const top = p.child("top", "counter", [0, 0.8, 0]);
  top.box("trim", -fillet, fillet, 0, 0.12, -run, run, "solid");
  top.child("strip", "inlay").box("ink", -0.097, 0.097, 0.12, 0.18, -half + 0.09, half - 0.09);
  for (const s of sides) {
    const end = p.child("end" + String(s), "desk", [0, 0, s * run], s < 0 ? Math.PI : 0);
    // Only the outward semi-circle is exposed: hidden cap triangles would
    // Z-fight with the central slab on a polished top.
    const n = p.steps(16, 10, 6);
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * i) / n,
        b = (Math.PI * (i + 1)) / n;
      const x = fillet * Math.cos(a),
        z = fillet * Math.sin(a),
        xx = fillet * Math.cos(b),
        zz = fillet * Math.sin(b);
      end.face("trim", [0, 0.92, 0], [xx, 0.92, zz], [x, 0.92, z]);
      end.face("trim", [x, 0.8, z], [x, 0.92, z], [xx, 0.92, zz], [xx, 0.8, zz]);
    }
    end.box("trim", -fillet, fillet, 0.8, 0.92, 0, fillet, "proxy");
    const lamp = end.child("light", "lantern", [0, 0.98, 0.05]);
    lamp.turn("gold", [
      [0, 0.11],
      [0.07, 0.095],
      [0.43, 0.095],
      [0.47, 0.11],
      [0.47, 0],
    ]);
    lamp.child("glass", "lamp").turn("light", [
      [0.07, 0.098],
      [0.42, 0.098],
    ]);
    const seat = p.child("seat" + String(s), "chair", [s * 0.94, 0, 0], (s * Math.PI) / 2);
    seat.child("bottom", "seat").box("leather", -0.33, 0.33, 0, 0.51, -0.29, 0.29, "solid");
    const back = seat.child("rest", "back", [0, 0, 0.26]);
    back.box("leather", -0.33, 0.33, 0.51, 1.13, 0, 0.11, "solid");
    archTop(back);
    const terminal = p.child(
      "terminal" + String(s),
      "console",
      [s * 0.19, 0.92, 0],
      (s * Math.PI) / 2,
    );
    terminal.box("ink", -0.29, 0.29, 0, 0.25, -0.09, 0.06);
    terminal.child("display", "screen").rect("alloy", -0.25, 0.25, 0.035, 0.22, 0.066);
    terminal.child("pad", "panel").box("alloy", -0.24, 0.24, 0, 0.025, 0.08, 0.24);
    if (p.w.lod !== 2)
      for (let i = 0; i < 6; i++)
        terminal
          .child("key" + String(i), "key")
          .tile(i % 3 ? "signal" : "cool", -0.22 + i * 0.075, -0.17 + i * 0.075, 0.13, 0.19, 0.029);
  }
}
/** Semi-circular backrest cap shares its two endpoints with the base. */
function archTop(p: Piece) {
  const n = p.steps(14, 10, 6);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * i) / n,
      b = (Math.PI * (i + 1)) / n;
    const x = 0.33 * Math.cos(a),
      y = 1.13 + 0.33 * Math.sin(a),
      xx = 0.33 * Math.cos(b),
      yy = 1.13 + 0.33 * Math.sin(b);
    p.face("leather", [x, y, 0], [x, y, 0.11], [xx, yy, 0.11], [xx, yy, 0]);
    for (const z of [0, 0.11]) p.face("leather", [0, 1.13, z], [x, y, z], [xx, yy, z]);
  }
}
/** Fitting origin is the base centre at Y=0, independent of the stack. */
export function memorial(p: Piece, h: number) {
  p.box("stone", -0.23, 0.23, 0, h, -0.23, 0.23, "solid");
  p.child("base", "plinth").box("inset", -0.32, 0.32, 0, 0.08, -0.32, 0.32, "solid");
  p.child("cap", "capital").box("trim", -0.27, 0.27, h - 0.075, h, -0.27, 0.27);
  if (p.w.lod < 2) p.child("tablet", "panel").rect("gold", -0.15, 0.15, h - 0.32, h - 0.15, 0.236);
  effigy(p.child("bust", "sculpture", [0, h, 0]), 0.55, true);
}
