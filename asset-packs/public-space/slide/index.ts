import { count, metres, surface, timber, tint, toggle, type Spec } from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { register } from "../workshop/provider";

const controls = {
  width: metres("Inside chute width", 0.52, 0.4, 0.78),
  deck: metres("Landing height", 0.91, 0.56, 1.26),
  run: metres("Chute run including exit", 1.84, 1.36, 2.45),
  ladder: metres("Ladder projection", 0.49, 0.3, 0.71),
  rungs: count("Ladder rungs", 4, 3, 6),
  rail: metres("Entry guard height", 0.53, 0.42, 0.73),
  timberDeck: toggle("Timber landing"),
  paint: tint("Rail paint", 0x557268),
  timber,
  ...surface,
};

/** Entry toward +Z, exit toward -Z. Round-section side rolls follow the
 * same connected profile as the bent sheet; legs bear on four datums. */
class SlideBuilder {
  readonly controls = controls;
  compose(f: Fixture, p: Spec<typeof controls>) {
    const w = p.width,
      h = p.deck,
      landing = 0.44,
      zRear = (p.run + p.ladder + landing) / 2,
      zLip = zRear - p.ladder - landing,
      x = w / 2 + 0.047,
      board = 0.033,
      railY = h + p.rail;
    f.box(
      "landing.deck",
      "deck",
      p.timberDeck ? "timber" : "metal",
      [0, h - board / 2, zLip + landing / 2],
      [2 * x, board, landing],
    );
    const profile = [
      [0, h - 0.006],
      [0.16, h - 0.035],
      [0.38, h * 0.74],
      [0.68, h * 0.34],
      [0.82, h * 0.2],
      [0.91, h * 0.17],
      [1, h * 0.17],
    ] as const;
    for (let i = 1; i < profile.length; i++) {
      const [a, y] = profile[i - 1]!,
        [b, t] = profile[i]!,
        za = zLip - a * p.run,
        zb = zLip - b * p.run;
      // Along -Z, the rectangular extrusion's local X is sheet thickness,
      // local Z is span across the chute. Slightly overlap inside bends.
      f.bar(
        "chute.panel" + i,
        "board",
        "trim",
        [0, y - 0.012, za + 0.004],
        [0, t - 0.012, zb - 0.004],
        [0.016, w / 2],
      );
      for (const sign of [-1, 1]) {
        const xx = sign * (w / 2 + 0.006);
        f.bar(
          "side" + sign + ".lip" + i,
          "rim",
          "metal",
          [xx, y + 0.019, za + 0.004],
          [xx, t + 0.019, zb - 0.004],
          0.028,
        );
      }
    }
    for (const s of [-1, 1]) {
      const group = "frame" + s,
        xx = s * x,
        inner = zLip + 0.07,
        rear = zLip + landing - 0.055,
        exit = zLip - p.run * 0.85;
      f.foot(group + ".ladder", [xx, 0, zRear]);
      f.foot(group + ".foot", [xx, 0, inner]);
      f.foot(group + ".toe", [s * w * 0.42, 0, exit]);
      f.bar(group + ".upright", "post", "metal", [xx, 0, inner], [xx, railY, inner], 0.029);
      f.bar(group + ".ladder", "post", "metal", [xx, 0, zRear], [xx, h, rear], 0.026);
      f.bar(group + ".stanchion", "post", "paint", [xx, h, rear], [xx, railY, rear], 0.025);
      f.bar(group + ".guard", "handrail", "paint", [xx, railY, inner], [xx, railY, rear], 0.028);
      f.bar(group + ".waist", "brace", "paint", [xx, h + 0.2, inner], [xx, h + 0.2, rear], 0.016, {
        last: 1,
      });
      f.bar(
        group + ".exit",
        "support",
        "metal",
        [s * w * 0.42, 0, exit],
        [s * w * 0.42, h * 0.184 - 0.015, exit],
        0.027,
      );
      f.bar(
        group + ".stay",
        "brace",
        "metal",
        [xx, 0.13, inner],
        [xx, h * 0.7, zRear + (rear - zRear) * 0.7],
        0.018,
        { last: 1 },
      );
    }
    for (let i = 1; i <= p.rungs; i++) {
      const t = i / (p.rungs + 1),
        y = t * h,
        z = zRear + t * (zLip + landing - 0.055 - zRear);
      f.bar("ascent.rung" + i, "rung", "metal", [-x, y, z], [x, y, z], 0.024);
    }
    f.datum("entry", [0, h, zLip + landing / 2]);
    f.datum("exit", [0, h * 0.17, zLip - p.run]);
  }
}
export default register(new SlideBuilder(), {
  id: "play-slide",
  name: "Courtyard slide",
  category: "Play structures",
  kg: 96,
  description:
    "A fixed low slide with a bent runout, two standing entry rails, ladder, landing and raised exit.",
  examples: [
    ["Low steel slide", "Compact ladder and zinc sliding surface.", {}],
    [
      "Nursery slide",
      "Lower, wider chute and short steps.",
      { width: 0.68, deck: 0.62, run: 1.47, ladder: 0.36, rungs: 3, rail: 0.45 },
    ],
    [
      "Long runout",
      "Higher landing with an extended brake section.",
      { width: 0.6, deck: 1.18, run: 2.38, ladder: 0.61, rungs: 6, timberDeck: false },
    ],
  ],
});
