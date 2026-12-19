import {
  glasshouse,
  curveSamples,
  doorBays,
  loft,
  mirrors,
  side,
  type Canopy,
  type Car,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";

/** @param car - Hinged saloon shell. @param at - Glazing surface.
 * @param sign - Driver (+1) or passenger (-1). @param p - Mirror equipment.
 * @returns Nothing. The stock housing is almost rectangular, not a modern pod.
 * All three surfaces share the door's ownership prefix, including the stem. */
export function doorMirror(
  car: Car,
  at: Canopy,
  sign: number,
  p: Pick<VazParameters, "mirrorPair" | "mirrors">,
) {
  if (!car.isLeft(sign) && !p.mirrorPair) return;
  if (p.mirrors !== "factory") {
    mirrors(car, at, sign);
    return;
  }
  const foot = at(sign, 0.858, 0.074);
  const x = sign * 0.897,
    y = foot[1] + 0.043,
    z = foot[2] - 0.044;
  const id = "cabin." + (car.isLeft(sign) ? "left" : "right") + ".mirror";
  const pod = (a: number, b: number, t: number): V => [
    x + a * 0.086,
    y + b * 0.053,
    z + t - sign * a * 0.023,
  ];
  const n = (m: Parameters<typeof curveSamples>[0]) =>
    curveSamples(m, [12, 16, 24, 32], [8, 12, 12, 16], 8);
  car.add(id, "WingMirror", [x, y, z], ["black"], (m) => {
    loft(
      m,
      n(m),
      false,
      0.34,
      pod,
      [-0.024, 0, "black"],
      [
        [-0.024, 1, "black"],
        [0.014, 1, "black"],
        [0.032, 0.87, "black"],
        [0.032, 0, "black"],
      ],
    );
  });
  car.add(
    id + ".insert",
    "MirrorGlass",
    pod(0, 0, -0.026),
    ["mirror"],
    (m) => {
      loft(m, n(m), false, 0.34, pod, [-0.026, 0, "mirror"], [[-0.026, 0.89, "mirror"]]);
    },
    1,
  );
  car.add(id + ".arm", "MirrorArm", foot, ["black"], (m) => {
    m.rod("black", foot, [x - sign * 0.056, y - 0.029, z], 0.017, Math.max(6, n(m) / 2));
    m.box("black", foot, [0.054, 0.084, 0.096]);
  });
}

/** @param car - Resolved car. @param p - Exterior choices. @returns Nothing.
 * Sample the shoulder stamping separately per moving sheet: a single bright
 * strip across the two doors would be left suspended when opening them. */
export function outerTrim(car: Car, p: VazParameters) {
  const { d } = car,
    at = glasshouse(car);
  for (const s of [-1, 1]) {
    const name = car.isLeft(s) ? "left" : "right";
    // A shallow vent follows the C pillar as it narrows towards the roof.
    // It is fixed to the shell even with both rear doors wide open.
    if (car.p.body !== "wagon")
      car.add(
        "cabin." + name + ".pillarC.vent",
        "QuarterVent",
        at(s, 0.06, 0.211),
        ["black", "plastic"],
        (m) => {
          const point = (t: number, h: number, offset: number): V => {
            const [x, y, z] = at(s, t, h);
            return [x + s * offset, y, z];
          };
          const fin = (
            lo: number,
            hi: number,
            from: number,
            to: number,
            dx: number,
            paint: "black" | "plastic",
          ) => {
            m.face(
              paint,
              [s, 0, 0],
              point(lo, from, dx),
              point(hi, from, dx),
              point(hi, to, dx),
              point(lo, to, dx),
            );
          };
          fin(0.031, 0.093, 0.131, 0.302, 0.005, "black");
          if (!m.level)
            for (let i = 0; i < 4; i++)
              fin(0.036, 0.089, 0.145 + 0.038 * i, 0.157 + 0.038 * i, 0.008, "plastic");
        },
        1,
      );
    for (const { front, from, to } of doorBays(car)) {
      const root = name + (front ? "FrontDoor" : "RearDoor");
      const [x, y, z] = side(car, s, from + 0.147, 0.869, 0.006);
      car.add(root + ".handle", "DoorHandle", [x, y, z], ["black", "trim", "void"], (m) => {
        if (p.doorBrightwork) {
          m.box("void", [x, y, z], [0.015, 0.042, 0.156]);
          m.box("trim", [x + s * 0.011, y + 0.008, z], [0.017, 0.027, 0.159]);
          if (front && m.level !== 2)
            m.rod(
              "trim",
              [x, y - 0.034, z + 0.086],
              [x + s * 0.016, y - 0.034, z + 0.086],
              0.01,
              10,
            );
          return;
        }
        m.box("black", [x, y, z], [0.021, 0.052, 0.143]);
        if (m.level === 2) return;
        m.box("void", [x + s * 0.011, y - 0.004, z], [0.004, 0.029, 0.123]);
        m.box("trim", [x + s * 0.014, y + 0.014, z], [0.011, 0.015, 0.132]);
        if (front)
          m.rod(
            "trim",
            [x, y - 0.026, z + 0.106],
            [x + s * 0.016, y - 0.026, z + 0.106],
            0.011,
            12,
          );
      });
      car.add(
        root + ".bead",
        "BumperMoulding",
        side(car, s, (from + to) / 2, 0.797),
        ["body"],
        (m) => {
          const steps = m.level ? 3 : 6;
          for (let i = 0; i < steps; i++) {
            const point = (f: number, v: number, dx: number) =>
              side(car, s, from + 0.004 + ((to - from - 0.008) * f) / steps, v, dx);
            const edge = (f: number) => point(f, 0.797, 0.006);
            for (const v of [0.777, 0.818])
              m.face(
                "body",
                [s, 0, 0],
                point(i, v, -0.002),
                point(i + 1, v, -0.002),
                edge(i + 1),
                edge(i),
              );
          }
        },
        1,
      );
    }
    const [x, y, z] = side(car, s, d.front - 0.276, 0.857, 0.004);
    car.add(
      "front." + name + "Repeater",
      "Indicator",
      [x, y, z],
      ["amber", "black"],
      (m) => {
        m.box("black", [x, y, z], [0.019, 0.046, 0.088]);
        m.box("amber", [x + s * 0.011, y, z], [0.014, 0.035, 0.068]);
      },
      1,
    );
    // Keep a thin polished sill even where no add-on side skirts were purchased.
    const sill = side(car, s, 0.154, 0.106, 0.007);
    if (p.sideSkirts === "standard")
      car.add(
        name + "Strip",
        "RockerPanel",
        sill,
        ["trim", "black"],
        (m) => {
          m.box("black", sill, [0.022, 0.034, 1.717]);
          m.box("trim", [sill[0] + s * 0.011, sill[1], sill[2]], [0.011, 0.019, 1.717]);
        },
        1,
      );
    if (p.mudFlaps) {
      const edge = d.rear - d.r - d.gap - 0.016;
      // Keep the bottom edge at its stock height; only the mounting tab
      // follows the underside of the stamped saloon quarter.
      const mount = d.survey?.rearPress ? d.survey.rearPress.rise - 0.084 : 0;
      car.add(
        name + "Flap",
        "MudFlap",
        [s * d.track, d.floor, edge],
        ["rubber"],
        (m) => {
          m.box(
            "rubber",
            [s * d.track, d.floor - 0.006 + mount / 2, edge],
            [d.tyre + 0.027, 0.196 + mount, 0.019],
          );
        },
        1,
      );
    }
  }
  const [x, y, z] = side(car, -1, -1.503, 0.826, 0.003);
  car.add(
    "fuelDoor",
    "FuelDoor",
    [x, y, z],
    ["body", "black"],
    (m) => {
      m.box("black", [x, y, z], [0.008, 0.12, 0.157]);
      m.box("body", [x - 0.004, y, z], [0.006, 0.114, 0.151]);
    },
    1,
  );
}
