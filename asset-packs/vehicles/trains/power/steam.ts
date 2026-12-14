import type { Car, V } from "../mesh";
import { digits } from "../digits";
import { cab, lamps } from "./cab";
import { bar, optic, serial, sideName, signs, turn } from "./metal";
import { runningGear } from "./running-gear";
import type { SteamFrame } from "./running-gear";

/** @param t - Mutable locomotive. @param front - Barrel end. @param y - Barrel axis.
 * @param r - Jacket radius. A shallow dished steel door has a raised seat,
 * a recessed latch wheel and evenly spaced radial dogs. The door centre is
 * stable when the number of revolved facets changes. */
function door(t: Car, front: number, y: number, r: number) {
  const { p } = t,
    at: V = [0, y, front];
  const key = "boiler.smoke.door",
    trim = p.boilerTrim;
  t.add(key, "SmokeboxDoor", at, ["gear", "gunmetal", "frame", trim], (m) => {
    const n = m.level === 0 ? 32 : m.level === 1 ? 20 : 10;
    if (m.level === 2) {
      turn(m, at, "z", n, [0, r], ["gunmetal", 0.123, 0]);
      return;
    }
    turn(
      m,
      at,
      "z",
      n,
      [0, r],
      ["gear", 0.042, r * 0.913],
      ["frame", 0.042, r * 0.819],
      [trim, 0.075, r * 0.768],
      ["gunmetal", 0.09, r * 0.742],
      ["gunmetal", 0.163, r * 0.418],
      ["gunmetal", 0.184, 0],
    );
    turn(m, at, "z", 16, [0.147, 0.101], [trim, 0.275, 0.101], ["gear", 0.275, 0]);
    for (const s of signs)
      m.rod(
        "gear",
        [-0.078 * s, y - 0.271, 0.264 + front],
        [0.078 * s, y + 0.271, 0.264 + front],
        0.024,
        6,
      );
  });
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const point = (k: number): V => [r * k * Math.sin(a), y + r * k * Math.cos(a), front + 0.091];
    t.add(
      key + ".dog" + serial(i),
      "DoorDog",
      point(0.792),
      ["steel", "gear"],
      (m) => {
        m.beam("gear", point(0.71), point(0.868), 0.049, 0.051);
        const [x, v, z] = point(0.81);
        m.rod("steel", [x, v, z - 0.046], [x, v, z + 0.043], 0.031, 6);
      },
      0,
    );
  }
  if (p.locoSearchlight) {
    const pos: V = [0, y + 0.894 * r, front + 0.113];
    t.box(key + ".high", "Headlamp", "gear", pos, [0.348, 0.357, 0.297]);
    optic(t, key + ".high.lens", [0, pos[1], pos[2] + 0.15], 1, 0.15);
  }
  if (p.numbering) {
    const plate: V = [0, y - 0.472 * r, front + 0.205];
    t.box(key + ".plate", "CabPanel", "frame", plate, [0.53, 0.173, 0.086], 1);
    digits(t, key + ".plate.numerals", [0, plate[1], front + 0.252], 0, p.serial, 4, 0.124, trim);
  }
}

/** @param t - Steam unit. @param frame - Driver and boiler datums.
 * @param y - Barrel axis. @param r - Radius. @param seam - Smokebox start.
 * Each valve dome and the bell has a separate reserved bay. They start
 * below the crown so the feet meet the circular boiler on both flanks. */
function fittings(t: Car, frame: SteamFrame, y: number, r: number, seam: number) {
  const { p } = t,
    top = y + r,
    trim = p.boilerTrim;
  const count = p.boilerDomes + Number(p.steamBell);
  const pitch = (seam - frame.rear) / (count + 0.32);
  for (let i = 0; i < p.boilerDomes; i++) {
    const z = frame.rear + (i + 0.66) * pitch;
    const rad = Math.min(r * 0.394, pitch * 0.363),
      h = rad * (i % 2 ? 1.19 : 1.48);
    const at: V = [0, top, z];
    t.add("boiler.dome" + serial(i), "Dome", at, ["body", trim], (m) => {
      if (m.level === 2)
        turn(m, at, "y", 8, [-0.142, rad], ["body", h * 0.79, rad], ["body", h, 0]);
      else
        turn(
          m,
          at,
          "y",
          m.level ? 12 : 22,
          [-0.16, rad * 1.23],
          [trim, 0.028, rad * 1.171],
          ["body", h * 0.286, rad * 0.937],
          ["body", h * 0.649, rad * 0.937],
          ["body", h * 0.864, rad * 0.758],
          ["body", h * 0.984, rad * 0.451],
          [trim, h, 0],
        );
    });
  }
  if (p.steamBell) {
    const at: V = [0, top + 0.15, seam - pitch * 0.61];
    t.add(
      "boiler.bell",
      "Bell",
      at,
      ["brass", "gear"],
      (m) => {
        turn(
          m,
          at,
          "y",
          m.level ? 10 : 18,
          [0, 0.182],
          ["brass", 0.065, 0.125],
          ["brass", 0.211, 0.093],
          ["brass", 0.231, 0],
        );
        m.box("gear", [0, at[1] + 0.244, at[2]], [0.456, 0.036, 0.052]);
        for (const s of signs)
          m.box("gear", [s * 0.213, top + 0.143, at[2]], [0.032, 0.502, 0.046]);
      },
      1,
    );
  }
  const stack: V = [0, top, (seam + frame.front) / 2];
  const rise = 0.493 + p.steamStackRise * 0.00561;
  const profile = p.steamChimney;
  const radius = Math.min((frame.front - seam) * 0.269, r * 0.307);
  t.add("boiler.smoke.stack", "Chimney", stack, ["gunmetal", "gear", "void", trim], (m) => {
    const n = m.level === 0 ? 24 : m.level === 1 ? 14 : 8;
    const lip = radius * (profile === "straight" ? 1 : profile === "flared" ? 1.31 : 1.58);
    turn(
      m,
      stack,
      "y",
      n,
      [-0.174, radius * 1.41],
      ["gear", 0.052, radius * 1.136],
      ["gunmetal", rise * 0.307, radius],
      ["gunmetal", rise * 0.79, profile === "balloon" ? lip * 1.128 : lip],
      [trim, rise * 0.916, lip],
      ["gear", rise, lip],
      ["gear", rise, lip * 0.848],
      ["void", rise * 0.612, 0],
    );
  });
  for (const s of signs) {
    const id = "boiler" + sideName(s),
      x = s * (r + 0.066);
    if (p.steamPipes) {
      for (let j = 0; j < 2; j++) {
        const v = y + r * (j ? 0.184 : -0.274),
          a = x + s * (j ? 0.011 : 0);
        const key = id + "Pipe" + serial(j),
          start = frame.rear + 0.028;
        const stop = frame.front - (j ? 0.185 : 0.426);
        bar(
          t,
          key,
          "SteamPipe",
          j ? trim : "steel",
          [a, v, start],
          [a, v, stop],
          j ? 0.031 : 0.054,
          1,
        );
        for (let i = 0; i < 5; i++) {
          const z = start + ((i + 0.5) * (stop - start)) / 5;
          bar(
            t,
            key + ".clamp" + serial(i),
            "Brace",
            "gear",
            [a, v, z],
            [s * r * 0.846, v, z],
            0.046,
            0,
          );
        }
        if (!j) {
          const toe: V = [s * (p.gauge * 0.5 + 0.254), frame.board * 0.618, stop];
          bar(t, key + ".down", "SteamPipe", "gunmetal", [a, v, stop], toe, 0.094);
        }
      }
    }
    if (p.steamDeflectors) {
      const x = s * (r + 0.192);
      t.add(id + "Shield", "Deflector", [x, y, seam], ["body", "gear"], (m) => {
        const a: V = [x, frame.board, seam - 0.46],
          b: V = [x, frame.board, frame.front + 0.135];
        const c: V = [x, top - 0.039, frame.front - 0.134],
          q: V = [x, top - 0.039, seam - 0.46];
        m.face("body", [s, 0, 0], a, b, c, q);
        m.face("gear", [-s, 0, 0], a, b, c, q);
        m.beam("gear", [s * r * 0.855, y, seam], [x, y, seam], 0.06, 0.062);
      });
    }
  }
}

/** @param t - Mutable locomotive. @param board - Top of the running boards.
 * Keep the plough below the common coupling plane. The slatted alternative
 * fans outwards to the ends of one continuous lower beam. */
function pilot(t: Car, board: number) {
  const { p, d } = t,
    front = d.length / 2,
    w = d.width * 0.46;
  const apron: V = [0, board - 0.147, front - 0.691];
  t.box("frame.apron", "RunningBoard", "frame", apron, [d.width * 0.979, 0.291, 0.551]);
  // The cylinders carry a transverse saddle to the apron. The
  // two supports continue below the boiler into the buffer beam.
  for (const side of signs) {
    const x = side * d.width * 0.344;
    t.box(
      "frame.apron" + sideName(side),
      "Brace",
      "gear",
      [x, (board + 0.74) / 2, front - 0.598],
      [0.148, board - 0.74, 0.218],
    );
  }
  lamps(t, "frame.apron", front - 0.416, board - 0.135, w, 1);
  if (p.steamPilot === "none") return;
  t.box("frame.pilot", "Pilot", p.driverPaint, [0, 0.261, front - 0.065], [2 * w, 0.104, 0.128]);
  if (p.steamPilot === "plain")
    t.box(
      "frame.pilot.plough",
      "PilotBar",
      "gear",
      [0, 0.492, front - 0.119],
      [2 * w, 0.385, 0.12],
    );
  else
    for (let i = 0; i < 15; i++) {
      const x = (w * (i - 7)) / 7.5;
      bar(
        t,
        "frame.pilot.slip" + serial(i),
        "PilotBar",
        p.driverPaint,
        [x, 0.261, front - 0.065],
        [x * 0.716, 0.713, front - 0.19],
        0.034,
        2,
      );
    }
}

/** @param t - Mutable steam locomotive.
 * Set the boiler on the saddle independently of wheel radius. A low floor
 * can coexist with tall drivers because the axle frame is narrower than
 * the gauge and the running boards have their own height. */
export function steam(t: Car) {
  const { p, d } = t,
    cabLength = 2.135 + p.locoCabLength * 0.0127;
  const frame = runningGear(t, cabLength),
    { board, rear, front } = frame;
  const r = Math.min(d.height * 0.326, d.width * (0.233 + p.boilerSize * 0.00107), 1.039);
  const y = board + 0.879 * r,
    span = front - rear;
  const seam = front - Math.min(2.51, 0.236 * span),
    at: V = [0, y, rear];
  t.add("boiler", "Boiler", at, ["body", "gear"], (m) => {
    const n = m.level === 0 ? 40 : m.level === 1 ? 24 : 12;
    turn(m, at, "z", n, [0, 0], ["gear", 0, r], ["body", seam - rear, r]);
  });
  t.proxy("boiler", [0, y, rear + span / 2], [r * 2, r * 2, span]);
  t.port("boiler", "mount", [0, y - r, (front + rear) / 2]);
  t.add("boiler.smoke", "Smokebox", [0, y, seam], ["gunmetal"], (m) => {
    turn(
      m,
      [0, y, seam],
      "z",
      m.level === 0 ? 40 : m.level === 1 ? 24 : 12,
      [0, r],
      ["gunmetal", front - seam, r],
    );
  });
  for (let i = 0; i < p.boilerBands; i++) {
    const z = rear + ((i + 0.568) * (seam - rear)) / p.boilerBands;
    t.add(
      "boiler.band" + serial(i),
      "BoilerBand",
      [0, y, z],
      [p.boilerTrim],
      (m) => {
        // Match the jacket's chord count so the thin trim cannot sink under
        // a coarser interpolated circumference at grazing camera angles.
        turn(
          m,
          [0, y, z],
          "z",
          m.level === 0 ? 40 : 24,
          [-0.042, r + 0.018],
          [p.boilerTrim, 0.042, r + 0.018],
        );
      },
      1,
    );
  }
  cab(t, "cab", rear, 1, cabLength);
  const fire: V = [0, (y + d.deck) / 2, rear - 0.143];
  t.box("cab.fire", "Firebox", "gunmetal", fire, [r * 1.23, y - d.deck, 0.425]);
  t.add(
    "cab.fire.grate",
    "FireDoor",
    [0, fire[1], rear - 0.363],
    ["steel", "gear", "amber"],
    (m) => {
      const at: V = [0, fire[1], rear - 0.354];
      turn(m, at, "-z", m.level ? 12 : 20, [0, 0.298], ["steel", 0.06, 0.263], ["gear", 0.061, 0]);
      m.box("amber", [0, fire[1], rear - 0.42], [0.346, 0.037, 0.023]);
    },
    1,
  );
  if (p.numbering)
    for (const s of signs)
      digits(
        t,
        "cab" + sideName(s) + "Number",
        [s * (d.width / 2 + 0.013), d.deck + 0.473, rear - cabLength * 0.337],
        s,
        p.serial,
        4,
        0.184,
        p.boilerTrim,
      );
  door(t, front, y, r);
  fittings(t, frame, y, r, seam);
  pilot(t, board);
}
