import type { Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import type { Coat } from "../identity";
import { sides, type Piece, type Stock } from "./stock";

/** The U-shaped reveal never traverses the floor or the nominal aperture.
 * Each native bearing points out of the building in the Levels XZ convention.
 * Optional high ports are supported only over actual upper slabs. */
export function endWall(
  w: Stock,
  sockets: Socket[],
  sign: -1 | 1,
  floors: readonly number[],
  wallHeight = w.c.height,
) {
  const c = w.c,
    x = c.width / 2,
    d = c.depth / 2;
  const wall = w.room.child(
    sign < 0 ? "entry" : "rear",
    "wall",
    [0, 0, sign * d],
    sign < 0 ? 0 : Math.PI,
    sign > 0,
  );
  const half = c.portalWidth / 2;
  let y = 0;
  for (const floor of floors) {
    if (floor < y || floor + c.portalHeight + 0.23 > wallHeight)
      throw RangeError("No clear Temple lintel");
    const via = (sign < 0 ? "front" : "back") + (floor ? "-high" : "-low");
    const socket: Socket = {
      via,
      at: [0, floor, sign * d],
      yaw: (sign * Math.PI) / 2,
      width: c.portalWidth,
      height: c.portalHeight,
      profile: "square",
    };
    sockets.push(socket);
    w.attachments.push(passageAttachment("hall", "hall." + via, socket));
    const top = floor + c.portalHeight;
    if (y < floor) wall.box("wall", -x, x, y, floor, 0, 0.23, "solid");
    const mouth = wall.child(via, "port", [0, floor, 0]);
    for (const side of sides) {
      const base = side < 0 ? -x : half,
        stop = side < 0 ? -half : x;
      wall.box("wall", base, stop, floor, top, 0, 0.23, "solid");
      const frame = mouth.child(
        "side" + String(side),
        "jamb",
        [side * half, 0, 0],
        side < 0 ? Math.PI : 0,
      );
      const low = side < 0 ? -0.48 : 0;
      frame.box("trim", 0, 0.22, 0, c.portalHeight, low, low + 0.48, "solid");
      if (w.lod !== 2)
        frame
          .child("bead", "inlay")
          .box(
            "gold",
            0.044,
            0.079,
            0,
            c.portalHeight,
            low - 0.015 * Number(side < 0),
            low + 0.48 + 0.015 * Number(side > 0),
          );
    }
    mouth
      .child("head", "lintel")
      .box(
        "trim",
        -half - 0.22,
        half + 0.22,
        c.portalHeight,
        c.portalHeight + 0.22,
        0,
        0.48,
        "solid",
      );
    y = top;
  }
  wall.box("wall", -x, x, y, wallHeight, 0, 0.23, "solid");
  return wall;
}

/** A segment of an elliptical arch with a rectangular radial section.
 * Outer edge follows the same station angles as the soffit, so the cheeks,
 * underside and fascia share literal vertices at each radial event. */
export function arch(
  p: Piece,
  coat: Coat,
  rx: number,
  ry: number,
  band: number,
  depth: number,
  n = p.steps(24, 14, 8),
) {
  const edge = (i: number, e: number, z: number): Vec3 => {
    const t = (Math.PI * i) / n;
    return [(rx + e) * Math.cos(t), (ry + e) * Math.sin(t), z];
  };
  for (let i = 0; i < n; i++) {
    const a = edge(i, 0, 0),
      b = edge(i + 1, 0, 0),
      c = edge(i + 1, band, 0),
      d = edge(i, band, 0);
    const e = edge(i, 0, depth),
      f = edge(i + 1, 0, depth),
      g = edge(i + 1, band, depth),
      h = edge(i, band, depth);
    p.face(coat, a, b, c, d);
    p.face(coat, h, g, f, e);
    p.face(coat, a, e, f, b);
    p.face(coat, d, c, g, h);
  }
}

/** A real arched glazed opening, not a dark window painted onto a full wall.
 * The masonry terminates at each sampled rim and the thin pane closes the
 * rest. All samples along the head are invariant in the contact stream. */
export function windowBay(
  p: Piece,
  width: number,
  h: number,
  sill: number,
  spring: number,
  r: number,
  rise: number,
  rows = 1,
) {
  if (!(sill > 0 && spring > sill && spring + rise < h && r < width / 2))
    throw RangeError("Invalid clerestory");
  const pane = p.child("pane", "glazing");
  const n = 16,
    half = width / 2;
  p.box("wall", -half, half, 0, sill, 0, 0.2, "solid");
  for (const s of sides) {
    const x = s < 0 ? -half : r;
    p.box("wall", x, x + half - r, sill, h, 0, 0.2, "solid");
    p.child("frame" + String(s), "frame", [s * (r + 0.075), 0, 0]).box(
      "gold",
      -0.075,
      0.075,
      sill,
      spring,
      0.2,
      0.32,
    );
  }
  const glassZ = 0.09;
  pane.face(
    "glass",
    [-r, sill, glassZ],
    [r, sill, glassZ],
    [r, spring, glassZ],
    [-r, spring, glassZ],
    "solid",
  );
  for (let row = 1; row < rows; row++) {
    const y = sill + ((spring - sill) * row) / rows;
    p.child("bar" + String(row), "transom").box(
      "ink",
      -r,
      r,
      y - 0.07,
      y + 0.07,
      0.1,
      0.29,
      "solid",
    );
  }
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * i) / n,
      b = (Math.PI * (i + 1)) / n;
    const x = r * Math.cos(a),
      xx = r * Math.cos(b),
      y = spring + rise * Math.sin(a),
      yy = spring + rise * Math.sin(b);
    pane.face("glass", [0, spring, glassZ], [x, y, glassZ], [xx, yy, glassZ], undefined, "solid");
    p.face("wall", [xx, yy, 0.2], [x, y, 0.2], [x, h, 0.2], [xx, h, 0.2], "solid");
    p.face("wall", [x, y, 0], [xx, yy, 0], [xx, h, 0], [x, h, 0], "solid");
    p.face("trim", [x, y, 0], [x, y, 0.2], [xx, yy, 0.2], [xx, yy, 0], "solid");
  }
  arch(p.child("arch", "arch", [0, spring, 0.2]), "gold", r, rise, 0.15, 0.12, n);
  p.child("ledge", "ledge").box(
    "trim",
    -r - 0.16,
    r + 0.16,
    sill - 0.15,
    sill,
    0.21 - 0.03,
    0.41,
    "solid",
  );
}

/** Fluted shaft, lathed lower scotia and splayed capital. Use a fixed
 * proxy based on the actual perimeter; changing facet count cannot move
 * a collision surface or the base of a gallery. */
export function column(p: Piece, h: number, r: number, coat: Coat, flutes: number, oblique = 0) {
  const n = p.steps(flutes * 2, flutes, 8);
  const base = p.child("base", "plinth");
  base.turn(
    "gold",
    [
      [0, 0],
      [0, 1.42 * r],
      [0.18 * r, 1.42 * r],
      [0.28 * r, 1.22 * r],
      [0.75 * r, 1.18 * r],
      [0.82 * r, 1.23 * r],
      [0.92 * r, 1.23 * r],
      [1.15 * r, r],
      [1.15 * r, 0],
    ],
    p.steps(24, 16, 10),
  );
  const top = p.child("cap", "capital");
  top.turn(
    "trim",
    [
      [h - r, 0],
      [h - r, r],
      [h - 0.28 * r, 1.28 * r],
      [h - 0.12 * r, 1.42 * r],
      [h, 1.42 * r],
      [h, 0],
    ],
    p.steps(24, 16, 10),
  );
  const y0 = 1.14 * r,
    y1 = h - 0.98 * r;
  p.turn(
    coat,
    [
      [y0, r],
      [y1, r],
    ],
    n,
  );
  if (p.w.lod === 0)
    for (let i = 0; i < flutes; i++) {
      // A narrow standing rib, with its own shadow side rather than a decal.
      const ridge = p.child("flute" + String(i), "flute", [0, 0, 0], (i * 2 * Math.PI) / flutes);
      ridge.box(coat, -r * 0.046, r * 0.046, y0, y1, r * 0.976, r * 1.035);
    }
  if (oblique) {
    const y = h * 0.45;
    p.child("sash", "collar").turn(
      "alloy",
      [
        [y - 0.23, 0.99 * r],
        [y - 0.17, 1.09 * r],
        [y + 0.17, 1.09 * r],
        [y + 0.23, 0.99 * r],
      ],
      n,
      1,
      oblique,
    );
  }
  p.turn(
    coat,
    [
      [0, 0],
      [0, r * 1.42],
      [r * 1.15, r * 1.17],
      [r * 1.15, r * 1.04],
      [h - r, r * 1.04],
      [h, r * 1.42],
      [h, 0],
    ],
    12,
    1,
    0,
    "proxy",
  );
}

/** A closed, arched door, distinct from a native passage whose opening
 * is always empty. Its centre seam and recessed panels are optional LOD trim. */
export function blindDoor(p: Piece, r: number, h: number, finish: Coat = "timber") {
  const y = h - r;
  p.rect(finish, -r, r, 0, y, 0.01);
  const n = p.steps(24, 16, 10);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * i) / n,
      b = (Math.PI * (i + 1)) / n;
    p.face(
      finish,
      [0, y, 0.01],
      [r * Math.cos(a), y + r * Math.sin(a), 0.01],
      [r * Math.cos(b), y + r * Math.sin(b), 0.01],
    );
  }
  arch(p.child("arch", "arch", [0, y, 0]), "trim", r, r, 0.19, 0.21, n);
  for (const s of sides) {
    p.child("reveal" + String(s), "jamb", [s * (r + 0.095), 0, 0]).box(
      "trim",
      -0.095,
      0.095,
      0,
      y,
      0,
      0.21,
    );
    if (p.w.lod < 2) {
      const leaf = p.child("leaf" + String(s), "panel", [s * r * 0.5, 0, 0.024]);
      leaf.rect("ink", -0.39 * r, 0.39 * r, 0.06 * h, 0.74 * h, 0);
      leaf.rect(finish, -0.35 * r, 0.35 * r, 0.07 * h, 0.73 * h, 0.004);
    }
  }
  p.child("split", "joint").rect("ink", -0.02, 0.02, 0, h, 0.045);
}

/** Freestanding anonymous votive statuary. The crossed sleeves and faceted
 * mantle are solid architectural ornament, not an actor or a character rig. */
export function effigy(p: Piece, h: number, bust = false) {
  const k = h / (bust ? 1.08 : 4.2),
    y = bust ? 0 : 3.12 * k;
  const coat = "bronze";
  if (!bust)
    p.child("mantle", "robe").turn(
      coat,
      [
        [0, 0],
        [0, 0.81 * k],
        [0.23 * k, 0.76 * k],
        [1.8 * k, 0.51 * k],
        [2.86 * k, 0.57 * k],
        [3.14 * k, 0.41 * k],
        [3.25 * k, 0.22 * k],
      ],
      p.steps(17, 12, 8),
      1.14,
    );
  const half = p.child("upper", "sculpture", [0, y, 0]);
  half.turn(
    coat,
    [
      [0, 0],
      [0, 0.35 * k],
      [0.26 * k, 0.41 * k],
      [0.45 * k, 0.18 * k],
      [0.52 * k, 0.14 * k],
    ],
    p.steps(20, 12, 8),
    1.47,
  );
  half.child("cowl", "hood", [0, 0, -0.05 * k]).turn(
    coat,
    [
      [0.34 * k, 0.32 * k],
      [0.68 * k, 0.36 * k],
      [0.92 * k, 0.3 * k],
      [1.08 * k, 0.11 * k],
      [1.08 * k, 0],
    ],
    p.steps(16, 10, 7),
    0.89,
  );
  half.child("mask", "face", [0, 0, 0.21 * k]).turn(
    "shade",
    [
      [0.46 * k, 0],
      [0.55 * k, k * 0.15],
      [0.75 * k, k * 0.21],
      [0.88 * k, k * 0.13],
      [0.91 * k, 0],
    ],
    p.steps(14, 10, 6),
    0.9,
  );
  if (!bust)
    for (const s of sides) {
      const arm = p.child("arm" + String(s), "sleeve", [s * k * 0.51, k * 2.34, k * 0.34]);
      arm.turn(
        coat,
        [
          [0, 0],
          [0, 0.34 * k],
          [0.55 * k, 0.28 * k],
          [0.91 * k, 0.24 * k],
          [1 * k, 0],
        ],
        p.steps(12, 8, 6),
      );
      arm.child("cuff", "collar", [0, 0.38 * k, 0.25 * k]).turn(
        "gold",
        [
          [0, 0.25 * k],
          [0.15 * k, 0.25 * k],
          [0.15 * k, 0],
        ],
        p.steps(16, 10, 6),
        1.35,
      );
    }
  p.turn(
    coat,
    [
      [0, 0],
      [0, (bust ? 0.5 : 0.91) * k],
      [h, 0.37 * k],
      [h, 0],
    ],
    12,
    1,
    0,
    "proxy",
  );
}
