import type { Paint, Truck, V } from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import type { Plan } from "./plan";
import { press, ring, turns } from "./press";

/** @param t - Truck under construction. @param a - Occupant datums.
 * Support is the finished foam surface, not the centre of a cuboid.
 * Driver and passenger have separate pads with an open lever corridor.
 * A crew bench keeps two independent addressable seat cushions. */
function seats(t: Truck, a: Plan) {
  const { seatX, seatY, seatZ, floor, half, p } = a;
  const rows = p.crew ? 2 : 1;
  for (let row = 0; row < rows; row++)
    for (const s of [1, -1]) {
      const id = "cab." + (row ? (s > 0 ? "crewL" : "crewR") : s > 0 ? "driver" : "passenger");
      const w = row ? half - 0.18 : s > 0 ? 0.585 : half - 0.307;
      const x = seatX * s,
        z = seatZ - row * 1.027;
      t.add(id, "Seat", [x, seatY, z], ["frame", "gear"], (m) => {
        m.box(
          "frame",
          [x, (floor + seatY) / 2 - 0.048, z],
          [w - 0.107, seatY - floor - 0.096, 0.354],
        );
        if (!m.level)
          for (const j of [-1, 1])
            m.box("gear", [x + j * (w / 2 - 0.079), floor + 0.026, z], [0.066, 0.053, 0.455]);
      });
      t.add(id + ".pad", "SeatCushion", [x, seatY, z], ["seat"], (m) => {
        press(m, "seat", [x, seatY - 0.054, z + 0.04], [w, 0.108, 0.473], 0.046, 0);
        if (!m.level)
          for (let i = 0; i < p.pleats; i++) {
            const X = x + w * ((i + 0.5) / p.pleats - 0.5) * 0.94;
            m.rod("seat", [X, seatY, z - 0.121], [X, seatY, z + 0.208], 0.0045, 6, true, true);
          }
      });
      t.add(id + ".back", "SeatBack", [x, seatY + 0.218, z - 0.196], ["seat"], (m) => {
        press(m, "seat", [x, seatY + 0.219, z - 0.201], [w, 0.556, 0.111], 0.061);
        if (!m.level)
          for (let i = 0; i < p.pleats; i++) {
            const X = x + w * ((i + 0.5) / p.pleats - 0.5) * 0.937;
            m.rod(
              "seat",
              [X, seatY + 0.035, z - 0.146],
              [X, seatY + 0.419, z - 0.146],
              0.005,
              6,
              true,
              true,
            );
          }
      });
      if (p.headrests)
        t.add(
          id + ".headrest",
          "Headrest",
          [x, seatY + 0.605, z - 0.2],
          ["seat", "chrome"],
          (m) => {
            press(m, "seat", [x, seatY + 0.626, z - 0.208], [0.31, 0.174, 0.124], 0.047);
            for (const dx of [-0.081, 0.081])
              m.rod(
                "chrome",
                [x + dx, seatY + 0.41, z - 0.2],
                [x + dx, seatY + 0.629, z - 0.2],
                0.01,
              );
          },
          1,
        );
      if (p.floorMats)
        t.add(
          id + ".mat",
          "CabMat",
          [x, floor, z + 0.503],
          ["rubber"],
          (m) => {
            press(
              m,
              "rubber",
              [x, floor + 0.009, z + 0.506],
              [w - 0.031, 0.018, row ? 0.393 : 0.553],
              0.035,
              1,
            );
            if (!m.level)
              for (let i = -5; i <= 5; i++)
                m.box(
                  "rubber",
                  [x + 0.041 * i, floor + 0.02, z + 0.501],
                  [0.012, 0.006, row ? 0.331 : 0.486],
                );
          },
          1,
        );
    }
}

/** @param a - Vehicle blueprint in metres.
 * @returns Gauge centre X/Y and bezel radii. The wide prewar-inspired
 * fascia has individual clocks; the rounded and square clusters each
 * carry one large speedometer with flanking minor instruments. */
function clocks(a: Plan): V[] {
  const { p, belt, seatX: X } = a,
    Y = belt - 0.152;
  if (p.cluster === "distributed")
    return [
      [X, Y, 0.096],
      [X - 0.196, Y, 0.059],
      [X - 0.341, Y, 0.059],
      [X + 0.163, Y, 0.049],
      [X + 0.276, Y, 0.049],
    ];
  if (p.cluster === "binnacle")
    return [
      [X - 0.096, Y, 0.085],
      [X + 0.096, Y, 0.085],
      [X - 0.236, Y, 0.042],
      [X + 0.236, Y, 0.042],
    ];
  return [
    [X, Y, 0.092],
    [X - 0.143, Y + 0.045, 0.041],
    [X - 0.143, Y - 0.045, 0.041],
    [X + 0.143, Y + 0.045, 0.041],
    [X + 0.143, Y - 0.045, 0.041],
  ];
}

/** @param t - Shared owner. @param a - Painted steel or plastic dash.
 * Thin printed ticks live only on the gauge glass; dark housing and chrome
 * never contribute to the dashboard illumination channel. */
function instruments(t: Truck, a: Plan) {
  const { p, belt, cowl, half, seatX } = a;
  const face = cowl - 0.244,
    cluster = p.cluster;
  const metal: Paint = p.dash === "painted" ? "cab" : "dash";
  t.add(
    "cab.dash",
    "Dashboard",
    [0, belt - 0.18, face],
    [metal, "rubber", "black"],
    (m) => {
      press(m, metal, [0, belt - 0.208, face + 0.104], [2 * half - 0.15, 0.336, 0.208], 0.058);
      press(
        m,
        "rubber",
        [0, belt - 0.043, face + 0.099],
        [2 * half - 0.178, 0.029, 0.236],
        0.014,
        0,
      );
      if (cluster !== "distributed")
        press(
          m,
          "black",
          [seatX, belt - 0.152, face - 0.018],
          [cluster === "oval" ? 0.453 : 0.637, 0.244, 0.045],
          cluster === "oval" ? 0.119 : 0.034,
        );
      if (!m.level)
        for (const x of [-seatX, seatX])
          for (let i = -1; i <= 1; i++)
            m.box("black", [x, belt - 0.026, face + 0.12 + i * 0.019], [0.329, 0.006, 0.009]);
    },
    1,
  );
  for (const [i, [x, y, r]] of clocks(a).entries()) {
    const id = "cab.dash.dial" + String(i),
      z = face - (cluster === "distributed" ? 0.012 : 0.05);
    t.add(
      id,
      "Gauge",
      [x, y, z],
      ["chrome", "void", "head", "amber"],
      (m) => {
        m.rod("chrome", [x, y, z + 0.025], [x, y, z - 0.004], r, turns(m), true, true);
        m.rod("void", [x, y, z], [x, y, z - 0.007], r * 0.918, turns(m));
        const dial = (theta: number, scale: number, depth: number): V => [
          x + r * Math.sin(theta) * scale,
          y + r * Math.cos(theta) * scale,
          z - depth,
        ];
        if (p.dials && !m.level) {
          const n = r > 0.069 ? 36 : 12;
          for (let j = 0; j <= n; j++) {
            const theta = -2.27 + (j / n) * 4.54;
            m.rod(
              "head",
              dial(theta, j % 3 ? 0.749 : 0.568, 0.009),
              dial(theta, 0.833, 0.009),
              j % 3 ? 0.00104 : 0.00162,
              4,
            );
          }
        }
        m.rod(
          "amber",
          [x, y, z - 0.015],
          dial(((i % 3) - 1) * 1.007 + 0.596, 0.791, 0.015),
          0.00275,
          5,
        );
        m.rod("chrome", [x, y, z - 0.015], [x, y, z - 0.02], 0.009, 7);
      },
      1,
    );
  }
  t.add(
    "cab.dash.box",
    "LockerDoor",
    [-seatX, belt - 0.199, face],
    ["rubber", metal, "chrome"],
    (m) => {
      press(m, "rubber", [-seatX, belt - 0.211, face - 0.003], [0.606, 0.223, 0.011], 0.03);
      press(m, metal, [-seatX, belt - 0.211, face - 0.013], [0.593, 0.211, 0.016], 0.032);
      m.rod(
        "chrome",
        [-seatX, belt - 0.145, face - 0.019],
        [-seatX, belt - 0.145, face - 0.036],
        0.018,
        turns(m),
      );
    },
    1,
  );
  if (p.grab)
    t.add(
      "cab.dash.grab",
      "GrabRail",
      [-seatX, belt - 0.067, face],
      ["black", "chrome"],
      (m) => {
        for (const s of [-1, 1])
          m.rod(
            "chrome",
            [-seatX + s * 0.233, belt - 0.066, face],
            [-seatX + s * 0.233, belt - 0.066, face - 0.086],
            0.013,
          );
        m.rod(
          "black",
          [-seatX - 0.249, belt - 0.066, face - 0.086],
          [-seatX + 0.249, belt - 0.066, face - 0.086],
          0.017,
        );
      },
      1,
    );
  t.add(
    "cab.dash.switches",
    "InstrumentPanel",
    [0, belt - 0.188, face],
    ["black", "chrome", "head"],
    (m) => {
      for (let i = -2; i <= 2; i++) {
        const x = i * 0.053;
        m.rod("chrome", [x, belt - 0.28, face], [x, belt - 0.28, face - 0.019], 0.013);
        m.rod("black", [x, belt - 0.28, face - 0.016], [x, belt - 0.28, face - 0.05], 0.018);
      }
      if (p.radio) {
        m.box("black", [0, belt - 0.14, face - 0.013], [0.252, 0.096, 0.039]);
        m.box("head", [0, belt - 0.136, face - 0.035], [0.124, 0.022, 0.006]);
        for (const s of [-1, 1])
          m.rod(
            "chrome",
            [s * 0.091, belt - 0.141, face - 0.023],
            [s * 0.091, belt - 0.141, face - 0.058],
            0.019,
          );
      }
    },
    1,
  );
}

/** The wheel and both hand constraints use the same unit basis in the
 * 0.8/0.6 plane. The stationary column is a sibling, never a spoke.
 * @param t - Shared stock. @param a - Floor, footwell and wheel. */
function controls(t: Truck, a: Plan) {
  const { hub, seatX, floor, cowl, p } = a,
    [x, y, z] = hub;
  const rim = (q: number): V => [
    x + p.steering * Math.cos(q),
    y + 0.8 * p.steering * Math.sin(q),
    z + 0.6 * p.steering * Math.sin(q),
  ];
  t.add(
    "cab.column",
    "SteeringColumn",
    hub,
    ["gear", "black"],
    (m) => {
      m.rod("gear", [x, y - 0.369, z + 0.492], hub, 0.032, turns(m), true, true);
      m.rod("black", [x, y - 0.087, z + 0.116], hub, 0.048, turns(m), true, true);
      m.rod("black", [x, y - 0.058, z + 0.088], [x + 0.165, y + 0.019, z + 0.074], 0.009, 8);
    },
    1,
  );
  t.add("cab.wheel", "SteeringWheel", hub, ["black", "chrome"], (m) => {
    ring(m, "black", turns(m) * (m.level ? 1 : 2), rim, 0.0125);
    m.rod(
      "black",
      [x, y - 0.032, z + 0.043],
      [x, y + 0.021, z - 0.028],
      0.046,
      turns(m),
      true,
      true,
    );
    m.rod("chrome", [x, y + 0.021, z - 0.028], [x, y + 0.027, z - 0.036], 0.032, turns(m));
    if (!m.level)
      ring(
        m,
        "chrome",
        turns(m),
        (q) => [
          x + 0.136 * Math.cos(q),
          y + 0.8 * 0.136 * Math.sin(q) + 0.012,
          z + 0.6 * 0.136 * Math.sin(q) - 0.016,
        ],
        0.004,
      );
  });
  for (let i = 0; i < p.spokes; i++)
    t.add("cab.wheel.arm" + String(i), "SteeringSpoke", hub, ["black"], (m) => {
      m.beam(
        "black",
        hub,
        rim((i * Math.PI * 2) / p.spokes + (p.spokes === 3 ? Math.PI / 6 : Math.PI / 4)),
        0.026,
        0.015,
      );
    });
  for (let i = 0; i < p.shifters; i++) {
    const X = 0.099 - 0.114 * i,
      Z = cowl - 0.555 - i * 0.115,
      h = floor + (i ? 0.321 : 0.57);
    t.add(
      "cab.lever" + String(i),
      "GearLever",
      [X, floor, Z],
      ["rubber", "black", "chrome"],
      (m) => {
        for (let j = 0; j < 4; j++)
          m.rod(
            "rubber",
            [X, floor + j * 0.021, Z],
            [X, floor + j * 0.021 + 0.024, Z],
            0.054 - j * 0.007,
            8,
          );
        m.rod("chrome", [X, floor + 0.059, Z], [X, h, Z - 0.096], 0.009, 10);
        m.rod("black", [X, h - 0.032, Z - 0.096], [X, h + 0.025, Z - 0.096], 0.029, turns(m));
      },
      1,
    );
  }
  for (let i = -1; i <= 1; i++) {
    const X = seatX - i * 0.136;
    t.add(
      "cab.pedal" + String(i + 1),
      "Pedal",
      [X, floor + 0.148, cowl - 0.245],
      ["frame", "rubber"],
      (m) => {
        m.beam(
          "frame",
          [X, floor + 0.358, cowl - 0.115],
          [X, floor + 0.108, cowl - 0.296],
          0.023,
          0.025,
        );
        m.box("rubber", [X, floor + 0.102, cowl - 0.301], [0.086, 0.068, 0.031]);
      },
      1,
    );
  }
}

/** @param t - Authored inventory. @param a - Occupied cabin survey. */
export function interior(t: Truck, a: Plan) {
  seats(t, a);
  instruments(t, a);
  controls(t, a);
}
