import { digits } from "../digits";
import type { Car, V } from "../mesh";
import { bands, bar, serial, sideName, signs, turn } from "./metal";

/** @param t - Mutable tender. @param w - Interior half width.
 * @param lo - Rear gantry. @param hi - Front gate. @param floor - Bunker floor.
 * @param depth - Side wall height. Use a peaked, irregular height field.
 * Boundary samples meet all four inner walls. The shared function returns
 * the same elevation at every common point across tessellation levels. */
function coal(t: Car, w: number, lo: number, hi: number, floor: number, depth: number) {
  const level = t.p.coalLevel / 100;
  t.add("tank.bunker.fuel", "Coal", [0, floor + depth * level, (lo + hi) / 2], ["coal"], (m) => {
    const nx = m.level === 0 ? 10 : m.level === 1 ? 6 : 4,
      nz = nx * 2;
    function point(i: number, j: number): V {
      const u = (2 * i) / nx - 1,
        v = j / nz;
      // A smooth central ridge carries bounded deterministic granular
      // perturbations. Avoid per-facet randomness at the LOD transition.
      const lump = 0.17 * Math.sin(23 * u + 56 * v + t.seed) + 0.08 * Math.sin(81 * u - 13 * v);
      const crest = (1 - u * u) * Math.sin(v * Math.PI);
      return [u * w, floor + level * depth * (0.62 + crest * (0.71 + lump)), lo + v * (hi - lo)];
    }
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const a = point(i, j),
          b = point(i + 1, j),
          c = point(i + 1, j + 1),
          d = point(i, j + 1);
        m.face("coal", [0, 1, 0], a, b, c);
        m.face("coal", [0, 1, 0], a, c, d);
      }
  });
}

/** @param t - Mutable tender. The wheel trucks and chassis are conventional.
 * A common water tank supports a separate open bin or an oil reservoir.
 * Keep an accessible rear deck under the fill cap and the ladder. */
export function tender(t: Car) {
  const { p, d } = t,
    w = d.width * 0.463,
    len = d.length - 0.733,
    deck = d.deck;
  const h = d.height * (0.35 + p.bunkerHeight * 0.00311),
    top = deck + h;
  const box: V = [0, deck + h / 2, 0];
  t.box("tank", "TenderTank", "body", box, [2 * w, h, len]);
  t.proxy("tank", box, [2 * w, h, len]);
  t.port("tank", "mount", [0, deck, 0]);
  const trim = p.era === "classic" ? "brass" : p.era === "modern" ? "gear" : "chrome";
  t.box("tank.rim", "Brace", trim, [0, top, 0], [2 * w + 0.043, 0.087, len + 0.027]);
  for (const s of signs) {
    const id = "tank" + sideName(s);
    for (let i = 0; i < p.tenderRibs; i++) {
      const z = ((i + 0.5) * len) / p.tenderRibs - len / 2;
      t.box(
        id + "Rib" + serial(i),
        "Brace",
        "body",
        [s * w, deck + h * 0.5, z],
        [0.081, h, 0.073],
        1,
      );
    }
    if (p.livery !== "solid") {
      const { lower, base, layers } = bands(t, h);
      const x = s * (w + 0.045);
      t.add(id + "Stripe", "Flute", [x, base, 0], [lower, "accent", "secondary", "body"], (m) => {
        // A cover plate on the brace faces carries a continuous lining
        // irrespective of rivet pitch. The swoop rises at the fuel gate.
        const lift = p.livery === "swoop" ? h * 0.163 : 0;
        for (const [paint, a, b] of [[lower, deck, base], ...layers] as const)
          m.face(
            paint,
            [s, 0, 0],
            [x, a, -len / 2],
            [x, b, -len / 2],
            [x, b + lift, len / 2],
            [x, a === deck ? a : a + lift, len / 2],
          );
      });
    }
    if (p.numbering) {
      const pos: V = [s * (w + 0.049), deck + h * 0.5, 0];
      t.box(id + "Plate", "CabPanel", "frame", pos, [0.102, 0.445, 1.446], 1);
      digits(t, id + "Plate.text", [s * (w + 0.103), pos[1], 0], s, p.serial, 4, 0.333, "white");
    }
  }
  const lo = -len * 0.34,
    hi = len * 0.469,
    depth = d.height * 0.205,
    centre = (lo + hi) / 2,
    floor = top + 0.0435;
  t.box(
    "tank.bunker",
    p.tenderLoad === "oil" ? "OilTank" : "CoalBunker",
    "gear",
    [0, floor, centre],
    [w * 1.891, 0.062, hi - lo],
  );
  for (const s of signs) {
    t.box(
      "tank.bunker" + sideName(s),
      "CabPanel",
      "body",
      [w * 0.921 * s, floor + depth / 2, centre],
      [0.081, depth, hi - lo],
    );
    t.box(
      s < 0 ? "tank.bunker.back" : "tank.bunker.front",
      "CabPanel",
      "body",
      [0, floor + depth / 2, s < 0 ? lo : hi],
      [1.855 * w, depth, 0.081],
    );
  }
  t.proxy("tank.bunker", [0, floor + depth / 2, centre], [1.903 * w, depth, hi - lo]);
  if (p.tenderLoad === "coal" && p.coalLevel > 0) coal(t, w * 0.921, lo, hi, floor + 0.031, depth);
  if (p.tenderLoad === "oil") {
    t.box(
      "tank.bunker.oil",
      "OilTank",
      "gunmetal",
      [0, floor + depth * 0.521, centre],
      [w * 1.779, 1.041 * depth, hi - lo - 0.077],
    );
    t.box(
      "tank.bunker.oil.hatch",
      "FillerCap",
      "steel",
      [0, floor + depth * 1.055, centre],
      [0.797, 0.037, 0.584],
    );
  }
  const cap: V = [0, floor, -len * 0.423];
  t.add("tank.cap", "FillerCap", cap, ["steel", "frame"], (m) => {
    turn(
      m,
      cap,
      "y",
      m.level ? 8 : 16,
      [0, 0.354],
      ["frame", 0.187, 0.354],
      ["steel", 0.22, 0.397],
      ["steel", 0.22, 0],
    );
  });
  if (p.tenderLadder) {
    const z = -len * 0.5 - 0.151;
    t.add(
      "tank.ladder",
      "Ladder",
      [0, box[1], z],
      ["gear"],
      (m) => {
        for (const s of signs) {
          const x = s * 0.281;
          m.box("gear", [x, box[1], z], [0.056, h + 0.38, 0.05]);
          for (const y of [deck + 0.061, top]) m.box("gear", [x, y, z + 0.072], [0.05, 0.05, 0.18]);
        }
      },
      1,
    );
    const n = Math.ceil(h / 0.281);
    for (let i = 0; i < n; i++) {
      const y = deck + (h * i) / n;
      bar(
        t,
        "tank.ladder.rung" + serial(i),
        "Rung",
        "steel",
        [-0.281, y, z],
        [0.281, y, z],
        0.026,
        1,
      );
    }
  }
}
