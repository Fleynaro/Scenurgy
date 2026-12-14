import type { Axle } from "../layout";
import type { Paint, Truck, V } from "../mesh";
import { wheels } from "./wheels";

/** @param t - Admitted dimensions. @returns Half-spacing of the main rails
 * in metres. The 32% maximum leaves a corridor inboard of the inner twins. */
export const railX = (t: Truck) => (t.d.width * t.p.frameWidth) / 200;

/** @param t - Construction plan. @returns Bottom of both rail webs in metres.
 * A 320 mm channel clears the swept volume under a semi's gooseneck. Preserve
 * space for axle gear when the small-wheel chassis leaves less vertical room. */
export function railBottom(t: Truck): number {
  const d = t.d;
  return d.deck - (t.p.frameDepth / 100) * Math.min(0.32, 0.56 * d.radius, d.deck - d.clearance);
}

/** @param t - Unit-level plan. @returns Nothing. Span the actual unit, stopping
 * 150 mm short of the cab's nose for its bumper and apron. The aft bulkhead
 * carries the hitch, leaving no open channel projecting through the tail. */
function ladder(t: Truck): void {
  const { p, d } = t;
  const x = railX(t),
    bottom = railBottom(t),
    depth = d.deck - bottom;
  const front = d.index ? -0.04 : -0.15,
    rear = -d.length + 0.04;
  const length = front - rear,
    mid = (front + rear) / 2;
  const y = bottom + depth / 2;
  const breadth = Math.min(0.104, d.width * 0.04);
  for (const s of [-1, 1]) {
    const at: V = [s * x, y, mid];
    t.add(
      s < 0 ? "chassis.leftRail" : "chassis.rightRail",
      "FrameRail",
      at,
      ["frame", "gunmetal"],
      (m) => {
        if (m.level) {
          m.box("frame", at, [breadth, depth, length]);
          return;
        }
        // A recessed web and two flanges form a rolled I section. Keep the
        // web between them so a grazing view has no coincident side faces.
        const flange = depth * 0.094;
        m.box("frame", at, [0.32 * breadth, depth - 2 * flange, length]);
        for (const sign of [-1, 1])
          m.box(
            "frame",
            [s * x, y + (sign * (depth - flange)) / 2, mid],
            [breadth, flange, length],
          );
        // Paired rivets mark each crossmember's shear connection. These tiny
        // integrally modelled heads share the side rail's fabrication slot.
        for (let i = 1; i <= p.crossmembers; i++) {
          const z = front - (length * i) / (p.crossmembers + 1);
          for (const dy of [-0.21, 0.21])
            m.rod(
              "gunmetal",
              [s * (x + 0.12 * breadth), y + dy * depth, z],
              [s * (x + 0.25 * breadth), y + dy * depth, z],
              0.011,
              6,
              false,
            );
        }
      },
    );
  }
  for (let i = 0; i <= p.crossmembers + 1; i++) {
    const end = i === 0 || i > p.crossmembers;
    const z = front - (i / (p.crossmembers + 1)) * length;
    const key = i === 0 ? "nose" : end ? "tail" : "cross" + String(i);
    // End plates span both rail ends. Intermediate members seat only in
    // the web, leaving a useful service channel above the transmission.
    t.box(
      "chassis." + key,
      "Crossmember",
      "frame",
      [0, y, z],
      [end ? 2 * x + breadth : 2 * x, depth * (end ? 0.99 : 0.72), end ? 0.08 : 0.06],
      end ? 2 : 1,
    );
  }
}

/** @param t - Parent unit. @param key - Stable axle identifier.
 * @param a - Axle coordinates. @param side - Rail sign. @param y - Axle height.
 * @returns Nothing. All spring types bridge the same rail and shaft interfaces.
 * Paired hangers stay inside one axle pitch even in a compact wheel group. */
function suspension(t: Truck, key: string, a: Axle, side: number, y: number): void {
  const { d, p } = t;
  const x = side * railX(t),
    top = railBottom(t) + 0.023;
  // Mount inside the channel flange. The longitudinal span is smaller than
  // the available radius on either side, including directly below the cab.
  const span = 0.77 * d.radius;
  const id = key + (side < 0 ? ".leftSpring" : ".rightSpring");
  const at: V = [x, y, a.z];
  if (p.suspension === "air") {
    const bag = a.z - 0.58 * span;
    const base = y + 0.056;
    t.add(
      id,
      "SuspensionArm",
      at,
      ["frame", "gear"],
      (m) => {
        m.beam("gear", [x, y, bag - 0.09], [x, y, a.z + span], 0.09, 0.102);
        m.beam("frame", [x, y, a.z + span], [x, top, a.z + span], 0.088, 0.12);
      },
      1,
    );
    t.add(
      id + ".bellows",
      "AirSpring",
      [x, (base + top) / 2, bag],
      ["rubber", "steel"],
      (m) => {
        // Leave a small bright waist band on the rubber double-convolution bag.
        const r = Math.min(0.112, span * 0.37, d.width * 0.052);
        m.rod("rubber", [x, base, bag], [x, top, bag], r, m.level ? 6 : 10);
        if (!m.level) {
          const mid = (base + top) / 2;
          m.rod("steel", [x, mid - 0.012, bag], [x, mid + 0.012, bag], r + 0.004, 10, false);
        }
      },
      1,
    );
  } else {
    const leaf = p.suspension === "leaf";
    t.add(
      id,
      leaf ? "LeafSpring" : "WalkingBeam",
      at,
      ["gear", "frame"],
      (m) => {
        // A stack of shorter leaves shares the same shallow parabolic camber.
        // For an equalizer, fold the two straight arms around a raised rocker.
        const layers = leaf && !m.level ? 3 : 1;
        for (let layer = 0; layer < layers; layer++) {
          const reach = 1 - 0.21 * layer;
          const sample = (f: number): V => [
            x,
            leaf ? y + 0.048 + f * f * 0.097 - 0.019 * layer : y + 0.14 * (1 - Math.abs(f)),
            a.z + span * f,
          ];
          const pieces = leaf && !m.level ? 4 : 2;
          for (let i = 0; i < pieces; i++)
            m.beam(
              "gear",
              sample(reach * ((2 * i) / pieces - 1)),
              sample(reach * ((2 * (i + 1)) / pieces - 1)),
              0.076,
              leaf ? 0.018 : 0.092,
            );
        }
        for (const sign of [-1, 1]) {
          const z = a.z + sign * span;
          m.beam("frame", [x, leaf ? y + 0.145 : y, z], [x, top, z], 0.09, 0.08);
        }
      },
      1,
    );
  }
  const foot: V = [x - side * 0.06, y, a.z];
  const eye: V = [x, top, a.z + 0.51 * span];
  t.add(
    id + ".damper",
    "ShockAbsorber",
    foot,
    ["steel", "gunmetal"],
    (m) => {
      // One telescoping rod. The lower sleeve covers 60% of the travel.
      const joint: V = [
        0.4 * foot[0] + 0.6 * eye[0],
        0.4 * y + 0.6 * top,
        0.4 * a.z + 0.6 * eye[2],
      ];
      m.rod("gunmetal", foot, joint, 0.038, 8);
      m.rod("steel", joint, eye, 0.018, 6, false);
    },
    0,
  );
}

/** @param t - Unit geometry. @param key - Axle key. @param a - Current axle.
 * @param from - Transmission output or previous driven axle.
 * @returns Centre of this differential. The next driven axle takes the shaft
 * from here even if an intervening axle is an undriven lift axle. */
function driveline(t: Truck, key: string, a: Axle, from: V): V {
  const y = t.d.radius + a.lift;
  const at: V = [0, y, a.z];
  // Limit the reduction case by the inboard gap between the two springs.
  const r = Math.min(0.4 * t.d.radius, railX(t) * 0.68);
  const id = key + ".diff";
  t.add(
    id,
    "Differential",
    at,
    ["gear", "gunmetal"],
    (m) => {
      m.rod("gear", [0, y, a.z - r * 0.77], [0, y, a.z + r * 0.57], r, m.level ? 8 : 12);
      if (!m.level) m.rod("gunmetal", [0, y, a.z - r * 0.95], [0, y, a.z - r * 0.74], r * 0.78, 10);
    },
    1,
  );
  if (t.p.diffGuard)
    t.box(
      id + ".guard",
      "DifferentialGuard",
      "steel",
      [0, y - r, a.z],
      [2.06 * r, 0.035, 1.85 * r],
      1,
    );
  // Skip a zero-length extension if the gearbox already sits at a driven
  // steer axle. The joint remains owned by the differential sleeve.
  if (t.p.driveshaft && Math.abs(from[2] - a.z) > 0.07) {
    t.add(
      id + ".shaft",
      "PropellerShaft",
      at,
      ["gunmetal"],
      (m) => {
        m.rod("gunmetal", from, at, 0.047, m.level ? 6 : 8, false);
      },
      1,
    );
  }
  return at;
}

/** @param t - Unit. @param id - Stable axle-side address.
 * @param axle - Axle position and wheel count. @param side - Signed X.
 * @returns Nothing. Construct a circular shell exceeding the tyre by 40 mm,
 * plus a 24 mm outward lip. The 160 mm inter-axle allowance fits two lips.
 * A visor covers only the crown. The cab supplies its own steering wings. */
function wing(t: Truck, id: string, axle: Axle, side: number): void {
  const { p, d } = t;
  const y = d.radius + axle.lift;
  const x = d.width / 2 - 0.004;
  const inner =
    d.width / 2 - p.trackInset / 1000 - (axle.dual ? 2 * d.tyreWidth + 0.02 : d.tyreWidth) - 0.024;
  const mid = (side * (x + inner)) / 2;
  const r = d.radius + 0.044;
  if (p.mudguards !== "none") {
    const paint: Paint = (
      { black: "plastic", painted: "cab", metal: "steel", contrast: "accent" } as const
    )[p.mudguardFinish];
    const half = p.mudguards === "arch" ? Math.PI / 2 : 0.96;
    t.add(id, "Mudguard", [mid, y + r, axle.z], [paint, "gunmetal"], (m) => {
      const steps = m.level === 0 ? 16 : m.level === 1 ? 10 : 6;
      // A course follows the crown, a second one turns down at the outside.
      // Front-facing normals are corrected for the reflected axle side.
      const at = (x: number, a: number, radius: number): V => [
        side * x,
        y + radius * Math.cos(a),
        axle.z + radius * Math.sin(a),
      ];
      for (let i = 0; i < steps; i++) {
        const a = half * ((2 * i) / steps - 1),
          b = half * ((2 * (i + 1)) / steps - 1);
        const normal: V = [0, Math.cos((a + b) / 2), Math.sin((a + b) / 2)];
        m.face(
          paint,
          normal,
          at(inner, a, r + 0.024),
          at(inner, b, r + 0.024),
          at(x, b, r + 0.024),
          at(x, a, r + 0.024),
        );
        m.face(
          paint,
          [side, 0, 0],
          at(x, a, r - 0.012),
          at(x, b, r - 0.012),
          at(x, b, r + 0.024),
          at(x, a, r + 0.024),
        );
        if (!m.level)
          m.face(
            "gunmetal",
            [0, -normal[1], -normal[2]],
            at(inner, a, r),
            at(inner, b, r),
            at(x, b, r),
            at(x, a, r),
          );
      }
      for (const s of [-1, 1]) {
        const z = axle.z + s * r * 0.37;
        const h = y + Math.sqrt(1 - 0.37 * 0.37) * r;
        m.rod(
          "gunmetal",
          [side * railX(t), railBottom(t) + 0.04, z],
          [side * (inner + 0.03), h + 0.014, z],
          0.017,
          6,
          false,
        );
      }
    });
  }
  // Only the trailing wheel of each close group needs a flap. Leave the
  // lower edge clear of the road, including under a suspended lift axle.
  if (p.mudflaps && !d.axles.some((a) => a.z < axle.z && axle.z - a.z < 2 * d.radius + 0.46)) {
    const z = axle.z - r - 0.012;
    const base = 0.34 * d.radius + axle.lift;
    const top = y + 0.045;
    const flap = id + "Flap";
    t.box(flap, "Mudflap", "rubber", [mid, (base + top) / 2, z], [x - inner, top - base, 0.022], 1);
    if (p.flapStripe)
      t.box(
        flap + ".stripe",
        "Reflector",
        "white",
        [mid, base + 0.046, z - 0.013],
        [0.87 * (x - inner), 0.029, 0.006],
        1,
      );
  }
}

/** @param t - One primary vehicle or trailer. @returns Nothing. The ordering
 * is supplied by the layout. No branch depends on a preset or a fixed count. */
export function runningGear(t: Truck): void {
  const { d, p } = t;
  ladder(t);
  let from: V = [0, d.radius + 0.12, -0.34];
  if (!d.index && p.driveshaft) {
    // The output sits 340 mm behind the front datum, between the bumper and
    // first axle. A cast case and cross saddle close the front of the shaft
    // and visibly connect it to both longitudinal rails.
    const x = railX(t),
      top = railBottom(t) + 0.026,
      bottom = from[1] - 0.106;
    const at: V = [0, (top + bottom) / 2, from[2]];
    t.add(
      "chassis.gearbox",
      "Transmission",
      at,
      ["frame", "gear", "gunmetal"],
      (m) => {
        m.box("frame", [0, top - 0.021, at[2]], [2 * x, 0.068, 0.21]);
        m.box("gear", at, [Math.min(1.52 * x, 0.54), top - bottom, 0.26]);
        m.rod(
          "gunmetal",
          [0, from[1], at[2] - 0.113],
          [0, from[1], at[2] - 0.163],
          0.095,
          m.level ? 8 : 12,
        );
      },
      1,
    );
  }
  d.axles.forEach((a, i) => {
    const key = "chassis.axle" + String(i + 1);
    const y = d.radius + a.lift;
    const half = d.width / 2 - p.trackInset / 1000 - d.tyreWidth / 2;
    t.add(key, "Axle", [0, y, a.z], ["gear"], (m) => {
      m.rod(
        "gear",
        [-half, y, a.z],
        [half, y, a.z],
        Math.min(0.086, d.radius * 0.152),
        m.level === 0 ? 10 : 6,
        false,
      );
    });
    if (a.drive) from = driveline(t, key, a, from);
    for (const s of [-1, 1]) {
      wheels(t, a, key, s);
      suspension(t, key, a, s, y);
      if (d.index || !a.steer) wing(t, key + (s < 0 ? ".leftWing" : ".rightWing"), a, s);
    }
  });
}
