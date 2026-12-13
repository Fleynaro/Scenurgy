import type { Finish } from "../identity";
import { Jig, type PalaceKit } from "../kit/stock";
import { checkPalaceJoin, stockEnd, type PalaceJoin } from "../kit/join";
import { archivolt, glazedBay, serviceDoor } from "./arches";

export type BayInfill = "window" | "panel" | "door";
/** A mitred rectangular surround as four rails. There is no backing quad
 * across the centre; this trim is safe to reuse around apertures. */
function border(
  k: PalaceKit,
  f: Jig,
  id: string,
  paint: Finish,
  x: number,
  y: number,
  h: number,
  w: number,
  z: number,
) {
  if (x <= w || h <= y + 2 * w) return;
  for (const s of [-1, 1]) {
    k.box(
      f,
      id + ".side." + String(s),
      "band",
      paint,
      s < 0 ? -x : x - w,
      s < 0 ? -x + w : x,
      y + w,
      h - w,
      z,
      z + 0.033,
    );
    const p = s < 0 ? y : h - w;
    k.box(f, id + ".end." + String(s), "band", paint, -x, x, p, p + w, z, z + 0.034);
  }
}
/** Decorative lower panels stop at the sill. A narrow band of exposed
 * black field separates cream/gold fillets from the red marble slab. */
function lower(k: PalaceKit, f: Jig, id: string, x: number, h: number) {
  if (k.c.lining < 0.1 || h < 0.6) return;
  const y = 0.23,
    z = 0.25 + k.c.lining * 0.057;
  k.box(f, id + ".panel", "panel", "vein", -x, x, y, h, 0.25, z);
  if (k.lod < 2) border(k, f, id + ".trim", "edge", x - 0.047, y + 0.04, h - 0.04, 0.052, z);
  if (k.lod === 0) border(k, f, id + ".key", "gold", x - 0.15, y + 0.135, h - 0.135, 0.021, z);
}
function bond(k: PalaceKit, f: Jig, id: string, x: number, h: number) {
  const n = k.c.courses;
  if (n === 0 || k.lod === 2) return;
  for (let i = 1; i < n; i++) {
    const y = (h * i) / n;
    k.box(f, id + ".bed." + String(i), "joint", "vein", -x, x, y - 0.009, y + 0.009, 0.25, 0.263);
    const p = i % 2 ? x * 0.35 : -x * 0.35;
    if (k.lod === 0)
      k.box(
        f,
        id + ".joint." + String(i),
        "joint",
        "vein",
        p - 0.008,
        p + 0.008,
        y,
        (h * (i + 1)) / n,
        0.25,
        0.26,
      );
  }
}
/** @param f - Local wall datum with +Z into the chamber. @param span - Bay
 * width between buttress centres. @returns Both measured inter-bay seams.
 * Different infills share the stock envelope; they are not room-style tags. */
export function appendPalaceBay(k: PalaceKit, f: Jig, id: string, span: number, fill: BayInfill) {
  const c = k.c,
    h = c.height,
    x = span / 2,
    sill = h * c.sill,
    r = Math.min(x - 0.25, x * c.windowRatio),
    head = h * 0.855;
  if (!["panel", "window", "door"].includes(fill) || !(span >= 2 && span <= 18))
    throw RangeError("Unsupported bay width");
  if (fill === "window") {
    glazedBay(k, f, id, x, h, r, sill, head, Math.min(r, (head - sill) * 0.45) * c.fanRise);
    lower(k, f, id + ".low", x - 0.14, sill - 0.19);
    if (k.lod < 2 && c.lining > 0.2) {
      const y = head + 0.23;
      k.box(f, id + ".cartouche", "panel", "base", -r, r, y, h - 0.51, 0.25, 0.31);
      border(k, f, id + ".beads", "gold", r, y, h - 0.51, 0.05, 0.31);
      if (k.lod === 0)
        for (let i = -2; i <= 2; i++) {
          const a = i * r * 0.31,
            H = (y + h - 0.51) * 0.5,
            m = Math.min(0.125, (h - 0.51 - y) * 0.31);
          k.face(
            id + ".lozenge." + String(i),
            "inlay",
            "gold",
            f.p(a - m, H, 0.315),
            f.p(a, H - m, 0.315),
            f.p(a + m, H, 0.315),
            f.p(a, H + m, 0.315),
          );
        }
    }
  } else if (fill === "door") {
    const d = Math.min(x - 0.23, c.portalWidth * 0.43),
      H = c.portalHeight * 0.88;
    k.box(f, id + ".over", "wall", "field", -x, x, H, h, 0, 0.25, true);
    for (const s of [-1, 1])
      k.box(
        f,
        id + ".side." + String(s),
        "wall",
        "field",
        s < 0 ? -x : d,
        s < 0 ? -d : x,
        0,
        H,
        0,
        0.25,
        true,
      );
    serviceDoor(k, f, id + ".door", d, H);
    bond(k, f.move(0, H, 0), id + ".over", x, h - H);
  } else {
    k.box(f, id + ".wall", "wall", "field", -x, x, 0, h, 0, 0.25, true);
    lower(k, f, id + ".low", x - 0.18, sill - 0.12);
    if (c.lining > 0.2) lower(k, f.move(0, sill, 0), id + ".high", x - 0.29, h - sill - 0.62);
    bond(k, f, id, x, h);
  }
  if (c.lining > 0.2) {
    k.box(f, id + ".cornice", "cornice", "edge", -x, x, h - 0.39, h - 0.18, 0.25, 0.39);
    if (k.lod !== 2) k.box(f, id + ".gilt", "band", "gold", -x, x, h - 0.21, h - 0.15, 0.38, 0.435);
    if (fill !== "door") {
      k.box(f, id + ".foot", "plinth", "dark", -x, x, 0, 0.22, 0.25, 0.37);
      k.box(f, id + ".rail", "band", "edge", -x, x, sill - 0.15, sill - 0.09, 0.25, 0.36);
    }
  }
  return ([-1, 1] as const).map((s) =>
    stockEnd(
      k,
      id + (s < 0 ? ".left" : ".right"),
      new Jig(f.p(s * x, 0, 0.125), f.yaw + (s * Math.PI) / 2),
      0.25,
      h,
    ),
  ) as [PalaceJoin, PalaceJoin];
}
/** @param side - -1 left / +1 right in the room frame. Bays are ordered
 * according to each wall's own local +X, not a hard-coded screen direction. */
export function sideWall(k: PalaceKit, side: -1 | 1) {
  const c = k.c,
    f = new Jig([(side * c.width) / 2, 0, 0], (-side * Math.PI) / 2),
    span = c.depth / c.bays;
  const id = side < 0 ? "west" : "east";
  // Bresenham-like cumulative allocation: distribute a requested count of
  // doors, then windows across unoccupied bays without rounding the totals.
  let available = 0,
    previous: PalaceJoin | undefined;
  for (let i = 0; i < c.bays; i++) {
    const allocated = (index: number, n: number, total: number) =>
      Math.round(((index + 1) * n) / total) > Math.round((index * n) / total);
    const door = allocated(i, c.sideDoors, c.bays);
    const window = !door && allocated(available++, c.sideWindows, c.bays - c.sideDoors);
    const [a, b] = appendPalaceBay(
      k,
      f.move(-c.depth / 2 + (i + 0.5) * span, 0, 0),
      id + ".bay." + String(i),
      span,
      door ? "door" : window ? "window" : "panel",
    );
    if (previous) checkPalaceJoin(previous, a);
    previous = b;
  }
  for (let i = 1; i < c.bays; i++)
    pilaster(k, f.move(-c.depth / 2 + i * span, 0, 0), id + ".pier." + String(i));
}
/** @param f - Boundary between two bays. A lamp is a wall mount on the
 * installed shaft or the exposed face, not a child baked into a wall mesh. */
export function pilaster(k: PalaceKit, f: Jig, id: string) {
  const c = k.c,
    h = c.height,
    r = 0.155 + 0.125 * c.engaged,
    front = 0.415 + 0.29 * c.engaged;
  k.box(f, id + ".pier", "pilaster", "vein", -r, r, 0, h, 0.25, front, true);
  k.box(
    f,
    id + ".base",
    "plinth",
    "field",
    -r - 0.05,
    r + 0.05,
    0,
    0.62,
    0.24,
    front + 0.052,
    true,
  );
  if (c.engaged <= 0.25) {
    // Recessed narrow pier between broad courses of warmer field stone.
    // Its two bronze feet sit clear of the jamb, on the actual floor.
    for (const sign of [-1, 1]) {
      k.box(
        f,
        id + ".return." + String(sign),
        "pilaster",
        "field",
        sign * r * 1.19 - 0.075,
        sign * r * 1.19 + 0.075,
        0,
        h,
        0.25,
        front - 0.05,
      );
      const foot = f.p(sign * (r + 0.137), 0, front + 0.048);
      k.turned(id + ".foot." + String(sign), "post", "vein", foot, 0.68, 0.081, 0.081, 8, true);
      if (k.lod !== 2)
        k.turned(
          id + ".knop." + String(sign),
          "capital",
          "edge",
          f.p(sign * (r + 0.137), 0.68, front + 0.048),
          0.098,
          0.094,
          0.044,
          8,
        );
    }
  }
  if (c.engaged > 0.25) {
    for (const s of [-1, 1]) {
      const at = f.p(s * r * 0.77, 0.62, front - 0.017);
      k.turned(
        id + ".shaft." + String(s),
        "column",
        "vein",
        at,
        h - 1.23,
        r * 0.54,
        r * 0.52,
        k.lod === 2 ? 6 : 10,
      );
    }
  }
  for (const [name, y] of [
    ["low", 0.62],
    ["top", h - 0.6],
  ] as const) {
    k.box(
      f,
      id + "." + name,
      "capital",
      "edge",
      -r * 1.35,
      r * 1.35,
      y,
      y + 0.13,
      0.24,
      front + 0.16,
    );
    if (k.lod === 0)
      k.box(
        f,
        id + "." + name + ".lip",
        "band",
        "gold",
        -r * 1.33,
        r * 1.33,
        y + 0.13,
        y + 0.16,
        0.27,
        front + 0.13,
      );
  }
  k.seat(
    "sconce",
    id + ".lamp",
    id + ".pier",
    f.p(
      0,
      c.stairs ? Math.min(h - 0.95, c.stairRise + 1.65) : h * (c.courses ? 0.74 : 0.54),
      front,
    ),
    f.yaw,
    c.lamps,
  );
}
/** Break a tall end span into dado, ornamental panel and high frieze.
 * The separating rails deliberately stop outside the finished opening. */
function endPanel(k: PalaceKit, f: Jig, id: string, axis: number, r: number) {
  const c = k.c,
    H = c.height;
  if (c.lining < 0.1) {
    bond(k, f.move(axis, 0, 0), id, r, H);
    return;
  }
  const split = c.stairs ? c.stairRise : H * 0.33,
    wall = f.move(axis, 0, 0);
  lower(k, wall, id + ".low", r * 0.73, split - 0.27);
  lower(k, wall.move(0, split + 0.18, 0), id + ".high", r * 0.61, H - split - 1.2);
  k.box(wall, id + ".rail", "band", "edge", -r, r, split - 0.21, split - 0.055, 0.25, 0.375);
  k.box(wall, id + ".mantel", "band", "vein", -r, r, split - 0.045, split + 0.26, 0.25, 0.35);
  k.box(wall, id + ".crown", "cornice", "edge", -r, r, H - 0.45, H - 0.29, 0.25, 0.388);
  if (k.lod !== 2) {
    border(k, wall, id + ".border", "base", r * 0.76, split + 0.31, H - 0.83, 0.072, 0.31);
    for (const y of [split - 0.12, H - 0.43]) {
      k.box(
        wall,
        id + ".bead." + String(Math.round(y * 100)),
        "band",
        "gold",
        -r,
        r,
        y,
        y + 0.037,
        0.376,
        0.408,
      );
    }
  }
}
/** A Levels mouth remains the exact rectangle up to its lintel. An arched
 * crown sits ABOVE that rectangle rather than stealing its upper corners. */
export function endWall(k: PalaceKit, front: boolean) {
  const c = k.c,
    x = c.width / 2,
    h = c.height;
  const f = new Jig([0, 0, ((front ? -1 : 1) * c.depth) / 2], front ? 0 : Math.PI),
    id = front ? "front" : "rear";
  if (!front && c.rearWindow) {
    const r = Math.min(x * 0.37, (h - 0.9) * 0.37);
    glazedBay(k, f, id, x, h, r, c.sill * h, h - 0.32, Math.min(h * 0.41, r) * c.fanRise);
    for (const s of [-1, 1]) {
      endPanel(k, f, id + ".end." + String(s), (s * (x + r)) / 2, (x - r) / 2);
      pilaster(k, f.move(s * (r + 0.58), 0, 0), id + ".outer." + String(s));
    }
  } else {
    const r = c.portalWidth / 2,
      lowerOpen = front || c.rearExit,
      upper = !front && c.stairs && c.upperExit;
    for (const s of [-1, 1]) {
      k.box(
        f,
        id + ".lateral." + String(s),
        "wall",
        "field",
        s < 0 ? -x : r,
        s < 0 ? -r : x,
        0,
        h,
        0,
        0.25,
        true,
      );
      endPanel(k, f, id + ".side." + String(s), (s * (x + r)) / 2, (x - r) / 2);
      if (c.lining > 0.1) pilaster(k, f.move(s * (r + 0.63), 0, 0), id + ".inner." + String(s));
    }
    if (!lowerOpen) serviceDoor(k, f, id + ".gate", r, c.portalHeight);
    k.box(
      f,
      id + ".spandrel",
      "spandrel",
      "field",
      -r,
      r,
      c.portalHeight,
      upper ? c.stairRise : h,
      0,
      0.25,
      true,
    );
    if (c.lining < 0.1)
      bond(
        k,
        f.move(0, c.portalHeight, 0),
        id + ".middle",
        r,
        (upper ? c.stairRise : h) - c.portalHeight,
      );
    if (upper)
      k.box(
        f,
        id + ".upper",
        "lintel",
        "field",
        -r,
        r,
        c.stairRise + c.portalHeight,
        h,
        0,
        0.25,
        true,
      );
    for (const base of upper ? [0, c.stairRise] : [0]) {
      const name = id + (base ? ".balcony" : ".threshold"),
        H = base + c.portalHeight;
      for (const s of [-1, 1])
        k.box(
          f,
          name + ".post." + String(s),
          "mouth",
          "edge",
          s < 0 ? -r - 0.16 : r,
          s < 0 ? -r : r + 0.16,
          base,
          H,
          0.25,
          0.41,
        );
      const rise = Math.min(r * 0.87, (base === 0 && upper ? c.stairRise - 0.35 : h) - H - 0.23);
      if (c.lining > 0.19 && rise > 0.22) {
        archivolt(k, f, name + ".spring", "edge", r, H, rise, 0.16, 0.41);
        if (k.lod !== 2)
          archivolt(k, f, name + ".band", "gold", r + 0.16, H, rise + 0.16, 0.04, 0.426);
        k.box(
          f,
          name + ".key",
          "arch",
          "edge",
          -0.14,
          0.14,
          H + rise - 0.07,
          H + rise + 0.21,
          0.31,
          0.48,
        );
      }
    }
  }
  for (const s of [-1, 1]) pilaster(k, f.move(s * (x - 0.78), 0, 0), id + ".pilaster." + String(s));
}
