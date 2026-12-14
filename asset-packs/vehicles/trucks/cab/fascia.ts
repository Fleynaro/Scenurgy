import type { Paint, Pen, Truck, V } from "../mesh";
import type { Drawing } from "./profile";
import type { Stock } from "./nose";
import { detail, mix, move } from "./profile";
import { press } from "./stamping";

/** @param t - Vehicle assembly. @param a - Cab drawing.
 * @param b - Front stock. @returns Nothing. The surround rises from the
 * bumper reveal towards the bonnet. A full-height traditional radiator
 * and a shallow closed electric nose use the same reserves for lighting. */
export function fascia(t: Truck, a: Drawing, b: Stock): void {
  const { p } = t,
    material: Paint = (
      { trim: "gear", chrome: "chrome", paint: "cab", contrast: "accent", black: "black" } as const
    )[p.grilleFinish];
  const id = "cab.grille",
    closed = p.grille === "sealed",
    h = (a.noseY - b.chin - 0.056) * (0.53 + 0.00435 * p.grilleHeight);
  const centre: V = [0, mix(b.chin, a.noseY, 0.51), 0.006];
  const rim = Math.min(0.065, 0.082 * h, 0.113 * b.grille);
  const width = b.grille - rim,
    height = h / 2 - rim;
  // The black perimeter is an actual stand-off gasket. Front stock is
  // curved, so the rear of the pocket extends through its deepest corner.
  t.add(id, "RadiatorGrille", centre, ["rubber", closed ? "cab" : "void"], (m) => {
    press(
      m,
      "rubber",
      move(centre, 0, 0, -0.049),
      [2 * b.grille + 0.023, h + 0.023, 0.16],
      2,
      b.corner * 0.66,
    );
    press(
      m,
      closed ? "cab" : "void",
      move(centre, 0, 0, 0.059),
      [2 * width, 2 * height, 0.027],
      2,
      b.corner * 0.64,
    );
  });
  t.add(id + ".rim", "GrilleFrame", centre, [material], (m) => {
    press(m, material, move(centre, 0, 0, 0.037), [2 * b.grille, h, 0.039], 2, b.corner * 0.67);
  });
  const n = p.grilleBars;
  if (!closed) {
    const cross = p.grille === "mesh" || p.grille === "utility";
    const vertical = p.grille === "vertical";
    for (const upright of cross ? [false, true] : [vertical]) {
      const count = upright && cross ? Math.min(24, Math.ceil((n * width) / height)) : n;
      for (let i = 0; i < count; i++) {
        const u = ((i + 0.5) * 2) / count - 1;
        const run = (upright ? height : width) * (0.968 - b.corner * 0.124 * u ** 8);
        const pitch = ((upright ? width : height) * 2) / count;
        const thin = p.grille === "mesh",
          blade = Math.min(
            thin ? 0.012 : 0.072,
            pitch * (thin ? 0.17 : p.grille === "utility" ? 0.54 : 0.4),
          );
        const c = move(
          centre,
          upright ? width * u : 0,
          upright ? 0 : height * u,
          upright && cross ? 0.091 : 0.078,
        );
        const finish = thin ? "gunmetal" : p.grille === "utility" ? "cab" : material;
        const key = id + (upright ? ".upright" : ".slat") + String(i);
        // A narrow bevel along each upper edge catches the studio light
        // without spending a rounded prism on every blade in a dense mesh.
        t.add(
          key,
          "GrilleBlade",
          c,
          [finish, "steel"],
          (m) => {
            m.box(finish, c, upright ? [blade, 2 * run, 0.024] : [2 * run, blade, 0.028]);
            if (m.level === 0 && !thin)
              m.box(
                "steel",
                move(c, upright ? blade * 0.36 : 0, upright ? 0 : blade * 0.36, 0.014),
                upright ? [blade * 0.18, 2 * run, 0.005] : [2 * run, blade * 0.18, 0.005],
              );
          },
          upright && cross ? 1 : 2,
        );
      }
    }
    if (p.grille === "split")
      t.box(id + ".divider", "GrilleFrame", "cab", move(centre, 0, 0, 0.09), [
        0.12 * width,
        h,
        0.044,
      ]);
  }
  if (p.cabBadge) {
    const z = 0.132,
      y = centre[1] + height * 0.28,
      s = Math.min(0.119, width * 0.36, height * 0.4);
    t.add(
      id + ".crest",
      "Emblem",
      [0, y, z],
      ["chrome", "black", "accent"],
      (m) => {
        // Two nested lozenges and opposing wings make an original badge,
        // avoiding text textures or a manufacturer's word mark.
        for (const side of [-1, 1]) {
          m.beam("chrome", [0, y - s * 0.51, z], [s * side * 0.77, y + s * 0.22, z], 0.03, 0.024);
          m.beam(
            "chrome",
            [s * side * 0.77, y + s * 0.22, z],
            [s * side * 1.37, y + s * 0.22, z],
            0.034,
            0.023,
          );
        }
        m.rod("black", [0, y, z - 0.066], [0, y, z + 0.012], s * 0.59, 4);
        m.rod("chrome", [0, y, z + 0.01], [0, y, z + 0.025], s * 0.48, 4);
        m.rod("accent", [0, y, z + 0.024], [0, y, z + 0.029], s * 0.29, 4);
      },
      1,
    );
  }
  if (p.lightBar) {
    const c: V = [0, centre[1] - height * 0.55, 0.128];
    t.add("cab.daylight", "LightBar", c, ["black", "head"], (m) => {
      m.box("black", c, [width * 1.92, 0.043, 0.065]);
      m.box("head", move(c, 0, 0, 0.033), [width * 1.88, 0.019, 0.011]);
    });
  }
  bumper(t, a, b);
  for (const side of [-1, 1]) lamp(t, a, b, side);
}

/** @param m - Requested representation. @param c - Front lens centre.
 * @param r - Outer reflector radius. @param paint - Optical finish.
 * @returns Nothing. A recessed reflector and a luminous central lens
 * leave three concentric rings in front view even when power is off. */
export function projector(m: Pen, c: V, r: number, paint: Paint): void {
  const k = detail(m, 24, 12, 7);
  m.rod("chrome", move(c, 0, 0, -0.082), c, r, k);
  m.rod("black", c, move(c, 0, 0, 0.009), r * 0.89, k);
  m.rod(paint, move(c, 0, 0, 0.009), move(c, 0, 0, 0.016), r * 0.735, k);
  if (m.level === 0) m.rod("chrome", move(c, 0, 0, 0.016), move(c, 0, 0, 0.021), r * 0.19, k);
}

/** @param t - Powered unit. @param a - Cab drawing.
 * @param b - Shared grille clearance. @param s - Signed side.
 * @returns Nothing. Choose the available lamp well after the radiator,
 * with the direction indicator occupying its own edge of the pocket. */
function lamp(t: Truck, a: Drawing, b: Stock, s: number): void {
  const { p } = t,
    id = s < 0 ? "cab.left.lamp" : "cab.right.lamp";
  const round = p.lights === "round" || p.lights === "twin",
    vertical = p.lights === "vertical";
  const k = 0.7 + 0.0028 * p.lampSize;
  const w = (b.half - b.grille) * 0.915 * k * (vertical ? 0.69 : 1);
  const h =
    (a.base - b.chin) * k * (vertical ? 0.93 : round ? 0.79 : p.lights === "blade" ? 0.42 : 0.58);
  const c: V = [s * mix(b.grille, b.half, 0.504), mix(b.chin, a.base, 0.526), 0.017];
  t.add(id, "Headlamp", c, ["black", "gear"], (m) => {
    const shape = round ? 0.96 : 0.37;
    press(m, "gear", move(c, 0, 0, -0.028), [w, h, 0.159], 2, shape);
    press(m, "black", move(c, 0, 0, 0.049), [w * 0.91, h * 0.88, 0.034], 2, shape);
  });
  const count = p.lights === "matrix" ? 4 : p.lights === "twin" || vertical ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const t0 = (i + 0.5) / count - 0.5;
    const q = move(
      c,
      s * w * (vertical ? 0 : 0.75 * t0),
      h * (vertical ? t0 * 0.72 : 0.045),
      0.078,
    );
    t.add(id + ".lens" + String(i), "Projector", q, ["chrome", "black", "head"], (m) => {
      if (round || p.lights === "matrix") {
        projector(m, q, Math.min((w * 0.354) / count, h * 0.3), "head");
      } else {
        const width = w * (vertical ? 0.48 : 0.71),
          height = h * (vertical ? 0.22 : p.lights === "blade" ? 0.16 : 0.44);
        press(m, "chrome", q, [width, height, 0.03], 2, 0.38);
        press(m, "head", move(q, 0, 0, 0.016), [width * 0.923, height * 0.8, 0.013], 2, 0.37);
      }
    });
  }
  const turn = move(c, 0, -0.307 * h, 0.071);
  t.add(id + ".turn", "Indicator", turn, ["amber"], (m) => {
    m.box("amber", turn, [0.57 * w, 0.092 * h, 0.019]);
  });
  if (!round && !vertical) {
    const light = move(c, 0, 0.326 * h, 0.074);
    t.add(id + ".brow", "RunningLight", light, ["head"], (m) => {
      m.box("head", light, [w * 0.774, h * 0.074, 0.019]);
      m.box("head", move(light, s * w * 0.38, -h * 0.14, 0), [0.016, h * 0.292, 0.019]);
    });
  }
}

/** @param t - Assembly. @param a - Cab profile. @param b - Width and
 * overhang. @returns Nothing. The guard clears the bumper face, with
 * brackets connecting both upright rails back into the lower crossmember. */
function bumper(t: Truck, a: Drawing, b: Stock): void {
  const { p } = t,
    id = "cab.bumper",
    y = b.low + b.bumperHeight / 2,
    z = b.overhang;
  const paint: Paint = (
    { paint: "cab", steel: "steel", chrome: "chrome", black: "black", contrast: "accent" } as const
  )[p.bumper];
  // The rear edge follows the steering clearance instead of a fixed
  // bumper depth. A van with 120 mm of overhang ahead of its tread must
  // retain the same clearance as a tractor with a deep wraparound bumper.
  const c: V = [0, y, (z + b.cheek) / 2];
  t.add(id, "Bumper", c, [paint], (m) => {
    press(m, paint, c, [b.half * 2.018, b.bumperHeight, z - b.cheek], 2, 0.63);
  });
  // A recessed load path bridges the curved lamp panel and bumper.
  // At the centre the two gussets slope up to the ends of the frame
  // rails. Outboard they stay in front of the steering envelope.
  const run = -b.cheek;
  for (const s of [-1, 1]) {
    const key = id + (s < 0 ? ".mountL" : ".mountR");
    const x = (s * t.d.width * p.frameWidth) / 200;
    const start: V = [x, y, 0];
    t.add(key, "BumperMount", start, ["frame", a.lower], (m) => {
      m.beam("frame", start, [x, a.base - 0.065, -0.261], 0.121, 0.127);
      m.box(
        a.lower,
        [s * (b.half - 0.106), b.chin, -run / 2],
        [0.196, Math.min(0.238, b.bumperHeight), run * 0.965],
      );
    });
    // A separate amber side marker sits clear of the rounded front corner.
    if (p.sideMarkers && run > 0.14)
      t.add(
        key + ".marker",
        "Reflector",
        [s * b.half, y, -run * 0.51],
        ["black", "amber"],
        (m) => {
          m.box("black", [s * (b.half + 0.011), y, -run * 0.51], [0.026, 0.058, 0.115]);
          m.box("amber", [s * (b.half + 0.024), y, -run * 0.51], [0.012, 0.039, 0.088]);
        },
        1,
      );
  }
  const slot: V = [0, y, z + 0.009];
  t.add(id + ".intake", "AirIntake", slot, ["void", "gunmetal"], (m) => {
    press(m, "void", slot, [1.31 * b.half, b.bumperHeight * 0.59, 0.053], 2, 0.67);
    if (m.level !== 2)
      for (const s of [-1, 1])
        m.box("gunmetal", move(slot, 0, b.bumperHeight * 0.096 * s, 0.029), [
          1.26 * b.half,
          b.bumperHeight * 0.046,
          0.019,
        ]);
  });
  for (const s of [-1, 1]) {
    if (p.fogLights) {
      const q: V = [s * b.half * 0.828, y, z + 0.026];
      t.add(
        id + (s < 0 ? ".fogL" : ".fogR"),
        "FogLamp",
        q,
        ["chrome", "head", "black"],
        (m) => {
          projector(m, q, Math.min(0.092, b.bumperHeight * 0.31), "head");
        },
        1,
      );
    }
    t.box(
      id + (s < 0 ? ".capL" : ".capR"),
      "BumperMoulding",
      "rubber",
      [s * b.half * 0.48, b.low + 0.008, z - 0.029],
      [b.half * 0.98, 0.055, 0.11],
    );
  }
  if (p.plate) {
    const centre = move(slot, 0, 0, 0.045),
      w = Math.min(0.49, 0.49 * b.half);
    t.add(id + ".plate", "RegistrationPlate", centre, ["white", "black", "blue"], (m) => {
      m.box("black", centre, [w + 0.02, 0.139, 0.022]);
      m.box("white", move(centre, 0, 0, 0.013), [w, 0.12, 0.008]);
      if (m.level === 0) {
        m.box("blue", move(centre, -w * 0.444, 0, 0.019), [w * 0.101, 0.12, 0.008]);
        // Conventional seven-segment bit masks. Read six decimal places
        // from the seeded serial instead of consulting a global RNG.
        const masks = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
        const strokes = [
          [0, 1],
          [1, 0.5],
          [1, -0.5],
          [0, -1],
          [-1, -0.5],
          [-1, 0.5],
          [0, 0],
        ] as const;
        for (let i = 0; i < 6; i++) {
          const mask = masks[Math.floor(t.seed / 10 ** i) % 10] ?? 0;
          for (const [j, [x, h]] of strokes.entries())
            if (mask & (1 << j))
              m.box(
                "black",
                move(centre, w * (0.399 - 0.14 * i + x * 0.04), h * 0.037, 0.019),
                x ? [0.009, 0.037, 0.004] : [w * 0.082, 0.01, 0.004],
              );
        }
      }
    });
  }
  if (p.guard === "none") return;
  const high = mix(b.chin, a.noseY, p.guard === "ladder" ? 0.79 : 0.53),
    x = 0.58 * b.half;
  t.add(id + ".guard", "BullBar", [0, y, z + 0.113], ["steel"], (m) => {
    for (const sign of [-1, 1]) {
      m.rod("steel", [sign * x, y, z], [sign * x, y, z + 0.121], 0.051, 8);
      m.rod(
        "steel",
        [sign * x, y, z + 0.121],
        [sign * x, high, z + 0.121],
        0.04,
        detail(m, 12, 7, 5),
      );
    }
  });
  const rows = p.guard === "ladder" ? 4 : 1;
  for (let i = 0; i < rows; i++) {
    const y0 = mix(high, b.chin, i / rows),
      w = x * (p.guard === "ladder" ? 1.38 : 1);
    t.add(id + ".guard.rail" + String(i), "GuardRail", [0, y0, z + 0.121], ["chrome"], (m) => {
      m.rod("chrome", [-w, y0, z + 0.121], [w, y0, z + 0.121], 0.034, detail(m, 12, 7, 5));
    });
  }
}
