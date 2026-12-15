import {
  curveSamples,
  type Car,
  type Paint,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { NivaParameters } from "./parameters";

/** @param car - Full-size shell. @param p - Service equipment.
 * A short longitudinal four with the spare tucked high over the left
 * inner wing. Keep its tread inside the opening and above the suspension
 * dome. The other wing carries the battery and washer bottle. */
export function underBonnet(car: Car, p: NivaParameters) {
  const at = (x: number, y: number, z: number): V => [x, y + p.ride / 1000, z];
  car.add("engineBay", "EngineBay", at(0, 0.664, 1.19), ["gunmetal", "body", "rubber"], (m) => {
    m.box("gunmetal", at(0, 0.552, 1.213), [0.809, 0.049, 0.938]);
    m.box("gunmetal", at(0, 0.785, 0.773), [1.384, 0.479, 0.066]);
    for (const s of [-1, 1]) {
      m.box("body", at(s * 0.669, 0.85, 1.21), [0.049, 0.241, 0.924]);
      m.box("gunmetal", at(s * 0.499, 0.805, 1.174), [0.36, 0.054, 0.746]);
      m.box("rubber", at(s * 0.654, 0.954, 1.175), [0.029, 0.021, 0.838]);
    }
    m.box("gunmetal", at(0, 0.754, 1.659), [1.389, 0.405, 0.041]);
  });
  car.add(
    "engineBay.block",
    "EngineBlock",
    at(-0.096, 0.709, 1.168),
    ["gunmetal", "disc", "black"],
    (m) => {
      m.box("gunmetal", at(-0.09, 0.707, 1.172), [0.324, 0.288, 0.589]);
      m.box("disc", at(-0.09, 0.857, 1.172), [0.349, 0.085, 0.636]);
      m.box("black", at(-0.09, 0.827, 1.494), [0.25, 0.208, 0.036]);
      if (!m.level) {
        for (let j = 0; j < 4; j++)
          m.box("disc", at(-0.096, 0.669 + j * 0.031, 1.166), [0.346, 0.009, 0.534]);
        const n = curveSamples(m, [8, 12, 16, 24], [6, 8, 8, 12], 6);
        for (const y of [0.681, 0.846])
          m.rod("disc", at(-0.093, y, 1.509), at(-0.093, y, 1.534), 0.06, n);
      }
    },
    1,
  );
  const cover: Paint =
    p.engineCover === "black" ? "black" : p.engineCover === "painted" ? "body" : "disc";
  car.add(
    "engineBay.cover",
    "EngineCover",
    at(-0.044, 0.923, 1.151),
    [cover, "rubber", "chrome"],
    (m) => {
      m.box(cover, at(-0.044, 0.928, 1.16), [0.193, 0.062, 0.534]);
      if (m.level) return;
      for (let j = 0; j < 5; j++)
        m.box(cover, at(-0.094 + j * 0.025, 0.963, 1.165), [0.009, 0.01, 0.294]);
      m.rod("rubber", at(-0.042, 0.956, 1.364), at(-0.042, 0.984, 1.364), 0.034, 16);
      for (const side of [-1, 1])
        for (let j = 0; j < 5; j++) {
          const x = -0.044 + side * 0.084,
            z = 0.925 + j * 0.118;
          m.rod("chrome", at(x, 0.957, z), at(x, 0.966, z), 0.007, 6);
        }
    },
    1,
  );
  car.add(
    "engineBay.intake",
    "AirCleaner",
    at(-0.31, 0.934, 1.225),
    ["black", "trim", "plastic"],
    (m) => {
      const n = curveSamples(m, [12, 20, 28, 40], [8, 12, 16, 16], 6);
      if (p.intake === "box") {
        m.box("black", at(-0.301, 0.913, 1.192), [0.252, 0.118, 0.301]);
        if (!m.level)
          for (let j = 0; j < 8; j++)
            m.box("plastic", at(-0.301, 0.977, 1.08 + j * 0.03), [0.221, 0.011, 0.015]);
      } else {
        const r = p.intake === "round" ? 0.156 : 0.118;
        m.rod("black", at(-0.314, 0.862, 1.191), at(-0.314, 0.971, 1.191), r, n);
        m.rod("trim", at(-0.314, 0.969, 1.191), at(-0.314, 0.977, 1.191), r * 0.92, n);
        m.rod("black", at(-0.314, 0.976, 1.191), at(-0.314, 0.98, 1.191), r * 0.89, n);
        m.rod("trim", at(-0.314, 0.978, 1.191), at(-0.314, 0.99, 1.191), 0.015, 8);
      }
      m.rod("plastic", at(-0.314, 0.894, 1.263), at(-0.48, 0.887, 1.438), 0.033, n);
    },
    1,
  );
  car.add(
    "engineBay.battery",
    "VehicleBattery",
    at(-0.526, 0.886, 0.939),
    ["carbon", "black", "brake", "disc"],
    (m) => {
      m.box("black", at(-0.526, 0.882, 0.943), [0.199, 0.126, 0.221]);
      m.box("carbon", at(-0.526, 0.951, 0.943), [0.211, 0.017, 0.232]);
      for (const k of [-1, 1]) {
        m.box(
          k === 1 ? "brake" : "disc",
          at(-0.578, 0.965, 0.943 + k * 0.083),
          [0.044, 0.02, 0.037],
        );
        if (!m.level)
          m.rod(
            "black",
            at(-0.578, 0.967, 0.943 + k * 0.083),
            at(-0.612, 0.891, 0.943 + k * 0.124),
            0.007,
            6,
          );
      }
    },
    1,
  );
  car.add(
    "engineBay.coolant",
    "CoolantReservoir",
    at(-0.56, 0.891, 1.22),
    ["white", "black"],
    (m) => {
      m.box("white", at(-0.56, 0.895, 1.22), [0.111, 0.133, 0.177]);
      m.rod("black", at(-0.56, 0.959, 1.213), at(-0.56, 0.979, 1.213), 0.033, m.level ? 8 : 14);
    },
    1,
  );
  car.add(
    "engineBay.radiator",
    "VehicleRadiator",
    at(0, 0.764, 1.597),
    ["black", "disc", "rubber"],
    (m) => {
      m.box("black", at(0, 0.767, 1.598), [0.864, 0.359, 0.057]);
      m.box("disc", at(0, 0.944, 1.598), [0.84, 0.029, 0.062]);
      m.rod("rubber", at(-0.284, 0.928, 1.585), at(-0.25, 0.844, 1.447), 0.022, 8);
      if (!m.level)
        for (let k = -10; k <= 10; k++)
          m.box("disc", at(0.038 * k, 0.75, 1.563), [0.006, 0.28, 0.017]);
    },
    1,
  );
  car.add(
    "engineBay.ignition",
    "PowerHarness",
    at(-0.178, 0.939, 1.019),
    ["black", "brake", "gunmetal"],
    (m) => {
      const d = at(-0.225, 0.94, 0.884);
      m.rod("black", at(-0.225, 0.82, 0.884), d, 0.044, 12);
      for (let i = 0; i < 4; i++) {
        const a = at(-0.12 + 0.013 * i, 0.977, 0.934 + 0.11 * i);
        const b = at(-0.209 + 0.012 * i, 0.991, 0.961 + 0.047 * i);
        m.rod("black", at(a[0], 0.953, 0.934 + 0.11 * i), a, 0.009, 6);
        m.rod("brake", a, b, 0.004, 6, false);
        m.rod("brake", b, d, 0.004, 6, false);
        const u = at(0.05, 0.812, 1.032 + 0.105 * i);
        m.rod("gunmetal", u, at(0.178, 0.765, u[2]), 0.028, 8);
        m.rod("gunmetal", at(0.178, 0.765, u[2]), at(0.128, 0.589, 1.017), 0.028, 8);
      }
    },
    0,
  );
  if (p.spareWheel) {
    // The compact service spare sits on a steel tray. Hollow annular sidewall
    // around the recessed rim instead of a solid stack of coincident discs.
    const centre = at(0.367, 0.899, 1.145);
    car.add(
      "engineBay.spare",
      "SpareWheel",
      centre,
      ["tyre", "rubber", "rim", "black", "disc"],
      (m) => {
        const n = curveSamples(m, [20, 28, 36, 44], [12, 16, 16, 20], 8);
        const point = (r: number, y: number, k: number): V =>
          at(
            0.367 + r * Math.cos((2 * Math.PI * k) / n),
            y,
            1.145 + r * Math.sin((2 * Math.PI * k) / n),
          );
        const rings = [
          [0.181, 0.84],
          [0.251, 0.839],
          [0.279, 0.861],
          [0.279, 0.94],
          [0.263, 0.96],
          [0.212, 0.967],
          [0.181, 0.962],
          [0.181, 0.925],
          [0.081, 0.929],
          [0.043, 0.939],
        ] as const;
        for (let k = 0; k < n; k++)
          for (let j = 1; j < rings.length; j++) {
            const start = rings[j - 1],
              end = rings[j];
            if (!start || !end) throw Error("Niva spare wheel must have two rings");
            const [r, y] = start,
              [r2, y2] = end;
            const a = point(r, y, k),
              b = point(r, y, k + 1),
              c = point(r2, y2, k + 1),
              d = point(r2, y2, k);
            const normal: V = [(a[0] - 0.367) * (y2 - y), r * (r - r2), (a[2] - 1.145) * (y2 - y)];
            m.face(j >= 7 ? "rim" : j === 4 ? "rubber" : "tyre", normal, a, b, c, d);
          }
        m.rod("black", at(0.367, 0.837, 1.145), at(0.367, 0.936, 1.145), 0.043, n);
        m.rod("disc", at(0.367, 0.932, 1.145), at(0.367, 0.966, 1.145), 0.022, 8);
        if (!m.level)
          for (let i = 0; i < 10; i++) {
            const pos = (h: number): V =>
              at(
                0.367 + 0.139 * Math.cos(0.2 * Math.PI * i),
                h,
                1.145 + 0.139 * Math.sin(0.2 * Math.PI * i),
              );
            m.rod("black", pos(0.924), pos(0.93), 0.017, 8);
          }
        if (p.straps) m.box("rubber", at(0.367, 0.971, 1.145), [0.035, 0.009, 0.57]);
      },
      1,
    );
  }
}
/** @param car - Donor cabin converted to native stock.
 * @param p - Seat and cargo options. Gauges are geometry rather than
 * photographed markings; a single driver hub remains free to turn. */
export function cabin(car: Car, p: NivaParameters) {
  const at = (x: number, y: number, z: number): V => [x, y + p.ride / 1000, z];
  if (p.headrests)
    for (const s of [-1, 1]) {
      const x = s * 0.398;
      car.add(
        "cabin.interior.front" + (s === 1 ? "Left" : "Right") + ".head",
        "Headrest",
        at(x, 1.144, -0.397),
        ["seat", "disc"],
        (m) => {
          m.box("seat", at(x, 1.144, -0.397), [0.263, 0.161, 0.094], -0.19);
          if (m.level === 0)
            for (const d of [-1, 1])
              m.rod(
                "disc",
                at(x + d * 0.069, 1.011, -0.39),
                at(x + d * 0.069, 1.104, -0.39),
                0.007,
                8,
              );
        },
        1,
      );
    }
  if (p.dials)
    for (const [id, x] of [
      ["speed", 0.46],
      ["revs", 0.36],
    ] as const) {
      car.add(
        "cabin.dash." + id,
        "InstrumentDial",
        at(x, 1.002, 0.474),
        ["black", "white", "disc", "brake"],
        (m) => {
          const point = (u: number, v: number, d: number) =>
            at(x + u, 1.002 + v, 0.471 + 0.21 * v - d);
          const n = curveSamples(m, [12, 16, 24, 32], [8, 8, 12, 12], 8);
          m.rod("disc", point(0, 0, -0.019), point(0, 0, 0.002), 0.045, n);
          m.rod("black", point(0, 0, 0.001), point(0, 0, 0.005), 0.041, n);
          for (let j = 0; j < 13; j++) {
            const a = (4.7 * j) / 12 - 0.79;
            const tick = (r: number) => point(Math.cos(a) * r, Math.sin(a) * r, 0.006);
            m.rod("white", tick(j % 3 ? 0.033 : 0.028), tick(0.038), 0.001, 4, false);
          }
          m.rod(
            "brake",
            point(0, 0, 0.008),
            point(-0.03, id === "speed" ? -0.011 : 0.013, 0.008),
            0.0018,
            5,
          );
        },
        0,
      );
    }
  car.add(
    "cargoWell",
    "CargoWell",
    at(0, 0.657, -1.53),
    ["seat", "body", "rubber"],
    (m) => {
      m.box(p.carpet ? "seat" : "body", at(0, 0.651, -1.522), [1.033, 0.015, 0.364]);
      if (!m.level)
        for (let k = -6; k <= 6; k++)
          m.box("rubber", at(0.067 * k, 0.66, -1.52), [0.006, 0.004, 0.312]);
    },
    1,
  );
  if (p.toolkit)
    car.add(
      "cargoWell.roll",
      "ToolRoll",
      at(0.198, 0.722, -1.522),
      ["plastic", "rubber", "trim"],
      (m) => {
        m.rod(
          "plastic",
          at(0.01, 0.722, -1.522),
          at(0.386, 0.722, -1.522),
          0.061,
          m.level ? 8 : 14,
        );
        for (const x of [0.071, 0.324]) {
          m.rod(
            "rubber",
            at(x - 0.012, 0.722, -1.522),
            at(x + 0.012, 0.722, -1.522),
            0.064,
            12,
            false,
          );
          m.box("trim", at(x, 0.785, -1.522), [0.026, 0.006, 0.021]);
        }
      },
      1,
    );
}
