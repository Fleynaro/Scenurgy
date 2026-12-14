import { curveSamples } from "../fabrication/curves";
import { sides, hand, mix, move, type Pen, type V } from "./forms";
import { rad } from "./layout";
import type { Bike } from "./assembly";

/** @param t - Assembly. @param id - Stable pane owner. @param at - Base
 * midpoint. @param w - Half beam. @param height - Projected vertical height.
 * @param rake - Slope in radians. @param bubble - Convex wrap.
 * @returns Nothing. A thin optical sheet, not a solid collision panel.
 * Side edges curl aft and the top falls away near the two shoulders. */
export function screen(
  t: Bike,
  id: string,
  at: V,
  w: number,
  height: number,
  rake: number,
  bubble: boolean,
) {
  // s ∈ [−1,1] runs across the base and k ∈ [0,1] from sill to top.
  // Taper the top by 19%, lower its corners by 16%, and use a parabolic
  // return across the sides. A sine bulge vanishes at both mounting
  // stations. The tangent term converts vertical height to setback.
  const wrap = w * (bubble ? 0.66 : 0.32);
  const arch = height * (bubble ? 0.18 : 0.03);
  const setback = height * Math.tan(rake);
  const point = (s: number, k: number): V =>
    move(
      at,
      w * s * (1 - 0.19 * k),
      height * k * (1 - 0.16 * s * s),
      -k * setback - s * s * wrap + Math.sin(k * Math.PI) * arch,
    );
  // Quads are split into separate ranges of vertices in the writer. Use the
  // exact ∂P/∂s × ∂P/∂k at the same sample on either side, not a face normal
  // or a weld across nearby trim. Its Z component stays positive (>0.61wh)
  // even at the extreme corners; no reflection seam or fragile epsilon test.
  const normal = (s: number, k: number): V => {
    const dx = w * (1 - 0.19 * k),
      dy = -0.32 * height * k * s,
      dz = -2 * s * wrap;
    const ex = -0.19 * w * s,
      ey = height * (1 - 0.16 * s * s),
      ez = -setback + Math.PI * arch * Math.cos(k * Math.PI);
    return [dy * ez - dz * ey, dz * ex - dx * ez, dx * ey - dy * ex];
  };
  const heightSamples = (m: Pen) => curveSamples(m, [4, 8, 12, 20], [3, 4, 5, 6], 2);
  t.part(id, "Windshield", at, ["glass"], (m) => {
    const n = curveSamples(m, [12, 20, 32, 48], [8, 12, 16, 20], 6),
      rows = heightSamples(m);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < rows; j++) {
        const a = (2 * i) / n - 1,
          b = (2 * (i + 1)) / n - 1,
          u = j / rows,
          v = (j + 1) / rows;
        const p = point(a, u),
          q = point(b, u),
          r = point(b, v),
          s = point(a, v);
        m.face("glass", [0, 0, 1], p, q, r, s, (corner) =>
          normal(corner === p || corner === s ? a : b, corner === p || corner === q ? u : v),
        );
      }
  });
  for (const s of sides)
    t.part(id + "." + hand(s), "ScreenTrim", point(s, 0.5), ["hub"], (m) => {
      // Sample the bead at the actual edge of this sheet so it cannot
      // separate from the glass when just the geometry budget changes.
      const n = heightSamples(m);
      const steps = curveSamples(m, [4, 5, 8, 12], [4, 5, 5, 6], 5);
      for (let i = 0; i < n; i++)
        m.rod("hub", point(s, i / n), point(s, (i + 1) / n), 0.005, steps, false, true);
    });
}

/** @param t - Single plan. @param id - An unambiguous lamp path.
 * @param centre - Lens centre. @param radius - Outside radius.
 * @param rear - Reverse along the longitudinal axis.
 * @returns Nothing. Distinct shell, bezel, lens and optional running band
 * permit a hit to select the light rather than its painted housing. */
function round(t: Bike, id: string, centre: V, radius: number, rear = false) {
  const s = rear ? -1 : 1;
  const at = (f: number) => move(centre, 0, 0, s * radius * f);
  t.rod(id, rear ? "TailLamp" : "Headlight", "hub", at(-1.12), at(-0.05), radius);
  t.rod(id + ".ring", "LightBezel", "trim", at(-0.21), at(0.02), radius * 1.025);
  t.rod(id + ".lens", "LampLens", rear ? "red" : "lamp", at(0.02), at(0.13), radius * 0.86);
  if (!rear && t.p.runningLights)
    t.rod(
      id + ".blade",
      "RunningLight",
      "display",
      move(at(0.16), -radius * 0.78),
      move(at(0.16), radius * 0.78),
      radius * 0.052,
    );
}

/** @param t - Single plan. @returns Nothing. Body-specific lamp mounts
 * use the installed bearing/nose, while the tail follows the deck datum.
 * A road-light deletion can therefore leave a functional number shield. */
function illumination(t: Bike) {
  const { d, p } = t,
    r = p.lampSize / 2000;
  const at: V = [0, d.lamp, d.nose + (d.fair ? 0.091 : 0.04)];
  const tail: V = [0, d.tailTop - 0.043, d.tail - 0.016];
  t.group("lighting", "Lighting", at);
  if (p.headlamp !== "none") {
    t.rod(
      "lighting.stem",
      "LampBracket",
      "hub",
      [0, d.crown - 0.05, d.neck],
      move(at, 0, 0, -0.057),
      0.027,
    );
    if (p.headlamp === "round") round(t, "lighting.main", at, r);
    else if (p.headlamp === "paired")
      for (const s of sides) round(t, "lighting." + hand(s), move(at, s * r * 0.74), r * 0.677);
    else {
      const strip = p.headlamp === "strip",
        shield = p.headlamp === "shield";
      const w = r * (shield ? 0.96 : 1.77),
        h = r * (strip ? 0.32 : shield ? 1.11 : 0.65);
      t.shell(
        "lighting.main",
        "Headlight",
        shield ? "panel" : "black",
        at,
        [
          [at[2] - 0.12, at[1] + 0.026, w * 0.79, h * 1.25],
          [at[2] - 0.035, at[1], w, h],
          [at[2], at[1], w * 0.93, h * 0.88],
        ],
        0.56,
        true,
      );
      for (const s of sides) {
        const centre = move(at, w * 0.43 * s, -h * 0.15, 0.003);
        if (!strip)
          t.rod(
            "lighting.main." + hand(s),
            "LampLens",
            "lamp",
            centre,
            move(centre, 0, 0, 0.014),
            Math.min(h * 0.44, w * 0.3),
          );
        if (strip || p.runningLights) {
          const a = move(at, 0, h * 0.04, 0.009),
            b = move(at, s * w * 0.89, h * 0.51, 0.01);
          t.part(
            "lighting.main." + hand(s) + "Band",
            "RunningLight",
            mix(a, b),
            [strip ? "lamp" : "display"],
            (m) => {
              m.beam(strip ? "lamp" : "display", a, b, 0.009, strip ? h * 0.62 : 0.009);
            },
          );
        }
      }
    }
  }
  if (p.spots)
    for (const s of sides) {
      const lamp = move(at, s * (d.front.leg + 0.077), -0.043, -0.025);
      t.rod(
        "lighting." + hand(s) + "Mount",
        "LampBracket",
        "trim",
        move(at, 0, -0.029, -0.066),
        move(lamp, 0, 0, -0.034),
        0.01,
      );
      round(t, "lighting." + hand(s) + "Spot", lamp, 0.052);
    }
  if (p.tailLight === "bar")
    t.box("lighting.tail", "TailLamp", "red", tail, [p.seatWidth * 0.68, 0.028, 0.037], 2, true);
  if (p.tailLight === "round") round(t, "lighting.tail", tail, 0.042, true);
  if (p.tailLight === "pair")
    for (const s of sides)
      round(t, "lighting." + hand(s) + "Tail", move(tail, s * 0.063), 0.033, true);
  if (p.blinkers)
    for (const s of sides)
      for (const front of [true, false]) {
        const v = front ? move(at, 0, 0.024, -0.102) : move(tail, 0, -0.036, 0.027),
          q = move(v, s * (front ? d.front.leg + 0.087 : p.seatWidth * 0.65));
        const id = "lighting." + hand(s) + (front ? "Front" : "Back");
        t.rod(id, "IndicatorStem", "black", v, q, 0.008, 1);
        t.box(id + ".lens", "Indicator", "amber", q, [0.055, 0.026, 0.036], 1, true);
      }
  if (p.numberPlate) {
    // The swept rear wheel can project past a bobbed tail. Place the
    // hanging registration outside the tyre disc rather than inside it.
    const y = Math.max(d.rear.r + 0.08, tail[1] - 0.159);
    // Only clear the wheel at the lowest point of the plate. Above
    // the wheel it can tuck close to the tail instead of projecting
    // an entire tyre radius behind a short competition seat.
    const rise = Math.max(0, y - 0.064 - d.rear.r),
      envelope = d.rear.r + d.gap + 0.044;
    const setback = Math.sqrt(Math.max(0, envelope * envelope - rise * rise));
    const pos: V = [0, y, Math.min(d.tail - 0.069, d.rear.at[2] - setback - 0.013)];
    for (const s of sides) {
      const root = move(tail, s * 0.051, 0, 0.05);
      t.rod(
        "lighting." + hand(s) + "Bracket",
        "PlateStay",
        "hub",
        root,
        move(pos, s * 0.046, 0, 0.003),
        0.009,
      );
    }
    t.box("lighting.plate", "RegistrationPlate", "plate", pos, [0.19, 0.105, 0.009]);
    // Four seven-segment digits derived from the full seed address. Each
    // glyph has an independent semantic owner; there is no font texture.
    for (let i = 0; i < 4; i++) {
      const digit = Math.floor(t.serial / 10 ** i) % 10;
      // The low seven bits enable top, upper-right, lower-right, bottom,
      // lower-left, upper-left and centre strokes respectively. The units
      // digit starts on the right as viewed from behind the motorcycle.
      const mask = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111][digit] ?? 0;
      const v = move(pos, (1.5 - i) * 0.043, 0, -0.005);
      t.part(
        "lighting.plate.digit" + String(i),
        "RegistrationDigit",
        v,
        ["black"],
        (m) => {
          const strokes = [
            [0, 1],
            [1, 0.5],
            [1, -0.5],
            [0, -1],
            [-1, -0.5],
            [-1, 0.5],
            [0, 0],
          ] as const;
          for (const [bit, [x, y]] of strokes.entries())
            if (mask & (1 << bit))
              m.box(
                "black",
                move(v, 0.014 * x, 0.031 * y),
                x ? [0.005, 0.028, 0.002] : [0.027, 0.005, 0.002],
              );
        },
        0,
      );
    }
  }
}

/** @param t - Bike. @returns Nothing. Grips, levers, mirrors and hand
 * sockets share one measured axis. A high riser and a low clip-on differ
 * geometrically, independent of the gauge cluster and screen. */
export function cockpit(t: Bike) {
  const { p, d } = t,
    low = p.bar === "clipOn",
    ape = p.bar === "ape",
    closed = p.bar === "enclosed";
  // All bars reference the steering crown. The normal top yoke puts
  // the clamp 42 mm above it; clip-ons attach to the legs 60 mm below.
  // The raised U adds a 210 mm post before applying the chosen rise.
  const clamp: V = [0, d.crown + (low ? -0.06 : 0.042), d.neck];
  const width = p.barWidth / 2,
    height = p.bar === "drag" ? 0.008 : low ? p.barRise * 0.18 : ape ? 0.21 + p.barRise : p.barRise;
  const centre = move(clamp, 0, height, -p.pullback);
  t.group("cockpit", "Cockpit", clamp);
  for (const s of sides) {
    const lower: V = [s * 0.043, d.crown, d.neck];
    t.rod("cockpit." + hand(s) + "Clamp", "BarClamp", "hub", lower, move(clamp, s * 0.043), 0.018);
    t.rod(
      "cockpit." + hand(s) + "Cap",
      "Stud",
      "trim",
      move(clamp, s * 0.043, 0.009),
      move(clamp, s * 0.043, 0.02),
      0.008,
      1,
    );
  }
  if (closed)
    t.box(
      "cockpit.cover",
      "BarCowl",
      "panel",
      move(centre, 0, 0, 0.064),
      [p.barWidth * 0.67, 0.115, 0.15],
      2,
      true,
    );
  for (const s of sides) {
    const id = "cockpit." + hand(s);
    // Reserve a 129 mm hand contact at the end of the specified span.
    // Both the rubber sleeve and the socket use these endpoints, so a
    // pullback or a narrower bar cannot detach a hand target.
    const grip = move(centre, s * width),
      base = move(grip, -s * 0.129, 0, p.pullback * 0.19);
    const post = move(clamp, s * (low ? d.front.leg : 0.082));
    t.tube(
      id,
      "Handlebar",
      "trim",
      [clamp, post, move(post, s * 0.027, height * 0.8, -p.pullback * 0.39), base],
      0.014,
    );
    t.rod(id + ".grip", "Grip", "rubber", base, grip, 0.019);
    t.port(id + ".grip", "handgrip", mix(base, grip));
    t.rod(
      id + ".switch",
      "SwitchBlock",
      "black",
      move(base, -s * 0.028),
      move(base, s * 0.013),
      0.031,
      1,
    );
    t.box(id + ".button", "Switch", "red", move(base, 0, 0.028), [0.013, 0.008, 0.014], 0);
    t.tube(
      id + ".lever",
      s < 0 ? "ClutchLever" : "BrakeLever",
      "trim",
      [base, move(base, 0, 0, 0.064), move(grip, 0, 0, 0.038)],
      0.006,
      1,
    );
    if (p.guards)
      t.rod(
        id + ".brace",
        "GuardBracket",
        "trim",
        grip,
        move(mix(grip, base), s * 0.072, 0, 0.098),
        0.008,
      );
    if (p.guards)
      t.box(
        id + ".guard",
        "HandGuard",
        "panel",
        move(mix(grip, base), 0, 0, 0.098),
        [0.187, 0.083, 0.047],
        2,
        true,
      );
    if (p.mirrors !== "none") {
      // A bar-end mirror hangs below the grip. Conventional stalks rise
      // from the inboard control block; the spec controls vertical reach.
      // The glass faces aft and sits 4 mm proud of the folded housing.
      const end = p.mirrors === "barEnd",
        round = p.mirrors !== "angular",
        start = end ? grip : base;
      const at = move(start, s * (end ? 0.063 : 0.081), p.mirrorReach * (end ? -0.51 : 1), 0.047);
      t.rod(id + ".stalk", "MirrorStalk", "hub", start, at, 0.007);
      t.shell(
        id + ".mirror",
        "Mirror",
        "black",
        at,
        [
          [at[2] - 0.009, at[1], 0.068, 0.044, at[0]],
          [at[2] + 0.006, at[1], 0.073, 0.048, at[0]],
          [at[2] + 0.034, at[1], 0.04, 0.027, at[0]],
        ],
        round ? 1 : 0.52,
        round ? false : "pressed",
      );
      t.shell(
        id + ".mirror.face",
        "MirrorGlass",
        "mirror",
        move(at, 0, 0, -0.011),
        [
          [at[2] - 0.013, at[1], 0.063, 0.039, at[0]],
          [at[2] - 0.009, at[1], 0.063, 0.039, at[0]],
        ],
        round ? 1 : 0.52,
        round ? false : "pressed",
      );
    }
  }
  const dash = move(clamp, 0, low ? 0.133 : 0.076, 0.047);
  if (p.instruments !== "none") {
    t.rod("cockpit.support", "InstrumentMount", "hub", clamp, dash, 0.014, 1);
    if (p.instruments === "twin")
      t.rod(
        "cockpit.bridge",
        "InstrumentMount",
        "hub",
        move(dash, -0.055),
        move(dash, 0.055),
        0.013,
        1,
      );
  }
  if (p.instruments === "digital") {
    t.box("cockpit.cluster", "InstrumentPanel", "black", dash, [0.183, 0.088, 0.049], 1, true);
    t.box(
      "cockpit.cluster.lcd",
      "Readout",
      "display",
      move(dash, 0, 0, -0.026),
      [0.15, 0.063, 0.005],
      1,
    );
  } else if (p.instruments !== "none")
    for (const s of p.instruments === "twin" ? sides : [0]) {
      const v = move(dash, s * 0.055),
        name = "cockpit.dial" + String(s + 1);
      t.rod(name, "InstrumentPanel", "trim", move(v, 0, -0.021, 0.044), v, 0.051, 1);
      t.rod(name + ".face", "Readout", "black", v, move(v, 0, 0.003, -0.006), 0.045, 1);
      t.rod(
        name + ".needle",
        "GaugeNeedle",
        "red",
        move(v, 0, 0.003, -0.007),
        move(v, 0.025, 0.021, 0.001),
        0.002,
        0,
      );
    }
  if (p.screen !== "none") {
    const fly = p.screen === "fly",
      bubble = p.screen === "bubble";
    screen(
      t,
      "cockpit.screen",
      [0, d.lamp + 0.082, d.nose],
      fly ? 0.138 : bubble ? 0.201 : 0.245,
      p.screenHeight * (fly ? 0.39 : bubble ? 0.67 : 1),
      rad(p.screenSlope),
      bubble,
    );
  }
  illumination(t);
}
