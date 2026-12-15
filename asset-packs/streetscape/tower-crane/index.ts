import type { Assembly } from "../construction/assembly";
import { count, finish, range, tint, toggle, type Values } from "../construction/inputs";
import type { V } from "../construction/frame";
import { register } from "../construction/provider";

const controls = {
  height: range("Boom elevation", 24, 9, 39, 0.5, "m"),
  mast: range("Mast bay width", 1.55, 1.2, 2, 0.05, "m"),
  reach: range("Working jib", 16, 8, 34, 0.5, "m"),
  counter: range("Counter-jib", 5, 3, 9, 0.5, "m"),
  trusses: count("Jib bays", 9, 4, 14),
  trolley: range("Trolley travel", 0.75, 0.25, 0.96),
  fall: range("Hoist drop", 0.23, 0.08, 0.8),
  cage: toggle("Climbing frame", true),
  stripes: toggle("Tip and mast bands", true),
  ...finish,
  priority: tint("Lattice paint", 0xe3a023),
  warning: tint("Warning paint", 0xcb431c),
  stone: tint("Counterweights", 0x969489),
  ink: tint("Cab glass", 0x27353d),
};
type Crane = Values<typeof controls>;

/** @param w - Current worker survey. @param p - Admitted controls.
 * The square mast has alternating diagonals on all four faces. Keep the
 * four chords continuous even at Far, where a solid rectangular post
 * would overstate the projected area by an order of magnitude. */
function mast(w: Assembly, p: Crane) {
  const d = p.mast / 2,
    h = p.height - 0.58,
    n = Math.ceil(h / (2 * p.mast));
  w.box("base", "block", "footing", "stone", [0, 0.24, 0], [3.1, 0.48, 3.1]);
  w.foot("footing", [0, 0, 0]);
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const k = String(i) + "." + String(j);
      w.rod(
        "mast",
        "post",
        k,
        "priority",
        [i * d, 0.48, j * d],
        [i * d, h, j * d],
        0.094,
        {},
        false,
      );
      for (let l = 0; l < n; l++) {
        const y = 0.48 + (l * (h - 0.48)) / n,
          top = y + (h - 0.48) / n;
        const along = (l % 2 === 0 ? 1 : -1) * j;
        const at = (a: number, b: number): V => (i === 1 ? [a * d, b, j * d] : [j * d, b, a * d]);
        const tone = p.stripes && l % 4 === 3 ? "warning" : "priority";
        w.rod(
          "mast",
          "brace",
          k + "." + String(l),
          tone,
          at(along, y),
          at(-along, top),
          0.066,
          { solid: false },
          false,
        );
        w.rod(
          "mast",
          "rail",
          k + "." + String(l),
          tone,
          at(-1, top),
          at(1, top),
          0.056,
          { last: 1 },
          false,
        );
      }
    }
  w.rod("mast", "collar", "slew", "metal", [0, h, 0], [0, p.height, 0], d * 1.5);
  if (p.cage) {
    for (const sign of [-1, 1]) {
      const g = "cage." + String(sign);
      w.box(
        g,
        "floor",
        "catwalk",
        "metal",
        [0, h - 3, sign * (d + 0.41)],
        [2 * d + 1.38, 0.13, 0.88],
        { last: 1 },
      );
      for (const i of [-1, 0, 1])
        w.box(
          g,
          "post",
          String(i),
          "priority",
          [i * (d + 0.64), h - 2.5, sign * (d + 0.8)],
          [0.06, 1, 0.06],
          { last: 0 },
        );
      w.box(
        g,
        "rail",
        "guard",
        "priority",
        [0, h - 2, sign * (d + 0.8)],
        [2 * d + 1.38, 0.07, 0.07],
        { last: 0 },
      );
    }
  }
}

/** Fixed, surveyed crane pose. The crane's local +X reaches into the
 * work pad; its low counterweight occupies the opposite, sterile margin. */
class TowerCrane {
  readonly controls = controls;
  /** @param w - Assembly receiving beams. @param p - Independent rig dimensions. */
  compose(w: Assembly, p: Crane) {
    mast(w, p);
    const h = p.height,
      total = p.reach + p.counter,
      x0 = -p.counter,
      x1 = p.reach;
    const peak = h + Math.min(6.8, total * 0.21);
    w.box("cab", "block", "floor", "metal", [0.32, h, 0], [3.6, 0.18, 3.12]);
    w.box("cab", "shield", "front", "ink", [1.32, h + 1.07, 1.04], [1.38, 1.95, 1.18]);
    w.box("cab", "roof", "visor", "priority", [1.34, h + 2.08, 1.04], [1.57, 0.18, 1.42]);
    for (const i of [-1, 1])
      w.box(
        "cab",
        "mullion",
        String(i),
        "priority",
        [1.34 + i * 0.66, h + 1.05, 1.65],
        [0.085, 2.04, 0.055],
        { last: 0 },
      );
    w.box("balance", "floor", "deck", "priority", [x0 / 2, h + 0.09, 0], [p.counter, 0.21, 1.55]);
    for (let i = 0; i < 3; i++)
      w.box(
        "balance",
        "block",
        String(i),
        "stone",
        [x0 + 0.34 + i * 0.64, h + 0.77, 0],
        [0.605, 1.65, 1.74],
      );
    w.rod(
      "jib",
      "rail",
      "crest",
      "priority",
      [x0, h + 1.19, 0],
      [x1, h + 1.19, 0],
      0.069,
      {},
      false,
    );
    for (const i of [-1, 1]) {
      const z = i * 0.48,
        g = "jib." + String(i);
      w.rod(g, "rail", "bottom", "priority", [x0, h, z], [x1, h, z], 0.084, {}, false);
      for (let j = 0; j < p.trusses; j++) {
        const x = x0 + (total * j) / p.trusses;
        const middle = x + (0.5 * total) / p.trusses;
        const color = p.stripes && j >= p.trusses - 2 ? "warning" : "priority";
        w.rod(
          g,
          "rib",
          "left." + String(j),
          color,
          [x, h, z],
          [middle, h + 1.19, 0],
          0.06,
          { solid: false },
          false,
        );
        w.rod(
          g,
          "rib",
          "right." + String(j),
          color,
          [middle, h + 1.19, 0],
          [x + total / p.trusses, h, z],
          0.06,
          { last: 1 },
          false,
        );
      }
      w.rod(g, "brace", "head", "priority", [i * 0.98, h, 0], [0, peak, 0], 0.105, {}, false);
      w.rod(
        g,
        "cable",
        "suspension",
        "metal",
        [0, peak, 0],
        [i < 0 ? x0 + 0.32 : x1 * 0.83, h + 1.19, 0],
        0.046,
        { solid: false },
        false,
      );
    }
    const x = x1 * p.trolley,
      drop = h * (1 - p.fall);
    w.box("hoist", "block", "trolley", "metal", [x, h - 0.21, 0], [0.94, 0.34, 1.14]);
    for (const i of [-1, 1])
      w.rod(
        "hoist",
        "cable",
        String(i),
        "metal",
        [x, h - 0.31, i * 0.21],
        [x, drop, 0],
        0.033,
        { solid: false },
        false,
      );
    w.box("hoist", "block", "pulley", "warning", [x, drop - 0.15, 0], [0.47, 0.52, 0.32]);
    w.rod("hoist", "handle", "hook", "metal", [x, drop - 0.38, 0], [x, drop - 0.75, 0], 0.075, {
      last: 1,
    });
    w.datum("hook", [x, drop - 0.75, 0]);
  }
}
export default register(new TowerCrane(), {
  id: "tower-crane",
  name: "Tower crane",
  category: "Works",
  kg: 88000,
  description: "Lattice mast, counter-jib, glazed cab, surveyed trolley and hoist.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  presets: [
    ["Building infill", "Short jib over an urban courtyard.", {}],
    [
      "Compact",
      "Low-rise works and no climbing frame.",
      { height: 12, reach: 10, counter: 3.5, cage: false, priority: 0x3b816f },
    ],
    [
      "Skyline",
      "High mast, long lattice and deep drop.",
      { height: 36, reach: 28, counter: 8, fall: 0.48, trusses: 13 },
    ],
    [
      "Quay",
      "Red truss above a broad waterfront lot.",
      { height: 19, reach: 21, priority: 0xba332e, warning: 0xebe2d5, trolley: 0.47, fall: 0.63 },
    ],
  ],
});
