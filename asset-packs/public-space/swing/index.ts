import {
  count,
  metres,
  scalar,
  stock,
  surface,
  timber,
  tint,
  toggle,
  type Spec,
} from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import type { V } from "../workshop/section";
import { register } from "../workshop/provider";
const controls = {
  seats: count("Seats on beam", 2, 1, 4),
  width: metres("Seat width", 0.56, 0.38, 1.34),
  depth: metres("Seat depth", 0.34, 0.22, 0.64),
  gap: metres("Clear horizontal gap", 0.57, 0.35, 1),
  clearance: metres("Rest height to seat top", 0.53, 0.34, 0.77),
  height: metres("Axle height", 2.55, 1.95, 3.6),
  spread: metres("A-frame half span", 1, 0.7, 1.65),
  girth: metres("Stock radius", 0.067, 0.035, 0.11, 0.001),
  wire: metres("Suspender radius", 0.012, 0.008, 0.027, 0.001),
  swing: scalar("Rest pose offset", 0, -35, 35, 1, "°", "Pose"),
  stagger: toggle("Reverse alternate seats", false),
  planks: count("Seat slats", 4, 1, 7),
  back: metres("Back height", 0, 0, 0.58),
  brace: toggle("Low end ties"),
  round: toggle("Round frame stock"),
  frame: stock("Frame material", "metal", "timber"),
  seatStock: stock("Seat material", "pad", "timber", "metal"),
  pad: tint("Seat rubber", 0xc94d2c),
  timber,
  ...surface,
};
/** Static A-frame. The independent pendulum coordinate moves each hanger,
 * rail and seat datum but does not claim a live joint or a rider clearance. */
class SwingBuilder {
  readonly controls = controls;
  /** @param p - Independent seat assemblies and the authored starting offsets.
   * A live seat is suspended as one rigid cradle. The local hanger branches
   * preserve their exact lengths, unlike re-running the horizontal rest-pose
   * generator at another angle. The bearing sleeves remain fixed on the axle. */
  preview(p: Spec<typeof controls>) {
    return {
      joints: Array.from({ length: p.seats }, (_, i) => {
        const key = "seat" + String(i),
          angle = p.swing * (i % 2 && p.stagger ? -1 : 1);
        const initial = (angle + 35) / 70;
        const stops = [
          { id: "rear", label: "Rear", value: 0 },
          { id: "rest", label: "Vertical", value: 0.5 },
          { id: "front", label: "Forward", value: 1 },
        ];
        if (!stops.some((stop) => stop.value === initial))
          stops.push({ id: "start", label: "Initial tilt", value: initial });
        return {
          id: "swing",
          path: [key],
          label: "Swing " + String(i + 1),
          initial,
          durationTicks: 84,
          fixed: [key + ".-1.sleeve", key + ".1.sleeve"],
          stops: stops.sort((a, b) => a.value - b.value),
          motions: [
            {
              root: "group." + key,
              kind: "hinge" as const,
              axis: [1, 0, 0] as const,
              pivot: [0, p.height, 0] as const,
              radians: (-70 * Math.PI) / 180,
            },
          ],
        };
      }),
    };
  }

  /** @param f - Fixture plan. @param p - Authored frame and rest pose. */
  compose(f: Fixture, p: Spec<typeof controls>) {
    const pitch = p.width + p.gap,
      x = (p.seats * pitch + p.gap) / 2,
      h = p.height,
      r = p.girth;
    const section = p.round ? r : ([r, r] as const);
    f.bar("frame.axle", "beam", p.frame, [-x - r * 2, h, 0], [x + r * 2, h, 0], section);
    for (const side of [-1, 1]) {
      const k = "end" + String(side),
        a = x * side;
      for (const j of [-1, 1]) {
        const b = j * p.spread,
          foot: V = [a, 0, b],
          key = k + ".leg." + String(j);
        f.foot(key, foot);
        f.bar(key, "post", p.frame, [a, 0.08, b], [a, h, 0], section);
        f.box(key + ".shoe", "footing", "metal", [a, 0.077, b], [2.38 * r, 0.154, 2.68 * r]);
      }
      if (p.brace)
        f.bar(
          k + ".tie",
          "brace",
          p.frame,
          [a, 0.4 * h, -0.6 * p.spread],
          [a, 0.4 * h, 0.6 * p.spread],
          0.57 * r,
        );
      f.bar(k + ".boss", "bolt", "trim", [a - r * 1.2, h, 0], [a + r * 1.2, h, 0], 1.25 * r, {
        last: 1,
      });
    }
    for (let i = 0; i < p.seats; i++) {
      const k = "seat" + String(i),
        a = pitch * (i - (p.seats - 1) / 2);
      const angle = ((p.swing * Math.PI) / 180) * (i % 2 && p.stagger ? -1 : 1),
        l = h - p.clearance,
        y = h - l * Math.cos(angle),
        z = l * Math.sin(angle);
      f.datum(k, [a, y, z]);
      // Parallel hangers retain the seat's horizontal orientation. The front
      // and rear branches meet inside a continuous transverse seat support.
      for (const sign of [-1, 1]) {
        const x = a + sign * (p.width / 2 - 0.04),
          id = k + "." + String(sign);
        f.bar(id + ".sleeve", "hanger", "trim", [x - 0.041, h, 0], [x + 0.041, h, 0], r * 1.21);
        const split: V = [x, y + 0.22 * (h - y), 0.78 * z];
        f.bar(id + ".rope", "cable", "metal", [x, h, 0], split, p.wire, { solid: false });
        for (const edge of [-1, 1]) {
          f.bar(
            id + ".leg." + String(edge),
            "cable",
            "metal",
            split,
            [x, y, z + edge * p.depth * 0.415],
            p.wire * 0.82,
            { solid: false },
          );
        }
        f.box(id + ".rail", "support", "metal", [x, y - 0.061, z], [0.046, 0.042, p.depth]);
        if (p.back)
          f.box(
            id + ".stay",
            "support",
            "metal",
            [x, y + p.back * 0.5 - 0.04, z - p.depth / 2],
            [0.038, p.back + 0.08, 0.046],
          );
      }
      const pitchZ = p.depth / p.planks;
      for (let j = 0; j < p.planks; j++)
        f.box(
          k + ".slat." + String(j),
          "seat",
          p.seatStock,
          [a, y - 0.02, z - p.depth / 2 + pitchZ * (j + 0.5)],
          [p.width, 0.04, pitchZ * 0.93],
        );
      if (p.back)
        f.box(
          k + ".back",
          "back",
          p.seatStock,
          [a, y + p.back * 0.68, z - p.depth / 2 + 0.039],
          [p.width, p.back * 0.64, 0.042],
        );
    }
  }
}
export default register(new SwingBuilder(), {
  id: "swing",
  name: "Suspended swing",
  category: "Play structures",
  kg: 125,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "An A-frame with one to four slatted seats, separate hangers, optional back rails and an editable static pose.",
  examples: [
    ["Courtyard", "Paired rubber seats on tubular stock.", {}],
    [
      "Porch",
      "Single wide slatted seat on timber framing.",
      {
        seats: 1,
        width: 1.32,
        depth: 0.58,
        height: 2.32,
        frame: "timber",
        seatStock: "timber",
        back: 0.51,
        planks: 6,
        round: false,
        swing: 8,
        wire: 0.018,
      },
    ],
    [
      "Alternating",
      "Offset three seats on blue framing.",
      {
        seats: 3,
        stagger: true,
        swing: 23,
        metal: 0x376cad,
        trim: 0xf2c338,
        pad: 0x3eac95,
        planks: 1,
        height: 2.85,
      },
    ],
    [
      "Old school",
      "Worn wood, ochre paint and a narrow seat.",
      {
        seats: 1,
        width: 0.43,
        frame: "timber",
        seatStock: "metal",
        wear: 0.88,
        timber: 0x87785a,
        metal: 0xc28738,
        planks: 2,
        height: 2.15,
        spread: 0.78,
      },
    ],
  ],
});
