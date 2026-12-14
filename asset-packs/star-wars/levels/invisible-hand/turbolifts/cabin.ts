import type { Aperture } from "@scenurgy/levels-pack";
import { surround } from "./aperture";
import { aft, bevel, deck, overhead, oval, Plane, side, type LiftStock } from "./stock";
import type { LiftBay } from "./plan";

/** A tiny vector stencil, not a font texture, browser canvas or DOM. The
 * four coordinates of each stroke live in a 4 × 6 lettering grid. This
 * makes the legends deterministic in the worker and genuinely pickable. */
type Stroke = readonly [number, number, number, number];
const stencils: Readonly<Record<string, readonly Stroke[]>> = {
  A: [
    [0, 0, 2, 6],
    [2, 6, 4, 0],
    [1, 2, 3, 2],
  ],
  C: [
    [4, 6, 0, 6],
    [0, 6, 0, 0],
    [0, 0, 4, 0],
  ],
  T: [
    [0, 6, 4, 6],
    [2, 6, 2, 0],
  ],
  I: [
    [1, 0, 3, 0],
    [2, 0, 2, 6],
    [1, 6, 3, 6],
  ],
  V: [
    [0, 6, 2, 0],
    [2, 0, 4, 6],
  ],
  E: [
    [4, 6, 0, 6],
    [0, 6, 0, 0],
    [0, 0, 4, 0],
    [0, 3, 3.25, 3],
  ],
  L: [
    [0, 6, 0, 0],
    [0, 0, 4, 0],
  ],
  "1": [
    [1, 5, 2, 6],
    [2, 6, 2, 0],
    [1, 0, 3, 0],
  ],
  "2": [
    [0, 6, 4, 6],
    [4, 6, 4, 3],
    [4, 3, 0, 2],
    [0, 2, 0, 0],
    [0, 0, 4, 0],
  ],
  "3": [
    [0, 6, 4, 6],
    [4, 6, 4, 0],
    [0, 3, 4, 3],
    [0, 0, 4, 0],
  ],
};
function legend(m: LiftStock, p: Plane, id: string, text: string, width: number, line: number) {
  for (const [i, letter] of Array.from(text).entries()) {
    const y = ((text.length - 1) / 2 - i) * line;
    for (const [a, b, c, d] of stencils[letter] ?? []) {
      const x0 = width * (a / 4 - 0.5),
        y0 = y + (b - 3) * line * 0.108,
        x1 = width * (c / 4 - 0.5),
        y1 = y + (d - 3) * line * 0.108;
      const t = (0.058 * width) / Math.hypot(x1 - x0, y1 - y0),
        u = t * (y1 - y0),
        v = t * (x0 - x1);
      m.skin(
        id,
        "legend",
        "code",
        p.n,
        p.p(x0 - u, y0 - v),
        p.p(x0 + u, y0 + v),
        p.p(x1 + u, y1 + v),
        p.p(x1 - u, y1 - v),
      );
    }
  }
}
/** Each cluster has separate upper and lower call keys with a row of
 * status lamps between them. The door state is explicit geometry only. */
function controls(m: LiftStock, p: Plane, id: string, a: Aperture, sign: number, level: number) {
  const ret = m.c.returnWidth,
    x = sign * (a.width / 2 + ret * 0.353),
    h = a.height;
  const h0 = h * 0.47,
    span = Math.min(h * 0.68, 2.15),
    w = ret * 0.32;
  const panel = p.move(x, h0, 0.022);
  m.pad(panel, id, "panel", "frame", w, span * 1.32, 0.052, 0.025);
  m.rect(panel, id, "panel", "seam", 0, 0, w * 0.72, span * 0.72, 0.055);
  for (const k of [-1, 1]) {
    const cap = panel.move(0, k * span * 0.274, 0.058),
      r = w * 0.246;
    const button = id + (k === 1 ? ".up" : ".down");
    m.skin(
      button,
      "key",
      "plate",
      cap.n,
      cap.p(-r * 1.05, -k * r),
      cap.p(0, k * r * 1.35),
      cap.p(r * 1.05, -k * r),
    );
    if (m.lod !== 2) {
      m.fill(cap, button, "key", "seam", oval(r * 0.73, r * 0.73, 12), 0.004);
      m.fill(cap, button, "key", "slate", oval(r * 0.47, r * 0.47, 12), 0.009);
      for (const y of [0.419, 0.448, 0.545])
        m.rect(panel, id, "panel", "plate", 0, k * span * y, w * 0.76, 0.012, 0.059);
    }
  }
  for (let i = 0; i < 7; i++) {
    m.rect(
      panel,
      id + ".lamp." + String(i),
      "gauge",
      i === 1 || i === 0 || i === 5 ? "warm" : i === 3 ? "seam" : "red",
      0,
      (i - 3) * span * 0.045,
      (i === 2 || i === 6 ? 0.17 : 0.37) * w,
      span * 0.018,
      0.066,
    );
  }
  // In a removed-roof overview the glyphs are subpixel; keep only the
  // actual control arrays in that LOD, not falsely labelled substitute text.
  if (m.c.legends && m.lod !== 2)
    legend(
      m,
      p.move(sign * (a.width / 2 + ret * 0.743), h0, 0.022),
      id + ".legend",
      sign < 0 ? "LEVEL" + String(level) : "ACTIVATE",
      Math.min(0.184, 0.225 * ret),
      Math.min(0.26, h * 0.099),
    );
}

/** Long recessed diffuser with three aligned blade sections. The ends of
 * every blade follow the capsule instead of protruding through its rounded
 * end caps. A few additional faces here do not become additional draws. */
function lightBank(m: LiftStock, p: Plane, id: string, w: number, h: number) {
  const n = m.lod === 0 ? 5 : m.lod === 1 ? 3 : 1,
    r = Math.min(w * 0.21, h * 0.45);
  const shell = bevel(w, h, r, n),
    well = bevel(w * 0.944, h * 0.81, r * 0.86, n);
  m.ring(p, id, "shade", "bright", shell, well, 0.012, 0.025);
  m.fill(p, id, "shade", "frame", well, 0.025);
  const slats = m.lod === 0 ? m.c.slats : m.lod === 1 ? Math.min(m.c.slats, 4) : 1;
  for (let i = 0; i < slats; i++) {
    const u = (i + 0.5) / slats - 0.5,
      y = h * 0.585 * u;
    // Solve x²+y²=r² in the rounded cap. A central break leaves two
    // non-emissive ribs, with the exposed blade inset from the bright rim.
    const end = w * 0.436 - 0.311 * h * (1 - Math.sqrt(1 - 3.07 * u * u));
    const pitch = (h * 0.585) / slats,
      mid = w * 0.248;
    const name = id + ".blades";
    m.rect(p, name, "slats", "white", 0, y, 2 * mid - 0.018, pitch * 0.58, 0.029);
    for (const sign of [-1, 1])
      m.rect(
        p,
        name,
        "slats",
        "white",
        (sign * (end + mid)) / 2,
        y,
        end - mid - 0.018,
        pitch * 0.58,
        0.029,
      );
  }
}

/** A sealed rectangular car. The front profile is the same aperture used
 * by its landing hood; in standalone mode its profile is a public Levels
 * mouth. A hatch always belongs to the landing, never to a second mesh
 * crossing the same seam inside the car. */
export function cabin(m: LiftStock, b: LiftBay, a: Aperture, front: number) {
  const { c } = m,
    { x, floor } = b,
    depth = c.carDepth,
    w = m.plan.carWidth,
    h = a.height + c.overhead;
  const id = b.id + ".car",
    mid = front - depth / 2;
  m.ownerPart(id, "cabin");
  const inlet = aft([x, floor, front]);
  surround(m, inlet, id, a, w / 2, h, 0.128);
  for (const k of [-1, 1]) controls(m, inlet, id + (k < 0 ? ".level" : ".activate"), a, k, b.level);
  // Continue the pale toe rail and lintel course across the control
  // returns. The toe rail stops short of the widest possible shoulder.
  if (m.lod !== 2) {
    const key = id + ".fascia";
    m.rect(inlet, key, "lining", "plate", 0, h - 0.118, w, 0.23, 0.014);
    for (const k of [-1, 1]) {
      m.rect(
        inlet,
        key,
        "lining",
        "tile",
        k * (a.width * 0.5 + c.returnWidth * 0.56),
        0.091,
        c.returnWidth * 0.87,
        0.181,
        0.018,
      );
      m.rect(
        inlet,
        key,
        "lining",
        "frame",
        k * (a.width * 0.5 + c.returnWidth * 0.526),
        h * 0.5,
        0.014,
        h - 0.12,
        0.006,
      );
    }
    for (let i = 1; i < 6; i++)
      m.rect(inlet, key, "lining", "frame", w * (i / 6 - 0.5), h - 0.118, 0.017, 0.23, 0.017);
  }
  const ground = deck([x, floor, mid]);
  m.rect(ground, id + ".floor", "floor", "slate", 0, 0, w, depth, 0, "both");
  const r = Math.min(w, depth) * 0.5 * c.ringScale;
  m.ring(
    ground,
    id + ".ring",
    "marker",
    "frame",
    oval(r, r, m.sides),
    oval(0.97 * r, 0.97 * r, m.sides),
    0.002,
    0.002,
  );
  m.ring(
    ground,
    id + ".ring",
    "marker",
    "tile",
    oval(0.855 * r, 0.855 * r, m.sides),
    oval(0.616 * r, 0.616 * r, m.sides),
    0.003,
    0.003,
  );
  m.fill(ground, id + ".ring", "marker", "tile", oval(0.49 * r, 0.49 * r, m.sides), 0.003);
  if (m.lod < 2)
    for (const sign of [-1, 1]) {
      m.rect(ground, id + ".plating", "course", "frame", sign * w * 0.254, 0, 0.012, depth, 0.001);
      m.rect(ground, id + ".plating", "course", "frame", 0, sign * depth * 0.211, w, 0.012, 0.001);
    }
  const standalone = m.plan.kind === "cabin";
  for (let i = 0; i < 3; i++) {
    // The rear wall and one side peel only in the isolated inspection. In
    // a joined lobby the bright back wall must be visible through its bay.
    m.peel = standalone ? i === 2 || i === 0 : i === 1;
    const sign = i === 0 ? -1 : 1;
    const p =
      i === 2 ? new Plane([x, floor, front - depth]) : side([x + (sign * w) / 2, floor, mid], sign);
    const width = i === 2 ? w : depth,
      wall = id + ".wall." + String(i);
    m.rect(p, wall, "wall", "plate", 0, h / 2, width, h, 0, "both");
    m.rect(p, wall + ".skirt", "kick", "bright", 0, h * 0.038, width, h * 0.076, 0.012);
    m.rect(p, wall + ".crown", "lining", "tile", 0, h * 0.96, width, h * 0.08, 0.012);
    if (m.lod !== 2)
      for (let j = 0; j < 6; j++) {
        m.rect(
          p,
          wall + ".skirt",
          "kick",
          "slate",
          width * ((j + 0.5) / 6 - 0.5),
          h * 0.04,
          0.042,
          h * 0.039,
          0.016,
        );
      }
    const spacing = (h * 0.84) / c.rows;
    for (let j = 0; j < c.rows; j++) {
      const y = h * 0.08 + spacing * (j + 0.5),
        span = width * (j % 2 === 0 ? 0.786 : 0.884);
      lightBank(
        m,
        p.move(0, y),
        wall + ".light." + String(j),
        span,
        Math.min(spacing * 0.72, span * 0.325),
      );
      if (m.lod === 0)
        for (const k of [-1, 1])
          m.rect(
            p,
            wall,
            "wall",
            "frame",
            (k * (width + span)) / 4,
            y,
            (width - span) * 0.4,
            0.022,
            0.005,
          );
    }
  }
  m.peel = !standalone;
  const up = overhead([x, floor + h, mid]),
    rx = Math.min(w, depth) * 0.5 * c.fanScale,
    rz = rx * 0.82;
  m.rect(up, id + ".ceiling", "ceiling", "slate", 0, 0, w, depth, 0, "both");
  const lamp = id + ".overhead";
  m.fill(up, lamp, "shade", "seam", oval(rx, rz, m.sides), 0.012);
  m.ring(
    up,
    lamp,
    "shade",
    "bright",
    oval(rx * 0.97, rz * 0.97, m.sides),
    oval(rx * 0.92, rz * 0.92, m.sides),
    0.017,
    0.025,
  );
  m.fill(up, lamp + ".oval", "luminaire", "warm", oval(rx * 0.845, rz * 0.845, m.sides), 0.03);
  m.peel = false;
}
