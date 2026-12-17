import { count, metres, scalar, stone, surface, tint, toggle, type Spec } from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { mix, turn, type V } from "../workshop/section";
import { register } from "../workshop/provider";

const controls = {
  cabins: count("Cabin stations", 14, 12, 16),
  radius: metres("Orbit radius", 16, 12.5, 22.5, 0.1),
  spread: scalar("A-frame foot offset / radius", 0.62, 0.52, 0.78),
  gauge: metres("Hub to rim face", 1.72, 1.6, 2.25),
  web: metres("Rim lattice depth", 0.75, 0.48, 1.18),
  tube: metres("Rim tube radius", 0.103, 0.078, 0.138, 0.001),
  laced: toggle("Crossed spoke stays"),
  tie: toggle("Frame ties"),
  width: metres("Cabin outside diameter", 2.14, 1.94, 2.32),
  height: metres("Cabin roof above floor", 2.19, 2.05, 2.34),
  drop: metres("Axle to roof", 0.52, 0.42, 0.65),
  deck: metres("Boarding height", 0.42, 0.28, 0.55),
  sill: metres("Window sill above floor", 0.51, 0.42, 0.78),
  mullions: count("Window divisions", 8, 6, 10),
  seatBack: toggle("Raised bench backs"),
  ...surface,
  metal: tint("Frame enamel", 0xe5e8e1),
  trim: tint("Anodized fittings", 0x596774),
  paint: tint("Cabin livery", 0xa73935),
  glass: tint("Smoked glazing", 0x8bb7c2),
  pad: tint("Seat upholstery", 0x364859),
  stone,
};
type Plan = Spec<typeof controls>;

/** XY orbit, +Z platform edge. Index zero is at boarding, including for an
 * odd count. The cabin chassis extends below the actual passenger floor. */
function layout(p: Plan) {
  const y = p.radius + p.deck + p.height + p.drop;
  const hub: V = [0, y, 0];
  const point = (i: number, z = 0, inset = 0): V => {
    const a = (turn * i) / p.cabins;
    return [(p.radius - inset) * Math.sin(a), y - (p.radius - inset) * Math.cos(a), z];
  };
  return { hub, point, y };
}

/** @param f - Native fixture graph. @param p - Editable radial layout.
 * The A-frames straddle both rotor planes, not the moving seats. Each tie is
 * taken from the same two tapered-leg centrelines, even when span changes. */
function trestles(f: Fixture, p: Plan) {
  const { y } = layout(p);
  const end = p.gauge + 0.84;
  f.bar("frame.axle", "axle", "trim", [0, y, -end], [0, y, end], 0.37);
  for (const sign of [-1, 1]) {
    const k = "frame." + String(sign);
    const joint: V = [0, y, sign * end];
    const toe = (side: number): V => [side * p.radius * p.spread, 0.39, sign * (end + 0.83)];
    for (const side of [-1, 1]) {
      const [x, , z] = toe(side), root = k + ".side." + String(side);
      f.foot(root, [x, 0, z]);
      f.box(root + ".plinth", "footing", "stone", [x, 0.19, z], [1.61, 0.38, 1.32], { taper: 0.87 });
      f.box(root + ".shoe", "support", "trim", [x, 0.44, z], [1.1, 0.16, 0.98]);
      f.bar(root + ".leg", "post", "metal", toe(side), joint, 0.39, { taper: 0.73 });
      for (const ox of [-0.45, 0.45]) {
        for (const oz of [-0.39, 0.39]) {
          f.bar(root + ".bolt." + String(Math.sign(ox)) + "." + String(Math.sign(oz)),
            "bolt", "metal", [x + ox, 0.48, z + oz], [x + ox, 0.59, z + oz], 0.045, { last: 0 });
        }
      }
      for (const i of [1, 2, 3]) {
        const t = i / 4;
        f.bar(root + ".splice." + String(i), "collar", "trim",
          mix(toe(side), joint, t - 0.003), mix(toe(side), joint, t + 0.003),
          0.416 - 0.105 * t, { last: 1 });
      }
    }
    if (p.tie) {
      const left = mix(toe(-1), joint, 0.38), right = mix(toe(1), joint, 0.38);
      f.bar(k + ".tie", "beam", "metal", left, right, 0.144);
      for (const side of [-1, 1])
        f.bar(k + ".knee." + String(side), "brace", "metal",
          mix(left, right, 0.5), mix(toe(side), joint, 0.62), 0.104, { last: 1 });
    }
    f.bar(k + ".housing", "hub", "metal",
      [0, y, sign * (end - 0.39)], [0, y, sign * (end + 0.36)], 0.66);
    f.bar(k + ".cover", "cap", "paint",
      [0, y, sign * (end + 0.33)], [0, y, sign * (end + 0.52)], 0.45, { taper: 0.78, last: 1 });
    f.bar("rotor." + String(sign) + ".drum", "hub", "trim",
      [0, y, sign * (p.gauge - 0.19)], [0, y, sign * (p.gauge + 0.19)], 1.04, { solid: false });
  }
}

/** @param f - Native fixture graph. @param p - Cabin and finish selections.
 * @param i - Permanent station index. @param pin - Suspension pivot.
 * The glazing and sills are concentric; radial posts pass slightly through
 * the common cap and seat base so even the coarser rings keep contact. */
function cabin(f: Fixture, p: Plan, i: number, pin: V) {
  const [x, y] = pin, key = "car" + String(i) + ".";
  const roof = y - p.drop, floor = roof - p.height, sill = floor + p.sill, r = p.width / 2;
  const moving = { solid: false };
  f.bar(key + "lower", "gondola", "paint", [x, floor - 0.15, 0], [x, sill, 0],
    0.83 * r, { taper: 1 / 0.83, ...moving });
  f.bar(key + "glass", "window", "glass", [x, sill - 0.012, 0], [x, roof - 0.14, 0], r * 0.98, moving);
  f.bar(key + "crown", "roof", "paint", [x, roof - 0.16, 0], [x, roof, 0], r * 1.035,
    { taper: 0.86, ...moving });
  for (const sign of [-1, 1]) {
    const k = key + String(sign);
    f.bar(k + ".fork", "hanger", "trim", pin, [x + sign * 0.55 * r, roof - 0.06, 0], 0.076, moving);
    f.box(k + ".bench", "seat", "pad", [x + sign * r * 0.58, sill + 0.025, 0],
      [0.34, 0.074, 0.96], { last: 1 });
    if (p.seatBack)
      f.box(k + ".back", "back", "pad", [x + sign * r * 0.71, sill + 0.2, 0],
        [0.086, 0.4, 0.92], { last: 0 });
    // Pair of forward boarding-door edges; no fake door interaction.
    f.box(k + ".jamb", "frame", "trim", [x + sign * 0.4 * r, (roof + sill - 0.16) / 2, 0.9 * r],
      [0.049, roof - sill - 0.10, 0.06], { last: 1 });
  }
  for (let m = 1; m < p.mullions; m++) {
    const a = turn * m / p.mullions;
    const u = x + 0.978 * r * Math.sin(a), v = 0.978 * r * Math.cos(a);
    f.bar(key + "post." + String(m), "post", "trim",
      [u, sill - 0.022, v], [u, roof - 0.12, v], 0.02, { last: 0 });
  }
  f.box(key + "handle", "joint", "trim", [x + 0.36 * r, floor + 1.05, 0.94 * r],
    [0.12, 0.27, 0.065], { last: 0 });
}

class ObservationWheel {
  readonly controls = controls;

  /** @param p - Same indexing and pivots as compose. Use two transforms
   * per gondola, in order: undo tilt about its own axle, then orbit that
   * axle. Applying only the rim transform would turn passengers upside down. */
  preview(p: Plan) {
    const { hub, point } = layout(p);
    const hinge = (root: string, pivot: V, radians: number) => ({
      root: "group." + root, kind: "hinge" as const, axis: [0, 0, 1] as const, pivot, radians,
    });
    const motions = [hinge("rotor", hub, turn)];
    for (let i = 0; i < p.cabins; i++) {
      const group = "car" + String(i);
      motions.push(hinge(group, point(i), -turn), hinge(group, hub, turn));
    }
    return {
      joints: [{
        id: "rotation", label: "Wheel revolution", initial: 0, durationTicks: 1440,
        stops: [
          { id: "platform", label: "Boarding", value: 0 },
          { id: "rise", label: "Ascending", value: 0.25 },
          { id: "crest", label: "Summit", value: 0.5 },
          { id: "return", label: "Full turn", value: 1 },
        ],
        motions,
      }],
    };
  }

  /** @param f - Role-preserving geometry. @param p - Independent shape inputs.
   * Two half chords maintain the round outline even at Far. Each braced W
   * connects actual inner nodes to the same outer chord junction, never to
   * a point on a notional circle missing the polygonal beam. */
  compose(f: Fixture, p: Plan) {
    const { hub, point } = layout(p);
    f.datum("hub", hub);
    f.datum("boarding", [0, p.deck, p.width * 0.52 + 0.04]);
    trestles(f, p);
    for (let i = 0; i < p.cabins; i++) {
      const root = "rotor.station." + String(i);
      f.bar(root + ".pin", "axle", "trim", point(i, -p.gauge - 0.11), point(i, p.gauge + 0.11),
        0.099, { solid: false });
      for (const sign of [-1, 1]) {
        const k = root + "." + String(sign), z = sign * p.gauge;
        const start = point(i, z), middle = point(i + 0.5, z), end = point(i + 1, z);
        const a = point(i, z, p.web), b = point(i + 1, z, p.web);
        const moving = { solid: false };
        f.bar(k + ".hub", "collar", "paint", point(i, z - 0.145), point(i, z + 0.145), 0.146, moving);
        f.bar(k + ".rimA", "rim", "metal", start, middle, p.tube, moving);
        f.bar(k + ".rimB", "rim", "metal", middle, end, p.tube, moving);
        f.bar(k + ".spoke", "spoke", "metal", [0, hub[1], z], start, 0.089, moving);
        f.bar(k + ".chord", "rim", "metal", a, b, [0.075, 0.075], { last: 1 });
        f.bar(k + ".webA", "brace", "metal", a, middle, [0.049, 0.049], { last: 1 });
        f.bar(k + ".webB", "brace", "metal", middle, b, [0.049, 0.049], { last: 1 });
        if (p.laced)
          f.bar(k + ".stay", "cable", "trim", mix([0, hub[1], z], start, 0.04), b,
            0.02, { last: 0 });
      }
      cabin(f, p, i, point(i));
    }
  }
}

export default register(new ObservationWheel(), {
  id: "observation-wheel",
  name: "Observation wheel",
  category: "Amusement rides",
  kg: 24000,
  description: "Twin-truss landmark with individually suspended panoramic cabins, fixed trestles and a level-cabin revolution control.",
  examples: [
    ["City garden", "Compact municipal ride among tall trees.", {}],
    ["Pier skyline", "Wide white truss, dark glass and deep blue pods.",
      { cabins: 16, radius: 21, gauge: 2.1, spread: 0.7, web: 1.05, width: 2.32,
        paint: 0x23558a, glass: 0x648697, sill: 0.44, drop: 0.58, mullions: 10 }],
    ["Orchard", "Short-radius frame with a slimmer, open spoke pattern.",
      { cabins: 12, radius: 12.5, spread: 0.55, laced: false, tie: false, width: 1.98,
        mullions: 6, metal: 0xe2dbc7, paint: 0x1d675c, web: 0.55, wear: 0.23 }],
    ["Promenade", "Tall high-sill cars on a narrow base.",
      { cabins: 15, radius: 18.2, height: 2.33, sill: 0.71, drop: 0.64, spread: 0.53,
        metal: 0x526878, paint: 0xc38b3f, seatBack: false, web: 0.92 }],
  ],
});
