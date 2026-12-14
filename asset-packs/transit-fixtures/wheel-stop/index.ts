import { ferrule } from "../construction/fastener";
import {
  cement,
  choice,
  count,
  dial,
  finish,
  flag,
  m,
  markings,
  rubber,
  type Assignment,
} from "../construction/controls";
import { across, turn, up, type Survey } from "../construction/survey";
import { fixture } from "../construction/provider";
const schema = {
  length: m("Overall length", 1.85, 0.55, 3.2),
  depth: m("Base width", 0.23, 0.15, 0.44),
  height: m("Total height", 0.16, 0.09, 0.28),
  crown: dial("Crown / base", 0.46, 0.28, 0.82),
  shoe: m("Bottom pad", 0.024, 0.01, 0.04, 0.001),
  substrate: choice("Main stock", "rubber", "concrete", "steel"),
  tiles: count("Reflectors per face", 5, 0, 13),
  fill: dial("Reflector width / pitch", 0.51, 0.14, 0.9),
  cover: dial("Reflector face coverage", 0.72, 0.28, 0.9),
  reverse: flag("Rear reflectors"),
  anchors: count("Anchor count", 2, 1, 5),
  caps: flag("Contrasting end caps"),
  concrete: cement,
  rubber,
  ...finish,
  ...markings,
};
/** A trapezoidal curb that can be repeated at a parking datum. Individual
 * reflector centres follow the actual face slope, not a rectangular proxy. */
class WheelStop {
  /** @param w - Asset space drawing. @param p - Cross-section and hardware. */
  readonly draw = (w: Survey, p: Assignment<typeof schema>) => {
    const h = p.height - p.shoe,
      d = p.depth,
      t = d * p.crown,
      run = (d - t) / 2,
      slope = Math.atan2(run, h),
      x = p.length / 2,
      y = p.shoe + h / 2,
      edge = p.caps ? 0.03 : 0;
    w.piece("body.foot.bed", "rubber", [0, p.shoe / 2, 0], [p.length, p.shoe, d], { bevel: 0.009 });
    w.piece(
      "body.stop.core",
      p.substrate,
      [0, y, 0],
      [d, h, p.length - edge * 2],
      { rotation: across, crown: p.crown },
      "kerb",
    );
    if (p.caps)
      for (const side of [-1, 1])
        w.piece(
          `body.cap.${String(side + 1)}`,
          "stripe",
          [side * (x - edge / 2), y, 0],
          [d, h, edge],
          { rotation: across, crown: p.crown },
          "kerb",
        );
    const step = (p.length - edge * 2) / Math.max(p.tiles, 1);
    for (const sign of p.reverse ? [-1, 1] : [1])
      for (let i = 0; i < p.tiles; i++) {
        // Offset half the plate gauge along the true face normal (sin,cos)
        // to avoid both floating paint and polygon fighting on steep kerbs.
        const z = (d + t) / 4 + 0.002 * Math.cos(slope);
        if (w.close) {
          // Reveal a backing ridge around the reflector. Its gauge is
          // measured normal to the actual ramp, not along world Z.
          const land = sign > 0 ? "front" : "back";
          w.piece(
            `${land}.plate.${String(i)}`,
            "steel",
            [
              -x + edge + (i + 0.5) * step,
              y + 0.0005 * Math.sin(slope),
              sign * ((d + t) / 4 + 0.0005 * Math.cos(slope)),
            ],
            [
              step * Math.min(0.974, p.fill + 0.092),
              Math.min(0.98, p.cover + 0.08) * Math.hypot(run, h),
              0.003,
            ],
            { rotation: turn(0, -sign * slope), last: 0, bevel: 0.001 },
          );
        }
        w.piece(
          `${sign > 0 ? "front" : "back"}.reflector.${String(i)}`,
          "stripe",
          [-x + edge + (i + 0.5) * step, y + 0.002 * Math.sin(slope), sign * z],
          [step * p.fill, p.cover * Math.hypot(run, h), 0.004],
          { rotation: turn(0, -sign * slope), solid: false },
        );
      }
    const span = (p.length * 0.79) / p.anchors,
      diam = Math.min(0.056, 0.7 * t);
    for (let i = 0; i < p.anchors; i++) {
      const u = (i + 0.5 - p.anchors / 2) * span;
      w.piece(
        `anchors.washer.${String(i)}`,
        "steel",
        [u, p.height + 0.002, 0],
        [diam, diam, 0.005],
        { rotation: up, last: 1 },
        "pin",
      );
      w.piece(
        `anchors.bolt.${String(i)}`,
        "alloy",
        [u, p.height + 0.007, 0],
        [diam * 0.61, diam * 0.61, 0.008],
        { rotation: up, last: 0 },
        "pin",
      );
      if (w.close) ferrule(w, "anchors", i, [u, p.height + 0.0045, 0], diam, 0.0065, true);
      w.port("pad." + String(i), [u, 0, 0], "bearing");
    }
    w.port("face", [0, y, (d + t) / 4], "bumper", turn(0, -slope));
  };
}
export default fixture({
  id: "wheel-stop",
  name: "Parking wheel stop",
  category: "Parking",
  description: "Trapezoidal curb, replaceable reflectors and surveyed floor anchors.",
  kg: 38,
  sheet: new URL("./presets.jpg", import.meta.url).href,
  schema,
  draw: new WheelStop().draw,
  presets: [
    ["Rubber curb", "Segmented amber reflectors on both sides.", {}],
    [
      "Precast stop",
      "Wide pale block with two red rectangles.",
      {
        length: 2.4,
        depth: 0.36,
        height: 0.21,
        substrate: "concrete",
        crown: 0.69,
        caps: false,
        tiles: 2,
        fill: 0.32,
        stripe: 0xc74a34,
        wear: 0.58,
      },
    ],
    [
      "Short bay",
      "Compact single wheel chock.",
      {
        length: 0.64,
        depth: 0.19,
        height: 0.13,
        crown: 0.39,
        tiles: 3,
        reverse: false,
        stripe: 0xefeee7,
      },
    ],
    [
      "Depot steel",
      "Long bolted curb with cyan reflectors.",
      {
        length: 2.8,
        depth: 0.29,
        height: 0.18,
        substrate: "steel",
        anchors: 4,
        tiles: 9,
        stripe: 0x51d6dd,
        steel: 0x4a6478,
      },
    ],
  ],
});
