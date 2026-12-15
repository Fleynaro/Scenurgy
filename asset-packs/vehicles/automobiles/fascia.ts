import type { Car, Paint, V } from "./mesh";
import { openings } from "./fascia-grille";
import { lighting } from "./fascia-lights";
import { bevel, contour, crop, endPanel, fill, rings, socket } from "./fascia-surface";
import type { Panel } from "./fascia-surface";

/** @param car - Adapted shell. @param end - Signed face.
 * @returns The planar laminated mounting block shared by the lettering,
 * plinth and bending calibration. One physical mount across all finishes. */
export function plateMount(car: Car, end: number) {
  const p = endPanel(car, end);
  const height = p.at(0, 1, 0)[1] - p.at(0, 0, 0)[1];
  const w = Math.min(0.474, 0.536 * car.d.half, 0.92 * height);
  const h = w / 4.7;
  const row = car.d.survey?.plateFractions?.[end === 1 ? 0 : 1] ?? (end === 1 ? 0.429 : 0.47);
  // A recessed plate mounts against the stamped boss instead of
  // projecting past its surrounding steel. The damage proxy follows.
  const [x, y, z] = p.at(0, row, end < 0 && car.d.survey?.rearPress?.recess ? 16 : 54);
  return {
    x,
    y,
    z,
    w,
    h,
    normal: p.normal,
    centre: [x, y, z - end * 0.034] as const,
    half: [w * 0.53, h * 0.61, 0.042] as const,
  };
}

/** @param car - Resolved vehicle. @param end - Front +1, rear −1.
 * @param name - Parent assembly ID.
 * Fit a rigid registration plate to the central mounting boss. Unlike the
 * surrounding trim this is planar. Scale the compact 4.7:1 aspect ratio down
 * when either the face height or the available central width is limiting.
 * Front and rear use the same decorative serial, with no jurisdiction claim. */
export function numberPlate(car: Car, end: number, name: string): void {
  const { x, y, z, w, h, normal } = plateMount(car, end);
  const sweep = end < 0 ? (car.d.survey?.rearRake ?? 0) : 0;
  const rake = sweep / (car.d.end(end, 0, 1)[1] - car.d.floor);
  // Mirror the local reading direction for a viewer at the tail. Relief is
  // measured from the face of the rectangular plate, not the curved bumper.
  const panel: Panel = {
    normal: rake ? [0, -end * rake, end] : normal,
    at: (u, v, mm) => [
      x + end * (u - 0.5) * w,
      y + (v - 0.5) * h,
      z + (end * mm) / 1000 + rake * (v - 0.5) * h,
    ],
  };
  car.add(
    name + ".plate",
    "RegistrationPlate",
    [x, y, z],
    ["black", "white", "accent", "chrome"],
    (m) => {
      if (m.level === 2) {
        fill(m, panel, "white", 0);
        return;
      }
      // The wide plinth covers the shell's sagitta under the straight plate.
      m.box("black", [x, y, z - end * 0.037], [w * 1.05, h * 1.19, 0.071], rake);
      fill(m, panel, "white", 0);
      fill(m, crop(panel, 0, 0.081, 0, 1), "accent", 0.8);
      if (m.level) return;
      // Seven-segment stencil. Each row is [left, right, bottom, top] in one
      // glyph box. Shared segment indices describe a fictional exhibit plate.
      const bars = [
        [0, 1, 0.865, 1],
        [0.81, 1, 0.49, 0.89],
        [0.81, 1, 0.1, 0.49],
        [0, 1, 0, 0.135],
        [0, 0.19, 0.105, 0.5],
        [0, 0.19, 0.49, 0.883],
        [0, 1, 0.43, 0.567],
      ] as const;
      // Only the numeric suffix varies. The glass, chassis and visible trim
      // remain identical when the editor cycles through fleet serials.
      const numbers = [
        "012345",
        "12",
        "01346",
        "01236",
        "1256",
        "02356",
        "023456",
        "012",
        "0123456",
        "012356",
      ];
      const serial = String(Math.abs(Math.trunc(car.seed)) % 1000).padStart(3, "0");
      const code = [
        "02356",
        "0345",
        "03456",
        ...Array.from(serial, (k) => numbers[Number(k)] ?? ""),
      ];
      for (const [i, word] of code.entries()) {
        const u = 0.139 + i * 0.126 + (i >= 3 ? 0.05 : 0);
        const glyph = crop(panel, u, u + 0.089, 0.171, 0.827);
        for (const [k, [a, b, c, d]] of bars.entries()) {
          if (word.includes(String(k))) fill(m, crop(glyph, a, b, c, d), "black", 1.3);
        }
      }
      for (const u of [0.108, 0.969])
        rings(m, crop(panel, u - 0.009, u + 0.009, 0.46, 0.54), 8, 0.8, [["chrome", 0, 3]]);
    },
  );
}

/** @param car - Resolved body. @param end - Signed face.
 * @param name - Parent assembly ID.
 * Small, original paired facets form a wing on a dark lozenge. Keep the
 * painted reveal independent of grille type, even on a closed electric nose. */
function badge(car: Car, end: number, name: string): void {
  const p = endPanel(car, end);
  const y = end === 1 ? 0.712 : 0.625;
  const mark = socket(p, 0, y, 0.068, 0.063);
  car.add(
    name + ".badge",
    "Emblem",
    mark.at(0.5, 0.5, 47),
    ["chrome", "black"],
    (m) => {
      rings(m, mark, m.level ? 10 : 18, 26, [
        ["chrome", 0.84, 51],
        ["black", 0, 51],
      ]);
      for (const s of [-1, 1]) {
        const point = (x: number, v: number) => mark.at(0.5 + s * x, v, 54);
        m.face(
          "chrome",
          p.normal,
          point(0, 0.24),
          point(0.344, 0.664),
          point(0.187, 0.664),
          point(0, 0.471),
        );
      }
    },
    1,
  );
}

/** @param car - Resolved vehicle. @param end - Front +1, rear −1.
 * The bumper's clipped lower band forms the parent of each end assembly.
 * Front inlets start above v=.116. At the tail, the broader dark valance
 * surrounds the pipe outlets and supports two separately addressable markers. */
function bumper(car: Car, end: number): void {
  const name = end === 1 ? "front" : "rear";
  const base = endPanel(car, end);
  const band = contour(
    crop(base, -0.968, 0.968, 0.004, end === 1 ? 0.111 : 0.279),
    end === 1
      ? [
          [0.16, 0.46],
          [0.03, 1],
          [0, 0.72],
          [0.03, 1],
          [0.16, 0.46],
        ]
      : [
          [0.17, 0.38],
          [0.04, 0.96],
          [0, 0.87],
          [0.04, 0.96],
          [0.17, 0.38],
        ],
  );
  car.add(name, "Bumper", band.at(0.5, 0.5, 25), ["body", "black", "plastic", "trim"], (m) => {
    const n = m.level === 2 ? 10 : m.level ? 16 : 24;
    const edge = bevel(m, band, end === 1 ? "body" : "black", 0, 32, 0.021, 0.15, n, 2);
    fill(m, edge, end === 1 ? "black" : "plastic", 32, n, 2);
    if (m.level !== 2) {
      // A slight ridge above the contrasting valance catches a rim highlight.
      fill(m, crop(edge, 0.03, 0.97, 0.764, 0.89), end === 1 ? "body" : "trim", 37, n);
    }
  });
  if (car.p.plate) numberPlate(car, end, name);
  badge(car, end, name);
  if (end === 1) return;
  // The rear reveal wraps the registration recess. Slim returns rise to
  // the inboard edges of the lamps. Vertical towers leave a wider opening.
  const reach = car.p.tailLights === "vertical" ? 0.705 : 0.531;
  const sill = contour(crop(base, -reach, reach, 0.308, 0.399), [
    [0.82, 0.97],
    [0.12, 0.23],
    [0, 0.11],
    [0.12, 0.23],
    [0.82, 0.97],
  ]);
  car.add(
    "rear.reveal",
    "BumperMoulding",
    sill.at(0.5, 0.5, 9),
    ["black", "trim", "body"],
    (m) => {
      const n = m.level ? 8 : 16;
      fill(m, sill, "black", 10, n);
      for (const side of [-1, 1]) {
        const wing = endPanel(car, -1, side);
        const seam = contour(
          crop(wing, reach - 0.014, reach + 0.107, 0.383, 0.645),
          [
            [0, 0.07],
            [0.784, 0.854],
            [0.928, 0.998],
          ],
          true,
        );
        fill(m, seam, "black", 9, 1, 4);
      }
      // A turned-over lift handle casts a dark line under the bright edge.
      const handle = contour(crop(base, -0.392, 0.392, 0.581, 0.62), [
        [0.73, 0.79],
        [0.092, 0.707],
        [0, 0.72],
        [0.092, 0.707],
        [0.73, 0.79],
      ]);
      fill(m, handle, "black", 18, n);
      fill(m, crop(handle, 0, 1, 0.46, 1), "trim", 24, n);
    },
    1,
  );
  for (const s of [-1, 1]) {
    const lamp = contour(crop(endPanel(car, end, s), 0.604, 0.905, 0.268, 0.344), [
      [0.21, 0.56],
      [0, 0.787],
      [0.33, 1],
    ]);
    car.add(
      s < 0 ? "rear.leftReflector" : "rear.rightReflector",
      "Reflector",
      lamp.at(0.5, 0.5, 18),
      ["black", "red"],
      (m) => {
        const panel = bevel(m, lamp, "black", 0, 26, 0.054, 0.181, 4, 1);
        fill(m, panel, "red", 26, 4);
      },
    );
  }
}

/** @param car - Resolved vehicle. No geometry is registered for absent pipes.
 * Fit a tucked single tip, mirrored pair, paired central outlets or two banks
 * of twins. Three radial steps model the projecting wall, rolled stainless lip
 * and returning black throat. Its floor is an opaque shadow plate. */
function pipes(car: Car): void {
  const layout = car.p.exhaust;
  if (layout === "none") return;
  const positions =
    layout === "centre"
      ? [-0.087, 0.087]
      : layout === "quad"
        ? [-0.769, -0.613, 0.613, 0.769]
        : layout === "dual"
          ? [-0.704, 0.704]
          : [-0.704];
  const rear = endPanel(car, -1);
  for (const [i, x] of positions.entries()) {
    const tip = socket(rear, x, 0.129, layout === "quad" ? 0.067 : 0.08, 0.09);
    car.add(
      "rear.pipe" + String(i + 1),
      "Tailpipe",
      tip.at(0.5, 0.5, 66),
      ["chrome", "black", "void"],
      (m) => {
        if (m.level === 2) {
          rings(m, tip, 8, 73, [
            ["chrome", 0.76, 98],
            ["void", 0, 94],
          ]);
          return;
        }
        rings(m, tip, m.level ? 10 : 20, 23, [
          ["black", 0.969, 83],
          ["chrome", 0.889, 101],
          ["chrome", 0.776, 97],
          ["black", 0.718, 56],
          ["void", 0, 56],
        ]);
      },
    );
  }
}

/** @param car - Resolved tuning package.
 * A splitter follows the radius of the nose while the diffuser is narrower
 * to clear the pipes. The trailing fences are true fins along Z. They sit
 * below the valance and stay within the lowest permitted floor clearance. */
function aero(car: Car): void {
  if (car.p.splitter) {
    const p = endPanel(car, 1);
    car.add("front.splitter", "Splitter", p.at(0, 0, 77), ["carbon", "black"], (m) => {
      const n = m.level === 2 ? 10 : m.level ? 16 : 26;
      // The lowest edge drops 32 mm from the bottom of the shell, with
      // stronger kick-up towards the outer fifth to meet the wheel deflectors.
      const point = (i: number, out: number, drop: number): V => {
        const u = 0.963 * ((2 * i) / n - 1),
          kick = Math.max(0, (Math.abs(u) - 0.76) * 0.17);
        const [x, y, z] = p.at(u, 0, out);
        return [x, y - drop + kick, z];
      };
      for (let i = 0; i < n; i++) {
        m.face(
          "carbon",
          [0, 1, 0],
          point(i, -39, 0),
          point(i, 126, 0.008),
          point(i + 1, 126, 0.008),
          point(i + 1, -39, 0),
        );
        m.face(
          "black",
          [0, 0, 1],
          point(i, 126, 0.008),
          point(i, 126, 0.032),
          point(i + 1, 126, 0.032),
          point(i + 1, 126, 0.008),
        );
        m.face(
          "carbon",
          [0, -1, 0],
          point(i, -39, 0.025),
          point(i + 1, -39, 0.025),
          point(i + 1, 126, 0.032),
          point(i, 126, 0.032),
        );
      }
      for (const i of [0, n])
        m.face(
          "carbon",
          [i ? 1 : -1, 0, 0],
          point(i, -39, 0),
          point(i, 126, 0.008),
          point(i, 126, 0.032),
          point(i, -39, 0.025),
        );
    });
  }
  if (!car.p.diffuser) return;
  const panel = crop(endPanel(car, -1), -0.511, 0.511, 0.005, 0.184);
  car.add("rear.diffuser", "Diffuser", panel.at(0.5, 0.5, 44), ["black", "carbon"], (m) => {
    const n = m.level === 2 ? 6 : 12;
    const floor = bevel(m, panel, "carbon", 19, 43, 0.046, 0.116, n, 2);
    fill(m, floor, "black", 43, n, 2);
    for (const u of [0.072, 0.199, 0.292, 0.708, 0.801, 0.928]) {
      const [x, y, z] = floor.at(u, 0, 63);
      m.box("carbon", [x, y + 0.009, z], [0.014, 0.077, 0.144]);
    }
  });
}

/** @param car - Resolved protection package. The guard follows a low
 * U-shape. Place the uprights in the painted gap between number plate and
 * side pockets. A low cross rail keeps the grille badge and lights legible. */
function guard(car: Car): void {
  if (!car.p.bullBar) return;
  const p = endPanel(car, 1);
  const rail: Paint = "trim";
  car.add("front.guard", "BullBar", p.at(0, 0.195, 146), [rail, "black"], (m) => {
    const n = m.level === 2 ? 6 : m.level ? 8 : 12;
    const join = (a: V, b: V) => {
      m.rod(rail, a, b, 0.029, n, false);
    };
    join(p.at(-0.404, 0.182, 154), p.at(0.404, 0.182, 154));
    for (const side of [-1, 1]) {
      const a = p.at(side * 0.404, 0.182, 154),
        b = p.at(side * 0.467, 0.234, 150),
        c = p.at(side * 0.467, 0.449, 132),
        d = p.at(side * 0.467, 0.487, 78);
      join(a, b);
      join(b, c);
      join(c, d);
      join(d, p.at(side * 0.467, 0.487, -9));
      m.rod("black", p.at(side * 0.404, 0.182, 7), a, 0.032, n);
    }
  });
}

/** @param car - Immutable assignment and job-local construction sink.
 * Build each independently configurable fitting at a stable assembly path.
 * The grille is the only owner of the shared inner headlamp boundary. All
 * remaining fittings depend on the measured shell, never on a preset name. */
export function fascia(car: Car): void {
  bumper(car, 1);
  bumper(car, -1);
  const inner = openings(car);
  lighting(car, inner);
  pipes(car);
  aero(car);
  guard(car);
}
