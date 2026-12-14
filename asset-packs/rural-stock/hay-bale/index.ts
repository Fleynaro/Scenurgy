import type { Yard } from "../workshop/assembly";
import {
  count,
  dial,
  flag,
  m,
  pigment,
  seed,
  surface,
  variation,
  type Settings,
} from "../workshop/settings";
import { sides, turn, Y, type V } from "../workshop/stock";
import { register } from "../workshop/provider";

const controls = {
  length: m("Pressed length", 1.45, 0.48, 2.6),
  height: m("Stack height", 1.23, 0.3, 1.8),
  depth: m("Cross depth", 1.26, 0.35, 1.9),
  roll: flag("Rolled cross section", true),
  flakes: count("Pressed flakes", 11, 3, 24),
  split: dial("Flake relief", 0.36),
  ties: count("Bindings", 3, 0, 7),
  band: dial("Tape width / pitch", 0.054, 0.012, 0.88, 0.002),
  turns: count("Visible end turns", 4, 1, 6),
  loose: count("Exposed stalks", 112, 0, 190),
  curl: dial("Stray tips", 0.42),
  seed,
  ...surface,
  straw: pigment("Straw body", 0xc88d38),
  fibre: pigment("Dry edges", 0xf2ca68),
  rope: pigment("Binding colour", 0x6d4522),
};
type Params = Settings<typeof controls>;
/** A rolled or pressed bundle. Material relief, end treatment and binding
 * density vary independently, rather than selecting a named harvest. */
class HayBaleBuilder {
  readonly controls = controls;
  /** @param w - Request-local stock. @param p - Dimensions and wear. */
  compose(w: Yard, p: Params) {
    const h = p.height / 2,
      d = p.depth / 2,
      a = p.length / 2,
      dx = p.length / p.flakes;
    const shape = { across: Y, round: p.roll };
    // Every layer meets y=0. Extra relief only recesses a layer, so a strap
    // never ends up buried in a random protrusion at a different seed.
    const shrink = (i: number) => 1 - p.split * 0.045 * variation(p.seed, "flake" + String(i));
    for (let i = 0; i < p.flakes; i++) {
      const fraction = shrink(i);
      const r = h * fraction;
      w.beam(
        ["bundle", "flake", i],
        "straw",
        [-a + i * dx, r, 0],
        [-a + (i + 1) * dx, r, 0],
        2 * r,
        2 * d * fraction,
        shape,
      );
      if (i === 0 || i === p.flakes - 1) w.foot("edge." + String(i), [-a + (i + 0.5) * dx, 0, 0]);
    }
    const trim = Math.min(h, d) * 0.008;
    for (let i = 0; i < p.ties; i++) {
      const pitch = p.length / p.ties,
        x = -a + (i + 0.5) * pitch;
      w.beam(
        ["bundle", "binding", i],
        "rope",
        [x - (pitch * p.band) / 2, h + trim, 0],
        [x + (pitch * p.band) / 2, h + trim, 0],
        2 * (h + trim),
        2 * (d + trim),
        { ...shape, solid: false },
      );
    }
    w.datum("stack", [0, p.height + (p.ties ? 2 * trim : 0), 0]);
    // One sparse ribbon on each cut face describes the roll winding. Pressed
    // bales instead show horizontal seams. Do not emit hidden rows at distance.
    for (const s of sides) {
      const group = s < 0 ? "west" : "east",
        x = s * (a + trim * 0.36);
      if (p.roll) {
        const at = (t: number): V => [
          x,
          h + 0.88 * h * t * Math.cos(turn * p.turns * t),
          0.88 * d * t * Math.sin(turn * p.turns * t),
        ];
        const n = 16 * p.turns;
        for (let i = 0; i < n; i++)
          w.rod([group, "tie", i], "fibre", at(i / n), at((i + 1) / n), 3 * trim, { last: 1 });
      } else {
        for (let i = 0; i < p.turns; i++) {
          const y = (p.height * (i + 1)) / (p.turns + 1);
          w.rod([group, "tie", i], "fibre", [x, y, -0.9 * d], [x, y, 0.9 * d], 3 * trim, {
            last: 1,
          });
        }
      }
    }
    for (let i = 0; i < p.loose; i++) {
      // Pick a surface in radial coordinates, then rescale to the rectangular
      // perimeter if needed. Clip to the unbound part of the nearest pitch.
      const draw = (suffix: string) => variation(p.seed, "stalk." + String(i) + suffix);
      const x = (draw("x") - 0.5) * p.length * 0.95;
      const phase = ((x / a + 1) * p.ties) / 2;
      if (p.ties && Math.abs(phase - Math.floor(phase) - 0.5) < p.band / 2) continue;
      const angle = (draw("a") - 0.5) * 4.35,
        c = Math.cos(angle),
        s = Math.sin(angle);
      const k = p.roll ? 1 : 1 / Math.max(Math.abs(c), Math.abs(s));
      // Anchor the root *inside the actual local flake*, not on the
      // nominal envelope: a 4.5% split plus polygonal sag could otherwise
      // leave a visibly floating straw. The 2% inset exceeds the 24-gon's
      // radial sagitta 1-cos(pi/24), even along an elliptical diagonal.
      const f = shrink(Math.floor((x + a) / dx));
      const y = h * f * (1 + c * k),
        z = d * f * s * k;
      const root: V = [x, h * f * (1 + 0.98 * c * k), 0.98 * z];
      const advance = Math.min(p.length * 0.11, 0.14) * (0.32 + draw("d"));
      const length = advance * (x > 0 ? -1 : 1);
      const lift = (draw("h") * p.curl + 0.12) * Math.min(h, d) * 0.09;
      w.rod(
        ["surface", "fibre", i],
        i % 3 ? "fibre" : "straw",
        root,
        [x + length, y + c * lift, z + s * lift],
        trim * (1.3 + 1.65 * draw("w")),
        { last: 0 },
      );
    }
  }
}
export default register(new HayBaleBuilder(), {
  id: "hay-bale",
  name: "Hay bale",
  category: "Harvest",
  kg: 140,
  description: "Layered pressed or rolled hay with bound pitch, split edges and exposed cut faces.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Honey roll", "Sun-dried cut ends and three twine bands.", {}],
    [
      "Stable ration",
      "Small densely pressed bale with red twine.",
      {
        roll: false,
        length: 0.93,
        height: 0.4,
        depth: 0.52,
        flakes: 15,
        ties: 2,
        band: 0.024,
        rope: 0x9d3626,
        turns: 5,
        split: 0.68,
      },
    ],
    [
      "Wide web",
      "Green broad binding on a pale cut.",
      {
        height: 1.52,
        depth: 1.59,
        length: 1.24,
        ties: 4,
        band: 0.74,
        straw: 0xbcac6c,
        fibre: 0xffe797,
        rope: 0x5b9480,
        turns: 6,
      },
    ],
    [
      "Loose sheaf",
      "Unbound and weathered with irregular compression.",
      {
        roll: false,
        height: 0.93,
        depth: 1.06,
        length: 2.24,
        flakes: 21,
        split: 0.94,
        turns: 2,
        ties: 0,
        curl: 1,
        loose: 190,
        wear: 0.92,
        straw: 0x967041,
        fibre: 0xdcad55,
      },
    ],
  ],
});
