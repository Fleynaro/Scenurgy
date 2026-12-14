import type { Bus, Paint, V } from "../mesh";
import type { End } from "./profile";
import { detail, pad } from "./profile";
import { legend } from "./lettering";
import { bonnet } from "./bonnet";
import { scuttle, sweptLamps } from "./nose";

/** @param b - Unit assembly. @param a - End chart.
 * @param at - Centre of radiator face. @param width - Radiator opening.
 * @param height - Height in metres. @returns Nothing. Repeat separately
 * addressable blades in a shared frame. The second set on a mesh uses a
 * recessed plane to avoid coplanar crossings. Far stock retains the inlet. */
function cooling(b: Bus, a: End, at: V, width: number, height: number) {
  const { p } = b,
    mode = a.front ? p.grille : p.rearVent;
  if (mode === "sealed") return;
  const key = a.id + ".grille",
    finish = a.front ? p.grilleFinish : "body",
    n = a.front ? p.grilleBars : p.rearVentBars;
  const [, y, z] = at,
    e = a.e;
  b.add(key, a.front ? "RadiatorGrille" : "EngineCover", at, ["display"], (m) => {
    pad(m, "display", e, at, width, height, 0.03, 0.22);
  });
  b.add(
    key + ".frame",
    "GrilleFrame",
    [0, y, z - 0.009 * e],
    a.front ? [finish, "gunmetal"] : [finish],
    (m) => {
      if (a.front) {
        // The dark outer step reads as a gap around the removable radiator
        // surround. The bevel continues into the body behind the opening.
        pad(m, "gunmetal", e, [0, y, z - 0.023], width + 0.088, height + 0.071, 0.092, 0.23);
      }
      pad(
        m,
        finish,
        e,
        [0, y, z - 0.009 * e],
        width + (a.front ? 0.072 : 0.047),
        height + (a.front ? 0.059 : 0.042),
        0.085,
        0.25,
      );
    },
  );
  const slat: Paint = a.front ? (finish === "black" ? "gunmetal" : "chrome") : "steel";
  const type = a.front ? "GrilleBlade" : "VentLouvre";
  for (const vert of mode === "mesh" ? [true, false] : [mode === "vertical"]) {
    const pitch = ((vert ? width : height) * 0.78) / n;
    for (let i = 0; i < n; i++) {
      const offset = (i - (n - 1) / 2) * pitch;
      const th = Math.min(a.hood ? 0.041 : 0.022, pitch * (a.hood ? 0.46 : 0.38));
      if (a.front && !vert) {
        // A folded leading edge catches the sky above a recessed throat.
        // Outer slats shorten to fit the rounded corners of the aperture.
        const half = width * (0.463 - 0.023 * ((2 * offset) / height) ** 4);
        const cy = y + offset;
        b.add(
          key + ".row" + String(i),
          type,
          [0, cy, z + 0.021],
          [slat, "black"],
          (m) => {
            const edge = (side: number, v: number, lift: number): V => [
              side * half,
              cy + th * v,
              z + lift,
            ];
            for (const [low, high, a0, a1, paint] of [
              [-0.5, -0.18, 0.004, 0.029, "black"],
              [-0.18, 0.21, 0.029, 0.029, slat],
              [0.21, 0.5, 0.029, 0.004, slat],
            ] as const)
              m.face(
                paint,
                a.out,
                edge(-1, low, a0),
                edge(1, low, a0),
                edge(1, high, a1),
                edge(-1, high, a1),
              );
          },
          1,
        );
        continue;
      }
      b.box(
        key + (vert ? ".column" : ".row") + String(i),
        type,
        slat,
        [vert ? offset : 0, y + (vert ? 0 : offset), z + e * (vert ? 0.006 : 0.016)],
        vert ? [th, height * 0.79, 0.012] : [width * 0.876, th, 0.018],
        1,
      );
    }
  }
  if (mode === "split")
    b.box(key + ".bar", type, finish, [0, y, z + 0.029 * e], [0.055, height, 0.04]);
}

/** @param b - Unit owner. @param a - End stock. @param s - Side sign.
 * @param at - Socket centre. @param span - Width left beside radiator.
 * @param rise - Stock above the bumper. @returns Nothing. Fit a lens bank
 * into each opening. Separation, projector count, inclination, aspect and
 * outline vary independently of body size and the lighting colour. */
function cluster(b: Bus, a: End, s: number, at: V, span: number, rise: number) {
  const { p } = b,
    mode = a.front ? p.lights : p.tailLights,
    e = a.e;
  const key = a.id + (s < 0 ? ".lampL" : ".lampR");
  const [x, y, z] = at;
  const round = mode === "round" || mode === "twin",
    vertical = mode === "vertical" || mode === "tower";
  const blade = mode === "blade",
    led = mode === "matrix";
  const size = 0.67 + 0.0033 * p.lampSize;
  const w = Math.min(0.55, span) * size,
    h = Math.min(0.45, rise * 0.7) * size;
  const width = vertical
    ? Math.min(w * 0.68, h * 0.44)
    : round && a.front && mode === "round"
      ? Math.min(h, w)
      : w;
  const height = vertical
    ? h
    : round
      ? Math.min(h, width / (mode === "twin" || !a.front ? 2 : 1))
      : Math.min(h, width * (blade ? 0.31 : 0.53));
  const sweep = blade ? s * 0.21 : 0;
  const profile = round && mode === "round" && a.front ? 1 : round ? 0.61 : blade ? 0.44 : 0.26;
  // The chrome channel, dark lamp bucket and emitters are successively
  // stepped forward. The 85 mm rear return reaches the bowed body at both
  // lateral ends even on a short, heavily radiused nose.
  b.add(key, a.front ? "Headlamp" : "TailLamp", at, ["chrome", "black"], (m) => {
    pad(m, "chrome", e, at, width, height, 0.085, profile, sweep);
    pad(m, "black", e, [x, y, z + 0.008 * e], width * 0.9, height * 0.9, 0.018, profile, sweep);
  });
  const split = a.hood > 0 && mode === "square";
  const count = vertical || led ? 3 : mode === "twin" || !a.front || split ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const shift = ((i + 0.5) / count - 0.5) * 0.74;
    const dx = vertical ? 0 : s * shift * width;
    const pos: V = [x + dx, y + (vertical ? shift * height : sweep * dx), z + 0.029 * e];
    const lens = a.front ? "head" : i === 0 ? "head" : "red";
    const part = a.front ? "Projector" : i === 0 ? "ReversingLight" : "BrakeLamp";
    const lw = (width * 0.68) / (vertical ? 1 : count),
      lh = (height * 0.64) / (vertical ? count : 1);
    const circle = round || led || mode === "vertical" || split;
    b.add(key + ".lens" + String(i), part, pos, a.front ? ["steel", lens] : [lens], (m) => {
      if (a.front && m.level < 2) {
        const w = circle ? Math.min(lw, lh) : lw;
        const h = circle ? w : lh;
        pad(
          m,
          "steel",
          e,
          [pos[0], pos[1], pos[2] - 0.009],
          w * 1.128,
          h * 1.128,
          0.024,
          circle ? 1 : 0.35,
          sweep,
        );
      }
      pad(
        m,
        lens,
        e,
        pos,
        circle ? Math.min(lw, lh) : lw,
        circle ? Math.min(lw, lh) : lh,
        0.028,
        circle ? 1 : 0.29,
        sweep,
      );
    });
  }
  const turn: V = [x, y + height * 0.39, z + e * 0.027];
  b.add(
    key + ".indicator",
    "Indicator",
    turn,
    ["amber"],
    (m) => {
      pad(m, "amber", e, turn, width * 0.56, Math.min(0.026, height * 0.12), 0.032, 0.36, sweep);
    },
    1,
  );
}

/** @param b - Unit inventory. @param a - Chart. @param h - Bumper height.
 * @param z - Mounting plane including any bonnet.
 * @returns Nothing. Follow a rolled lip around each corner. Wide horizontal
 * runs use a continuous profile so the bumper maintains a flat plate pad. */
function bumper(b: Bus, a: End, h: number, z: number) {
  const { p, d } = b,
    e = a.e,
    y = d.clearance + h / 2;
  const depth = 0.085 + p.bumperDepth * 0.00109;
  const id = a.id + ".bumper";
  const front = z + e * depth;
  // The rounds reach inside the fascia by the amount of the bow.
  const rear = z - e * (a.bow + 0.07);
  const width = 2 * a.half + 0.034;
  b.add(id, "Bumper", [0, y, z], [p.bumper], (m) => {
    // A rounded rectangular horizontal section sweeps a chamfered vertical
    // section. Keep paired rings coincident at the three bends of the lip.
    const n = detail(m, 7, 4, 2),
      r = Math.min(0.13, Math.abs(front - rear) * 0.45);
    const edge = (i: number, v: number): V => {
      const q = (Math.PI / 2) * Math.max(0, (Math.abs(i) - 1) / n);
      const bevel = Math.abs(v) === 1 ? 0.018 : 0;
      return [
        Math.sign(i) * (width / 2 - r + (r - bevel) * Math.sin(q)),
        y + (v * h) / 2,
        front + e * ((r - bevel) * Math.cos(q) - r),
      ];
    };
    for (let i = -n - 1; i < n + 1; i++) {
      if (i === 0) continue;
      const j = i === -1 ? 1 : i + 1;
      for (const [v, w] of [
        [-1, -0.72],
        [-0.72, 0.72],
        [0.72, 1],
      ] as const)
        m.face(p.bumper, a.out, edge(i, v), edge(j, v), edge(j, w), edge(i, w));
      for (const side of [-1, 1]) {
        const l = edge(i, side),
          q = edge(j, side);
        m.face(p.bumper, [0, side, 0], l, q, [q[0], q[1], rear], [l[0], l[1], rear]);
      }
    }
    for (const side of [-1, 1]) {
      const top = edge(side * (n + 1), 1),
        bottom = edge(side * (n + 1), -1);
      m.face(
        p.bumper,
        [side, 0, 0],
        top,
        bottom,
        [bottom[0], bottom[1], rear],
        [top[0], top[1], rear],
      );
    }
    m.face(
      p.bumper,
      [0, 0, -e],
      [-width / 2 + 0.018, y - h / 2, rear],
      [width / 2 - 0.018, y - h / 2, rear],
      [width / 2 - 0.018, y + h / 2, rear],
      [-width / 2 + 0.018, y + h / 2, rear],
    );
  });
  if (p.bumperStrip)
    b.box(
      id + ".rubber",
      "BumperMoulding",
      "rubber",
      [0, y, front + 0.008 * e],
      [width - 0.3, h * 0.35, 0.026],
      1,
    );
  if (a.front && p.fogLights)
    for (const s of [-1, 1]) {
      const at: V = [s * a.half * 0.68, y, front + e * 0.028];
      b.add(
        id + (s < 0 ? ".fogL" : ".fogR"),
        "FogLamp",
        at,
        ["black", "head", "chrome"],
        (m) => {
          const dia = Math.min(0.096, h * 0.41);
          pad(m, "black", e, at, a.half * 0.282, h * 0.64, 0.04, 0.49, 0.096 * s);
          const lensX = at[0] + s * a.half * 0.038;
          pad(m, "chrome", e, [lensX, y, at[2] + 0.008], dia, dia, 0.014, 1);
          pad(m, "head", e, [lensX, y, at[2] + 0.013], dia * 0.79, dia * 0.79, 0.01, 1);
        },
        1,
      );
    }
  if (p.plates) {
    const plate = id + ".plate",
      pt: V = [0, y, front + 0.037 * e];
    const ph = Math.min(0.136, h * 0.8);
    b.add(
      plate,
      "RegistrationPlate",
      pt,
      ["black", "trim"],
      (m) => {
        pad(m, "black", e, pt, 0.478, ph, 0.045, 0.18);
        pad(m, "trim", e, [0, y, pt[2] + e * 0.005], 0.457, ph * 0.84, 0.008, 0.16);
      },
      1,
    );
    // Identical plates at both ends of an articulated vehicle.
    legend(
      b,
      plate + ".digits",
      "PlateNumber",
      "black",
      [0, y, pt[2] + e * 0.008],
      a.out,
      "B " + String(Math.abs(b.seed) % 10000).padStart(4, "0"),
      0.391,
      ph * 0.59,
      0,
    );
  }
}

/** @param b - Assembly inventory. @param a - Exposed end.
 * @returns Nothing. The lamp span uses the remainder after reserving the
 * middle 55% for the cooling panel. Keep both above the rubbing strip. */
export function fascia(b: Bus, a: End) {
  const { p, d } = b,
    e = a.e,
    z = a.front ? 0 : -d.length;
  const hood = a.hood ? bonnet(b, a) : undefined;
  const high = hood?.wing ?? a.sill;
  const base = d.clearance,
    h = Math.min(0.304, (high - base) * 0.291);
  const rise = high - base - h,
    y = base + h + rise * 0.47;
  const width = a.hood ? a.half : a.core;
  bumper(b, a, h, z);
  const w = width * (a.front ? 0.6 + p.grilleWidth * 0.0047 : 1.06);
  if (a.front && !hood) scuttle(b, a, base + h, rise);
  // On a projecting nose the cooling aperture can rise above the lamps.
  // Use the minimum lid elevation across its full width as the upper stop.
  const space = hood ? (w + 0.088 < 2 * hood.half ? hood.top : high) - base - h : rise;
  const gh = hood
    ? space * (0.4 + p.grilleHeight * 0.0047)
    : Math.min(0.56, rise * (a.front ? 0.25 + p.grilleHeight * 0.0037 : 0.62));
  const mid = hood ? base + h + space * 0.51 : y;
  cooling(b, a, [0, mid, z + 0.035 * e], w, gh);
  if (a.front && p.emblem) {
    const y = mid;
    const pt: V = [0, y, z + 0.099],
      r = Math.min(0.078, rise * 0.14);
    b.add(
      a.id + ".badge",
      "Emblem",
      pt,
      ["chrome", "black", "accent"],
      (m) => {
        pad(m, "chrome", e, pt, 2 * r, 2 * r, 0.112, 1);
        pad(m, "black", e, [0, y, z + 0.107], 1.61 * r, 1.61 * r, 0.014, 1);
        for (const s of [-1, 1])
          m.beam(
            "accent",
            [0, y - 0.38 * r, z + 0.12],
            [s * 0.5 * r, y + 0.29 * r, z + 0.12],
            r * 0.21,
            r * 0.16,
          );
      },
      1,
    );
  }
  for (const s of [-1, 1]) {
    if (a.front && !hood && (p.lights === "blade" || p.lights === "matrix")) {
      sweptLamps(b, a, s, base + h, rise);
      continue;
    }
    const at: V = [s * 0.771 * width, y, z + e * (0.041 - (a.hood ? 0 : 0.54 * a.bow))];
    cluster(b, a, s, at, 0.397 * width, rise);
  }
  if (a.front && p.lightBar) {
    const pt: V = [0, high - 0.073 * rise, z + (hood ? 0.077 : 0.026)];
    b.add(
      a.id + ".light",
      "RunningLight",
      pt,
      ["black", "head"],
      (m) => {
        pad(m, "black", e, pt, width * 1.56, 0.051, 0.113);
        pad(m, "head", e, [0, pt[1], pt[2] + 0.009], width * 1.51, 0.019, 0.017);
      },
      1,
    );
  }
}
