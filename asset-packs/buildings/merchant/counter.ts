import type { Draft, Finish, V } from "../houses/draft";
import type { TradeProfile } from "./profile";
import { shop } from "./access";

/** @param d - One visual tier. @param id - Item on the table.
 * @param x - Right offset. @param z - Forward offset. @param role - Glaze.
 * @param rings - Increasing height above the counter and radius in metres.
 * @param type - Physical item, independent of shape. @param stretch - Baked loaves are oblong, not round pottery.
 * A lathed, flat-shaded profile changes silhouette at the shoulder/neck.
 * Adjacent profiles meet along shared coordinates, never a camera-facing card. */
function vessel(
  d: Draft,
  id: string,
  x: number,
  z: number,
  role: Finish,
  rings: readonly (readonly [number, number])[],
  type: "Fruit" | "Loaf" | "Vessel" = "Vessel",
  stretch = 1,
) {
  const n = d.level === 0 ? 8 : 5;

  let previous: V[] = [];
  for (const [h, r] of rings) {
    const ring = Array.from({ length: n }, (_, i): V => {
      const a = (2 * Math.PI * i) / n;
      return [x + r * Math.cos(a) * stretch, 0.94 + h, z + r * Math.sin(a)];
    });
    if (previous.length) {
      for (let i = 0; i < n; i++) {
        const next = (i + 1) % n,
          a = (2 * Math.PI * (i + 0.5)) / n;
        d.face(
          id,
          type,
          role,
          [Math.cos(a), 0, Math.sin(a)],
          [previous[i] as V, previous[next] as V, ring[next] as V, ring[i] as V],
        );
      }
    } else d.face(id, type, role, [0, -1, 0], ring);
    previous = ring;
  }
  d.face(id, type, role, [0, 1, 0], previous);
}

/** @param d - Stock. @param p - Editable component choices.
 * Attached and free-standing versions share counters and silhouettes,
 * including a raised lip so wares read as groups rather than random cubes. */
function table(d: Draft, p: TradeProfile) {
  const { x, z, width: w, depth: b } = shop(p).shelf;
  const box = "trade.counter";
  if (d.level === 2) d.box(box, "Counter", "wood", [x, 0.47, z], [w, 0.94, b]);
  else {
    d.box(box, "Counter", "wood", [x, 0.88, z], [w, 0.12, b]);
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const name = box + (i < 0 ? ".l" : ".r") + (j < 0 ? ".back" : ".front");
        d.box(
          name,
          "Column",
          "beam",
          [x + i * (w / 2 - 0.115), 0.41, z + j * (b / 2 - 0.12)],
          [0.113, 0.82, 0.113],
          { solid: true },
        );
      }
    d.box(box + ".apron", "Skirt", "wood", [x, 0.564, z + b / 2 - 0.081], [w - 0.165, 0.51, 0.088]);
    if (d.level === 0) {
      // Slatted apron and flush straps survive a bare table configuration;
      // Far keeps its knee-height support, not empty air below floating wares.
      for (const side of [-1, 1])
        d.box(
          box + (side < 0 ? ".leftStrap" : ".rightStrap"),
          "Hinge",
          "metal",
          [x + side * (w * 0.5 - 0.23), 0.588, z + b * 0.5 - 0.028],
          [0.054, 0.451, 0.022],
        );
      d.box(
        box + ".girder",
        "TieBeam",
        "beam",
        [x, 0.273, z + b / 2 - 0.093],
        [w - 0.126, 0.102, 0.119],
      );
    }
    d.box(box + ".lip", "Rail", "beam", [x, 0.975, z + b / 2 - 0.046], [w, 0.073, 0.045]);
  }
  const count = Math.min(6, Math.floor(w / 0.54));
  for (let j = 0; j < count; j++) {
    const item = "trade.goods." + String(j),
      u = x + (j - (count - 1) / 2) * 0.495;
    const hue: Finish = j % 2 ? "brick" : "worn";
    if (d.level === 2) {
      d.box(item, "Goods", hue, [u, 1.056, z], [0.418, 0.232, 0.49]);
    } else if (p.wares === "cloth") {
      for (let k = 0; k <= (j % 3) + 1; k++) {
        d.box(
          item + ".fold." + String(k),
          "Bolt",
          k === 1 ? "wall" : hue,
          [u, 0.984 + 0.088 * k, z],
          [0.423, 0.088, 0.504],
          { rotateY: (k % 2 ? -1 : 1) * 0.074 },
        );
      }
    } else if (p.wares === "pots") {
      const h = j % 2 ? 0.26 : 0.35;
      vessel(d, item, u, z, hue, [
        [0, 0.091],
        [0.096, 0.163],
        [h * 0.7, 0.148],
        [h, 0.07],
        [h + 0.045, 0.085],
      ]);
      if (d.level === 0)
        vessel(d, item + ".cup", u + 0.14, z + 0.161, "tile", [
          [0, 0.048],
          [0.137, 0.067],
        ]);
    } else if (p.wares === "bread") {
      vessel(
        d,
        item,
        u,
        z - 0.112,
        "light",
        [
          [0, 0.102],
          [0.064, 0.128],
          [0.174, 0.081],
        ],
        "Loaf",
        1.69,
      );
      vessel(
        d,
        item + ".roll",
        u,
        z + 0.14,
        "wood",
        [
          [0, 0.102],
          [0.064, 0.119],
          [0.148, 0.073],
        ],
        "Loaf",
        1.49,
      );
    } else {
      d.box(item, "Crate", "wood", [u, 1.008, z], [0.463, 0.136, 0.54]);
      const pieces = d.level === 0 ? 5 : 2;
      for (let i = 0; i < pieces; i++) {
        const cx = i === 4 ? 0 : i % 2 ? 0.094 : -0.094,
          cz = i === 4 ? 0 : i >= 2 ? -0.101 : 0.101;
        const centre = 0.136 + (i === 4 ? 0.11 : 0);
        vessel(
          d,
          item + ".fruit." + String(i),
          u + cx,
          z + cz,
          hue,
          [
            [centre, 0.042],
            [centre + 0.067, 0.091],
            [centre + 0.156, 0.042],
          ],
          "Fruit",
        );
      }
    }
  }
}

/** @param d - Current draft. @param p - Shade and lease.
 * The street canopy hangs from wall sockets. A free stall uses four ground
 * posts instead; no peg can silently move into the public walking strip. */
function shade(d: Draft, p: TradeProfile) {
  const { shelf, front, posts } = shop(p),
    free = p.kind === "market-stall";
  const h = free ? 2.73 : p.storeyHeight - 0.285;
  const w = free ? p.width - 0.07 : shelf.width + 0.265;
  const x = shelf.x,
    start = free ? -p.depth / 2 + 0.05 : front + 0.018;
  const run = free ? p.depth - 0.1 : 1.37,
    fall = h - 2.36;
  /** @param t - Fraction towards the customer. @returns Top edge;
   * a small cloth sag, independent of ground elevation or procedural light. */
  const y = (t: number) => h - fall * t - 0.26 * t * (1 - t);
  if (free)
    posts.forEach((b, i) => {
      const height = y((b.z - start) / run) + 0.044;
      d.box(
        "trade.post." + String(i),
        "Column",
        "beam",
        [b.x, height / 2, b.z],
        [b.width, height, b.depth],
        { solid: true },
      );
    });
  for (const side of [-1, 1]) {
    const u = x + side * (w / 2 - 0.132),
      id = side < 0 ? "trade.left" : "trade.right";
    d.beam(
      id + ".rail",
      "Rafter",
      "beam",
      [u, h - 0.092, start],
      [u, 2.27, start + run],
      0.08,
      0.074,
    );
    if (!free)
      d.beam(
        id + ".bracket",
        "Brace",
        "beam",
        [u, 2.09, front],
        [u, y(0.65) - 0.1, start + 0.65 * run],
        0.079,
        0.072,
      );
  }
  d.box("trade.pole", "TieBeam", "wood", [x, 2.306, start + run - 0.056], [w, 0.098, 0.09]);
  const n = Math.floor(w / 0.78) * 2 + 1,
    steps = d.level === 0 ? 3 : 1;
  for (let i = 0; i < n; i++) {
    const left = x + w * (i / n - 0.5),
      right = left + w / n;
    const id = "trade.shade." + String(i),
      swatch = i % 2 ? "wall" : "accent";
    for (let k = 0; k < steps; k++) {
      const a = k / steps,
        b = (k + 1) / steps;
      const quad: V[] = [
        [left, y(a), start + run * a],
        [right, y(a), start + run * a],
        [right, y(b), start + run * b],
        [left, y(b), start + run * b],
      ];
      d.face(id, "Canopy", swatch, [0, 1, 0], quad);
      // Cloth is a physical folded sheet, not backface-culling state. A
      // separate underside gives correct daylight at the counter.
      d.face(
        id,
        "Canopy",
        swatch,
        [0, -1, 0],
        quad.map(([u, v, z]) => [u, v - 0.012, z]),
      );
    }
    const z = start + run;
    d.face(
      id + ".fall",
      "Valance",
      swatch,
      [0, 0, 1],
      [
        [left, 2.36, z],
        [right, 2.36, z],
        [right, 2.236, z],
        [(left + right) / 2, 2.17, z],
        [left, 2.236, z],
      ],
    );
  }
}
/** @param d - Current LOD. @param p - Counter and awning are separate switches. */
export function tradeCounter(d: Draft, p: TradeProfile) {
  if (p.display) table(d, p);
  if (p.awning) shade(d, p);
}
