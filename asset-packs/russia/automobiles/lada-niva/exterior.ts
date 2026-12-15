import { curveSamples, type Car, type V } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { NivaParameters } from "./parameters";

/** @param car - Body frame. @param front - Front plate faces +Z.
 * @param parent - The early high-sill plate is fixed; on the low-sill
 * version it must leave with the hatch and stay upright after closing. */
function plate(car: Car, front: boolean, parent: string) {
  const s = front ? 1 : -1,
    h = (front ? 0.499 : 0.702) + car.p.height - 1.589,
    z = front ? 1.868 : -1.77;
  const point = (x: number, y: number, t: number): V => [s * x, h + y, z + s * t];
  car.add(
    parent + ".plate",
    "RegistrationPlate",
    point(0, 0, 0),
    ["black", "white"],
    (m) => {
      m.box("black", point(0, 0, -0.014), [0.476, 0.11, 0.028]);
      m.box("white", point(0, 0, 0.002), [0.462, 0.098, 0.004]);
      if (m.level) return;
      const bars = [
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
      const glyphs = [
        "012456",
        ...Array.from(String(car.seed % 1000).padStart(3, "0"), (d) => bars[Number(d)] ?? ""),
        "12456",
        "0345",
        "12",
        "02356",
        "012",
      ];
      for (const [i, code] of glyphs.entries()) {
        const x = (i - 4) * 0.049;
        for (const digit of code) {
          const j = Number(digit),
            horizontal = j % 3 === 0;
          const dx = horizontal ? 0 : j < 3 ? 0.014 : -0.014;
          const y = horizontal
            ? j === 0
              ? 0.029
              : j === 6
                ? 0
                : -0.029
            : j === 1 || j === 5
              ? 0.015
              : -0.015;
          const pt = (a: number, b: number) =>
            point(
              x + dx + a * (horizontal ? 0.016 : 0.003),
              y + b * (horizontal ? 0.003 : 0.013),
              0.0048,
            );
          m.face("black", [0, 0, s], pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1));
        }
      }
    },
    2,
  );
}
/** @param car - Registered exterior. @param p - Light and gate variant.
 * Keep front lamps in independent damage groups. The side facing radius
 * sets the five-degree rake of the round reflector and trim. */
export function frontAndRear(car: Car, p: NivaParameters) {
  const rise = p.ride / 1000,
    low = p.tail === "low";
  const at = (x: number, y: number, z: number): V => [x, y + rise, z];
  if (p.plate) {
    plate(car, true, "nosePanel");
    plate(car, false, low ? "boot" : "tailPanel");
  }
  car.add("nosePanel.screen", "RadiatorGrille", at(0, 0.69, 1.692), ["void"], (m) => {
    m.box("void", at(0, 0.69, 1.692), [1.409, 0.248, 0.026]);
    m.box("void", at(0, 0.692, 1.744), [0.862, 0.235, 0.012]);
  });
  for (const [sign, side] of [
    [1, "left"],
    [-1, "right"],
  ] as const) {
    const front = "front." + side,
      rear = "rear." + side;
    const pole = (t: number): V => at(sign * (0.572 + 0.087 * t), 0.69, 1.722 + 0.996 * t);
    car.add(front, "Headlamp", pole(0), ["black", "chrome", "head", "reflector", "white"], (m) => {
      const n = curveSamples(m, [18, 24, 32, 44], [12, 16, 20, 24], 10);
      m.rod("black", pole(-0.034), pole(0.008), 0.106, n);
      m.rod("chrome", pole(0.0078), pole(0.014), 0.097, n);
      m.rod("head", pole(0.0137), pole(0.02), 0.089, n);
      if (m.level) return;
      // The unlit chrome bowl and neutral flutes remain visible independently of filament power.
      m.rod("reflector", pole(0.0201), pole(0.0221), 0.04, n >> 1);
      m.rod("white", pole(0.0222), pole(0.023), 0.014, n >> 1);
      for (let k = -4; k <= 4; k++) {
        const q = Math.sqrt(0.084 ** 2 - (0.017 * k) ** 2),
          u = pole(0.0205);
        const stop = (dy: number): V => [u[0] + 0.017 * k, u[1] + dy, u[2] - 0.001485 * sign * k];
        m.rod("white", stop(-q), stop(q), 0.0018, 4, false);
      }
    });
    car.add(
      front + ".signal",
      "Indicator",
      at(sign * 0.57, 0.878, 1.71),
      ["black", "amber", "reflector"],
      (m) => {
        // Outer half is amber. Two shorter segments follow the rounded wings.
        for (const [i, paint] of (["reflector", "amber"] as const).entries()) {
          const x = 0.508 + 0.107 * i,
            z = 1.736 - i * 0.021;
          m.box("black", at(sign * x, 0.878, z - 0.032), [0.125, 0.087, 0.061]);
          m.box(paint, at(sign * x, 0.878, z), [0.103, 0.063, 0.008]);
        }
      },
    );
    car.add(
      front + ".repeater",
      "Indicator",
      at(sign * 0.797, 0.884, 1.496),
      ["amber", "black"],
      (m) => {
        m.box("black", at(sign * 0.783, 0.884, 1.496), [0.031, 0.048, 0.124]);
        m.box("amber", at(sign * 0.8, 0.884, 1.496), [0.008, 0.038, 0.115]);
      },
      1,
    );
    if (p.fogLights)
      car.add(
        "front." + side + "Fog",
        "FogLamp",
        at(sign * 0.39, 0.627, 1.809),
        ["black", "fog"],
        (m) => {
          const n = curveSamples(m, [12, 16, 24, 32], [8, 12, 12, 16], 8);
          m.box("black", at(sign * 0.39, 0.566, 1.81), [0.04, 0.072, 0.037]);
          m.rod("black", at(sign * 0.39, 0.63, 1.768), at(sign * 0.39, 0.63, 1.839), 0.068, n);
          m.rod("fog", at(sign * 0.39, 0.63, 1.838), at(sign * 0.39, 0.63, 1.845), 0.06, n);
        },
      );
    const y = low ? 0.755 : 0.704,
      x = low ? 0.611 : 0.469;
    const w = low ? 0.14 : 0.365,
      h = low ? 0.266 : 0.127;
    car.add(rear, "TailLamp", at(sign * x, y, -1.757), ["black"], (m) => {
      m.box("black", at(sign * x, y, -1.744), [w + 0.018, h + 0.016, 0.072]);
    });
    // Separate circuits even when four cells share a common rubber surround.
    for (const [key, kind, f, width, paint] of [
      ["reverse", "ReverseLamp", 0.132, 0.264, "reflector"],
      ["stop", "StopLamp", 0.45, 0.372, "red"],
      ["turn", "Indicator", 0.736, 0.2, "amber"],
      ["marker", "TailLamp", 0.918, 0.164, "red"],
    ] as const) {
      const cx = x + (low ? 0 : w * (f - 0.5)),
        cy = y + (low ? h * (f - 0.5) : 0);
      const centre = at(sign * cx, cy, -1.785);
      car.add(rear + "." + key, kind, centre, [paint], (m) => {
        const a = low ? w : w * width - 0.002;
        const b = low ? h * width - 0.002 : h;
        m.box(paint, centre, [a, b, 0.011]);
        // Slight prisms along each lens catch the sky without painting a baked hotspot.
        if (!m.level)
          for (const signY of [-1, 0, 1]) {
            const edge = (side: number, vertical: number): V =>
              at(
                sign * cx + a * 0.47 * side,
                cy + b * (signY * 0.255 + vertical * 0.051),
                -1.7906 - 0.002 * (1 - Math.abs(vertical)),
              );
            for (const dy of [-1, 1])
              m.face(
                paint,
                [0, dy * 0.43, -0.9],
                edge(-1, 0),
                edge(1, 0),
                edge(1, dy),
                edge(-1, dy),
              );
          }
      });
    }
    if (p.mudFlaps)
      car.add(
        side + "Flap",
        "MudFlap",
        at(sign * 0.707, 0.312, -1.422),
        ["rubber", "disc"],
        (m) => {
          m.box("rubber", at(sign * 0.707, 0.32, -1.422), [0.22, 0.304, 0.022], 0.035);
          if (!m.level)
            for (const gap of [-0.071, 0, 0.071])
              m.box("disc", at(sign * 0.707 + gap, 0.429, -1.439), [0.01, 0.01, 0.009]);
        },
        1,
      );
  }
}
/** @param car - Painted shell. @param p - Coachwork equipment.
 * Roof fittings clear the raised gate. The C-post vents lie on the
 * measured fall-away of the quarter rather than on a vertical box. */
export function equipment(car: Car, p: NivaParameters) {
  const lift = p.ride / 1000;
  badges(car, lift);
  const at = (x: number, y: number, z: number): V => [x, y + lift, z];
  for (const [s, name] of [
    [1, "left"],
    [-1, "right"],
  ] as const) {
    if (p.sill !== "none")
      car.add(
        name + "Sill",
        "RockerPanel",
        at(s * 0.797, 0.388, 0.08),
        ["black", "chrome"],
        (m) => {
          m.box(
            p.sill === "black" ? "black" : "chrome",
            at(s * 0.8, 0.388, 0.08),
            [0.046, 0.049, 1.28],
          );
        },
      );
    car.add(
      name + "Vent",
      "QuarterVent",
      at(s * 0.694, 1.245, -1.39),
      ["black"],
      (m) => {
        for (let i = 0; i < 3; i++) {
          const pt = (dy: number): V =>
            at(s * (0.721 - 0.244 * dy), 1.163 + dy, -1.412 + 0.52 * dy);
          m.rod("black", pt(0.073 * i), pt(0.073 * i + 0.054), 0.011, 6);
        }
      },
      1,
    );
    if (p.rack !== "none")
      car.add(name + "Rail", "RoofRail", at(s * 0.493, 1.599, -0.515), ["black", "trim"], (m) => {
        const steps = curveSamples(m, [6, 10, 12, 16], [6, 6, 8, 10], 5);
        m.rod("trim", at(s * 0.493, 1.64, -1.129), at(s * 0.493, 1.64, 0.118), 0.02, steps);
        for (const z of [-1.055, -0.536, 0.051])
          m.box("black", at(s * 0.493, 1.572, z), [0.057, 0.149, 0.071]);
      });
  }
  if (p.rack === "basket")
    car.add("basket", "RoofBasket", at(0, 1.681, -0.509), ["black"], (m) => {
      for (let j = 0; j <= 8; j++)
        m.box("black", at(0, 1.667, -1.142 + j * 0.159), [1.19, 0.025, 0.032]);
      for (const s of [-1, 1]) {
        m.box("black", at(s * 0.582, 1.743, -0.506), [0.037, 0.037, 1.306]);
        m.box("black", at(0, 1.743, -0.506 + s * 0.636), [1.16, 0.037, 0.037]);
        for (const z of [-1.142, -0.506, 0.13])
          m.box("black", at(s * 0.582, 1.702, z), [0.021, 0.089, 0.021]);
      }
    });
  if (p.rearWiper)
    car.add(
      "boot.wiper",
      "Wiper",
      at(0, 1.018, -1.724),
      ["black", "gunmetal"],
      (m) => {
        m.rod("black", at(0, 1.011, -1.692), at(0, 1.011, -1.747), 0.021, 10);
        m.rod("gunmetal", at(0, 1.011, -1.743), at(-0.297, 1.206, -1.594), 0.01, 8);
        m.rod("black", at(-0.45, 1.321, -1.488), at(-0.137, 1.089, -1.697), 0.014, 6);
      },
      1,
    );
  if (p.demister)
    car.add(
      "boot.heater",
      "RearDefroster",
      at(0, 1.249, -1.55),
      ["gunmetal"],
      (m) => {
        for (let i = 0; i < 8; i++) {
          const h = 1.092 + 0.04 * i;
          const pt = (x: number) => at(x, h, -1.654 + 0.663 * (h - 1.092) + 0.13 * x * x);
          for (let j = -3; j < 3; j++)
            m.rod("gunmetal", pt(j * 0.148), pt((j + 1) * 0.148), 0.0006, 3, false);
        }
      },
      0,
    );
  if (p.vents)
    car.add(
      "bonnet.slots",
      "HoodVent",
      at(0, 1.056, 0.837),
      ["black"],
      (m) => {
        for (let j = 0; j < p.vents; j++) {
          const x = (j - (p.vents - 1) / 2) * 0.026;
          m.box("black", at(x, 1.053 - 0.071 * x * x, 0.849), [0.013, 0.008, 0.125]);
        }
      },
      1,
    );
}
/** Raised, paint-independent die-cut nameplate. The strokes are shared by
 * both 4x4 quarter emblems and the liftgate. Work in millimetre-sized
 * picture cells to keep fine letters legible without a texture atlas.
 * @param car - Registered coachwork.
 * @param lift - Offset of the sprung body in metres. */
function badges(car: Car, lift: number) {
  const glyphs = {
    L: "06 00 40",
    A: "00 26 40 / 11 31",
    D: "00 06 36 45 41 30 00",
    4: "06 02 42 / 36 30",
    x: "04 40 / 00 44",
  };
  const legend = (id: string, centre: V, right: V, badge: string, scale: number) => {
    const point = (u: number, v: number, w: number): V => [
      centre[0] + right[0] * u - right[2] * w,
      centre[1] + lift + v,
      centre[2] + right[2] * u + right[0] * w,
    ];
    car.add(
      id,
      "Emblem",
      point(0, 0, 0),
      ["black", "white"],
      (m) => {
        const end = (scale * (badge.length * 6 + 6)) / 2;
        m.rod(
          "black",
          point(-end, 0, -0.002),
          point(end, 0, -0.002),
          scale * 5.45,
          m.level ? 5 : 10,
        );
        if (m.level) return;
        for (let i = 0; i < badge.length; i++) {
          const c = badge.charAt(i);
          if (c === " ") continue;
          for (const path of glyphs[c as keyof typeof glyphs].split(" / ")) {
            let last: V | undefined;
            for (const pin of path.split(" ")) {
              const q = point(
                scale * (6 * i + Number(pin[0]) + 1 - 3 * badge.length),
                scale * (Number(pin[1]) - 3),
                scale * 5.6,
              );
              if (last) m.rod("white", last, q, scale * 0.5, 4, false);
              last = q;
            }
          }
        }
      },
      1,
    );
  };
  legend("boot.mark", [0, 0.895, -1.786], [-1, 0, 0], "LADA  4x4", 0.00565);
  for (const s of [-1, 1]) {
    legend(
      (s > 0 ? "left" : "right") + "Mark",
      [s * 0.79, 0.857, -1.49],
      [-0.14, 0, -s * 0.99],
      "4x4",
      0.00356,
    );
  }
}
