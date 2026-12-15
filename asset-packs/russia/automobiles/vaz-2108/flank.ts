import {
  doorBays,
  glasshouse,
  side,
  type Car,
  type Paint,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { SamaraParameters } from "./parameters";

/** @param car - Surveyed three-door cabin. @param p - Individual trim choices.
 * @returns Nothing. The lead and tail of the long door turn under the
 * stamping on separate pieces. Only the middle band should move with it. */
export function trimBody(car: Car, p: SamaraParameters) {
  const { d } = car,
    at = glasshouse(car);
  const [bay] = doorBays(car);
  if (!bay) throw Error("Missing front door");
  for (const s of [-1, 1]) {
    const name = car.isLeft(s) ? "left" : "right",
      door = name + "FrontDoor";
    const [x, y, z] = side(car, s, bay.from + 0.162, 0.867, 0.006);
    car.add(door + ".handle", "DoorHandle", [x, y, z], ["black", "void", "trim"], (m) => {
      m.box("black", [x, y, z], [0.018, 0.049, 0.175]);
      if (m.level === 2) return;
      m.box("void", [x + s * 0.01, y - 0.005, z], [0.004, 0.026, 0.15]);
      m.box(
        p.doorBrightwork ? "trim" : "black",
        [x + s * 0.019, y + 0.008, z],
        [0.022, 0.019, 0.147],
      );
      m.rod("trim", [x, y - 0.011, z - 0.108], [x + s * 0.013, y - 0.011, z - 0.108], 0.011, 10);
    });
    // The driver-side and passenger-side corners of the B post are broader
    // than the metal core; these plastic appliqués remain on the body.
    const post = (u: number, h: number): V => {
      const [x, y, z] = at(s, u, h * 0.932);
      return [x + s * 0.009, y, z];
    };
    car.add(
      "cabin." + name + ".pillarB.trim",
      "RoofPillar",
      post(0.5, 0.5),
      ["black", "plastic"],
      (m) => {
        const n = m.level ? 3 : 8;
        for (let i = 0; i < n; i++) {
          const a = i / n,
            b = (i + 1) / n;
          m.face(
            "black",
            [s, 0, 0],
            post(0.467, a),
            post(0.533, a),
            post(0.533, b),
            post(0.467, b),
          );
          if (!m.level) m.rod("plastic", post(0.524, a), post(0.524, b), 0.003, 4);
        }
      },
    );
    const begin = bay.from,
      end = bay.to;
    for (const [owner, lo, hi] of [
      [name + "Quarter", d.tail + 0.077, begin],
      [door, begin, end],
      [name + "Fender", end, d.nose - 0.122],
    ] as const) {
      const finish: Paint = p.stripe === "none" ? "body" : p.stripe;
      car.add(
        owner + ".crease",
        "SideMoulding",
        side(car, s, (lo + hi) / 2, 0.742),
        [finish],
        (m) => {
          const n = m.level ? 5 : 11;
          for (let i = 0; i < n; i++) {
            const point = (j: number, v: number, dx: number) => {
              const z = lo + 0.004 + ((hi - lo - 0.008) * j) / n;
              // Long, nearly level crease while the belt rises toward the tail.
              const axle = z < 0 ? d.rear : d.front;
              const arch = d.r + Math.sqrt(Math.max(0, (d.r + d.gap) ** 2 - (z - axle) ** 2));
              const mid = Math.min(
                0.958,
                Math.max(0.748, (arch + 0.019 - d.floor) / (d.shoulder(z) - d.floor)),
              );
              return side(car, s, z, mid + v, dx);
            };
            const height = p.stripe === "none" ? 0.016 : 0.034;
            for (const v of [-height, height])
              m.face(
                finish,
                [s, 0, 0],
                point(i, v, -0.002),
                point(i + 1, v, -0.002),
                point(i + 1, 0, 0.006),
                point(i, 0, 0.006),
              );
          }
        },
        1,
      );
    }
    const [rx, ry, rz] = side(car, s, d.front - 0.334, 0.612, 0.006);
    car.add(
      "front." + name + "Repeater",
      "Indicator",
      [rx, ry, rz],
      ["black", "amber"],
      (m) => {
        m.box("black", [rx, ry, rz], [0.016, 0.043, 0.084]);
        m.box("amber", [rx + 0.011 * s, ry, rz], [0.014, 0.034, 0.075]);
      },
      1,
    );
    if (p.rearArmrests) {
      const x = s * (d.glassWidth - 0.057),
        y = d.belt - 0.237,
        z = d.pillar - 0.266;
      car.add(
        "cabin.interior." + name + "Bolster",
        "RearArmrest",
        [x, y, z],
        ["seat", "plastic"],
        (m) => {
          m.box("seat", [x + s * 0.034, y + 0.013, z], [0.046, 0.264, 0.358]);
          m.box("plastic", [x - s * 0.014, y, z], [0.091, 0.043, 0.277]);
        },
        1,
      );
    }
    // The black stone guard is fixed to the sill, not the moving door.
    // End it at the wheel openings and tuck its bottom return under the tub.
    const arch = d.gap + d.r + 0.012;
    const from = d.rear + arch,
      to = d.front - arch;
    car.add(
      name + "Rocker",
      "SideMoulding",
      [s * 0.799, d.floor, (from + to) / 2],
      ["rubber", "plastic"],
      (m) => {
        const bottom = (z: number, v: number, dx: number): V => side(car, s, z, v, dx);
        const steps = m.level === 2 ? 3 : 8;
        for (let i = 0; i < steps; i++) {
          const a = from + ((to - from) * i) / steps,
            b = from + ((to - from) * (i + 1)) / steps;
          const low = (z: number): V => [s * 0.744, d.floor - 0.016, z];
          m.face(
            "rubber",
            [s, 0, 0],
            bottom(a, 0, 0.004),
            bottom(b, 0, 0.004),
            bottom(b, 0.054, 0.006),
            bottom(a, 0.054, 0.006),
          );
          m.face("plastic", [s, -1, 0], bottom(a, 0, 0.004), bottom(b, 0, 0.004), low(b), low(a));
          if (!m.level) m.rod("rubber", bottom(a, 0.098, 0.002), bottom(b, 0.098, 0.002), 0.002, 4);
        }
      },
    );
    // No line-of-sight from the arch into the painted firewall or cargo
    // well. Stay behind the *swept* tyre envelope even at full lock.
    for (const axle of [d.front, d.rear]) {
      // Only the front tyres sweep through steering lock. The straight
      // rear hubs leave room to carry the shield behind the rear bench.
      const liner =
        axle > 0 ? d.inner : ((d.survey?.tracks?.[1] ?? d.track * 2) - d.tyre) / 2 - 0.017;
      car.add(
        name + (axle > 0 ? "Front" : "Rear") + "Well.liner",
        "WheelWell",
        [s * liner, d.r, axle],
        ["void"],
        (m) => {
          const count = m.level === 0 ? 20 : m.level === 1 ? 12 : 8;
          const at = (i: number): V => {
            const t = (Math.PI * i) / count;
            return [s * liner, d.r + arch * Math.sin(t), axle + arch * Math.cos(t)];
          };
          const centre: V = [s * liner, d.r, axle];
          for (let i = 0; i < count; i++) m.face("void", [s, 0, 0], centre, at(i), at(i + 1));
          if (d.floor < d.r - 0.005)
            m.face(
              "void",
              [s, 0, 0],
              at(0),
              at(count),
              [s * liner, d.floor, axle - arch],
              [s * liner, d.floor, axle + arch],
            );
        },
      );
    }
    if (p.mudFlaps) {
      const t = d.rear - d.r - d.gap - 0.044,
        track = (d.survey?.tracks?.[1] ?? 2 * d.track) / 2;
      car.add(
        name + "Flap",
        "MudFlap",
        [s * track, d.floor, t],
        ["rubber"],
        (m) => {
          m.box("rubber", [s * track, d.floor - 0.011, t], [d.tyre + 0.024, 0.228, 0.019], 0.146);
        },
        1,
      );
    }
  }
  // A felt footwell cover closes the pale firewall below the binnacle.
  car.add(
    "cabin.toeBoard",
    "CargoLiner",
    [0, d.belt - 0.361, 0.842],
    ["dash"],
    (m) => {
      m.box("dash", [0, d.belt - 0.396, 0.845], [1.407, 0.512, 0.026]);
    },
    1,
  );
  const [x, y, z] = side(car, -1, -1.55, 0.803, 0.004);
  car.add(
    "fuelDoor",
    "FuelDoor",
    [x, y, z],
    ["black", "body"],
    (m) => {
      m.box("black", [x, y, z], [0.009, 0.119, 0.148]);
      m.box("body", [x - 0.005, y, z], [0.006, 0.114, 0.142]);
    },
    1,
  );
}
