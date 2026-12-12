import type { Yard } from "../workshop/assembly";
import {
  choice,
  count,
  dial,
  flag,
  joinery,
  m,
  pigment,
  type Settings,
} from "../workshop/settings";
import { sides, X, Z } from "../workshop/stock";
import { register } from "../workshop/provider";

const controls = {
  length: m("Tank length", 2.42, 0.9, 4.8),
  width: m("Rim width", 0.8, 0.44, 1.42),
  depth: m("Basin depth", 0.51, 0.22, 0.95),
  lift: m("Skid height", 0.14, 0.06, 0.45),
  gauge: m("Wall gauge", 0.035, 0.018, 0.055, 0.001),
  flare: dial("Side rake", 0.58),
  basin: choice("Tank wall", "metal", "wood", "stone"),
  base: choice("Skid stock", "wood", "metal", "stone"),
  skids: count("Supporting skids", 3, 2, 6),
  hoops: count("Outside ribs", 5, 0, 10),
  lip: flag("Rolled edge", true),
  fill: dial("Water level", 0.69),
  plumbing: flag("Inlet and arm", true),
  valveSide: flag("Inlet on right", false),
  spout: m("Inlet rise", 0.22, 0.14, 0.6),
  plug: flag("Outlet boss", true),
  ...joinery,
  water: pigment("Water tint", 0x428ba4),
  stone: pigment("Basin stone", 0xcbbb9b),
};
type Params = Settings<typeof controls>;
/** Open trough, not a planter with a painted rectangle on top. Side rake,
 * cap taper and liquid width derive from the same cross-section. */
class TroughBuilder {
  readonly controls = controls;
  /** @param w - One measured object. @param p - Controls in metres and fractions. */
  compose(w: Yard, p: Params) {
    const a = p.length / 2,
      b = p.width / 2,
      t = p.gauge,
      h = p.lift,
      u = h + p.depth,
      run = p.flare * b * 0.34;
    const r = b - run,
      wall = p.basin;
    // Normal-distance thickness has a larger horizontal intercept on a rake.
    // The explicit inset also keeps the optional water sheet off the end walls.
    const inset = (t * Math.hypot(1, run / p.depth)) / 2;
    const width = (f: number) => r + run * f - inset;
    w.box(["basin", "floor", "pan"], wall, [0, h + t / 2, 0], [p.length, t, 2 * r]);
    for (let i = 0; i < p.skids; i++) {
      const x = a * 1.58 * (i / (p.skids - 1) - 0.5);
      w.box(
        ["stand", "skid", i],
        p.base,
        [x, h / 2, 0],
        [Math.min(0.15, (p.length * 0.55) / p.skids), h, 2 * r + t],
      );
      for (const s of sides) w.foot("skid." + String(i) + "." + String(s), [x, 0, s * r * 0.76]);
    }
    for (const s of sides) {
      const group = s > 0 ? "front" : "back";
      w.beam([group, "wall", "side"], wall, [0, h, s * r], [0, u, s * b], p.length, t, {
        across: X,
      });
      w.beam(
        ["basin", "wall", s],
        wall,
        [s * (a - t / 2), h, 0],
        [s * (a - t / 2), u, 0],
        2 * r,
        t,
        { across: Z, end: [2 * b, t] },
      );
      if (p.lip) {
        w.rod([group, "lip", 0], "trim", [-a, u, s * b], [a, u, s * b], t * 1.58);
        w.rod(
          ["basin", "lip", s],
          "trim",
          [s * (a - t / 2), u, -b],
          [s * (a - t / 2), u, b],
          t * 1.58,
        );
      }
      for (let i = 0; i < p.hoops; i++) {
        const x = (p.length * (i + 0.5)) / p.hoops - a;
        w.beam(
          [group, "band", i],
          "trim",
          [x, h, s * (r + inset)],
          [x, u, s * (b + inset)],
          1.15 * t,
          t * 0.65,
          { last: 1 },
        );
        w.rod(
          [group, "bolt", i],
          "metal",
          [x, u - 0.08, s * (b - (run * 0.08) / p.depth + inset)],
          [x, u - 0.08, s * (b - (run * 0.08) / p.depth + inset * 2)],
          t * 0.55,
          { last: 0 },
        );
      }
    }
    const occupied = p.fill * (p.depth - 1.75 * t);
    if (occupied > 0) {
      const y = h + t + occupied;
      w.beam(
        ["basin", "water", "line"],
        "water",
        [0, h + t, 0],
        [0, y, 0],
        p.length - 2 * t,
        2 * width(t / p.depth),
        { end: [p.length - 2 * t, 2 * width((t + occupied) / p.depth)], solid: false },
      );
    }
    w.datum("rim", [0, u, 0]);
    const side = p.valveSide ? 1 : -1;
    if (p.plug)
      w.rod(
        ["drain", "plug", 0],
        "trim",
        [side * -a, h + t * 2, 0],
        [side * (-a - 0.055), h + t * 2, 0],
        0.062,
      );
    if (!p.plumbing) return;
    // Keep the valve rigidly on the inlet rather than pretending to simulate
    // the water or float. The free end deliberately overhangs the inner tank.
    const x = side * (a - t / 2),
      tip = x - side * Math.min(0.32, a / 2),
      v = u + p.spout;
    w.rod(["fill", "inlet", "stem"], "metal", [x, u - 0.1, 0], [x, v, 0], 0.044);
    w.rod(["fill", "inlet", "arc"], "metal", [x, v, 0], [tip, v, 0], 0.044);
    w.rod(["fill", "spout", 0], "trim", [tip, v, 0], [tip, v - 0.105, 0], 0.049);
    w.rod(["fill", "valve", 0], "trim", [x, u + 0.06, -0.025], [x, u + 0.06, 0.066], 0.052);
    w.rod(
      ["fill", "handle", 0],
      "trim",
      [x - 0.062, u + 0.06, 0.063],
      [x + 0.062, u + 0.06, 0.063],
      0.022,
    );
    w.datum("inlet", [tip, v - 0.105, 0]);
  }
}
export default register(new TroughBuilder(), {
  id: "stock-trough",
  name: "Stock trough",
  category: "Husbandry",
  kg: 115,
  description: "Flared open basin on measured skids, separate water volume, ribs and inlet.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Pasture tank", "Green folded steel with a brass standpipe.", {}],
    [
      "Hewn manger",
      "Empty timber box with steep sides.",
      {
        length: 1.42,
        depth: 0.38,
        basin: "wood",
        flare: 0.95,
        plumbing: false,
        plug: false,
        lip: false,
        hoops: 3,
        fill: 0,
        trim: 0x504436,
      },
    ],
    [
      "Courtyard stone",
      "Deep pale stone on two slab feet.",
      {
        length: 1.88,
        width: 1.08,
        base: "stone",
        basin: "stone",
        gauge: 0.055,
        skids: 2,
        hoops: 0,
        flare: 0.1,
        lip: false,
        fill: 0.95,
        valveSide: true,
        spout: 0.42,
      },
    ],
    [
      "Dry range",
      "Long weathered ribbed vessel with a low waterline.",
      {
        length: 4.1,
        skids: 5,
        hoops: 10,
        wear: 0.91,
        gloss: 0.02,
        metal: 0x824a35,
        trim: 0x4c443e,
        fill: 0.14,
        water: 0x708067,
        plumbing: false,
      },
    ],
  ],
});
