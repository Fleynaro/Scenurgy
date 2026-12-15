import {
  doorBays,
  glasshouse,
  side,
  type Car,
  type Paint,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { SamaraIIParameters } from "./parameters";

/** @param car - The panels and bearings of the live body.
 * @param p - Independent glazing, door and track options. @returns Nothing.
 * Each end of the strip stops at the actual wheel opening or door cut. No
 * single continuous strip remains behind if either leaf swings out. */
export function flank(car: Car, p: SamaraIIParameters) {
  const { d } = car,
    at = glasshouse(car),
    R = d.r + d.gap;
  const bays = doorBays(car);
  for (const s of [-1, 1]) {
    const name = car.isLeft(s) ? "left" : "right";
    for (const { front, from } of bays) {
      const owner = name + (front ? "FrontDoor" : "RearDoor");
      const key = owner + ".handle";
      const [x, y, z] = side(car, s, from + 0.147, 0.839, 0.009);
      car.add(
        key,
        "DoorHandle",
        [x, y, z],
        ["black", "plastic", "trim", "chrome"],
        (m) => {
          m.box("plastic", [x, y, z], [0.016, 0.049, 0.121]);
          m.box("black", [x + s * 0.008, y, z], [0.012, 0.038, 0.112]);
          m.box(
            p.doorBrightwork ? "chrome" : "trim",
            [x + s * 0.02, y + 0.007, z],
            [0.018, 0.02, 0.179],
          );
          if (!m.level) {
            for (const k of [-1, 1])
              m.box("black", [x + s * 0.008, y + 0.007, z + k * 0.076], [0.032, 0.022, 0.012]);
            if (front)
              m.rod(
                "chrome",
                [x, y - 0.041, z - 0.038],
                [x + s * 0.011, y - 0.041, z - 0.038],
                0.008,
                8,
              );
          }
        },
        1,
      );
      if (p.rainGuards) {
        const lo = front ? 0.526 : (d.survey?.rearPost ?? 0.286),
          hi = front ? 0.926 : 0.471;
        const point = (i: number, h: number, dx: number): V => {
          const [x, y, z] = at(s, lo + i * (hi - lo), h);
          return [x + dx * s, y, z];
        };
        car.add(
          owner + ".visor",
          "WindowMoulding",
          point(0.5, 0.845, 0.02),
          ["black", "plastic"],
          (m) => {
            for (let i = 0; i < 7; i++) {
              const u = i / 7,
                v = (i + 1) / 7;
              m.face(
                "plastic",
                [s, 0, 0],
                point(u, 0.915, 0.003),
                point(v, 0.915, 0.003),
                point(v, 0.852, 0.025),
                point(u, 0.852, 0.025),
              );
              m.face(
                "black",
                [s, 0, 0],
                point(u, 0.852, 0.025),
                point(v, 0.852, 0.025),
                point(v, 0.824, 0.027),
                point(u, 0.824, 0.027),
              );
            }
          },
          1,
        );
      }
    }
    const finish: Paint =
      p.rubStrip === "graphite" ? "plastic" : p.rubStrip === "none" ? "body" : p.rubStrip;
    const fore = d.front - R - 0.019,
      aft = d.rear + R + 0.019;
    if (p.rubStrip !== "none") {
      const band = (owner: string, a: number, b: number) => {
        if (b - a < 0.018) return;
        const pt = (z: number, y: number, x: number) =>
          side(car, s, z, y / (d.shoulder(z) - d.floor), x);
        car.add(
          owner + ".rub",
          "SideMoulding",
          pt((a + b) / 2, 0.296, 0.012),
          [...new Set<Paint>([finish, "rubber"])],
          (m) => {
            // Absolute elevation through the doors even though the glass line climbs.
            const n = m.level === 0 ? 8 : m.level === 1 ? 4 : 2;
            const stock: readonly [number, number][] = [
              [0.233, -0.002],
              [0.241, 0.017],
              [0.33, 0.019],
              [0.347, 0.015],
              [0.353, -0.003],
            ];
            for (let i = 0; i < n; i++) {
              const z = a + ((b - a) * i) / n,
                t = a + ((b - a) * (i + 1)) / n;
              for (let j = 1; j < stock.length; j++) {
                const l = stock[j - 1],
                  r = stock[j];
                if (!l || !r) continue;
                m.face(
                  j === 1 ? "rubber" : finish,
                  [s, 0, 0],
                  pt(z, ...l),
                  pt(t, ...l),
                  pt(t, ...r),
                  pt(z, ...r),
                );
              }
            }
          },
        );
      };
      const first = bays[0],
        last = bays[bays.length - 1];
      if (!first || !last) throw Error("Missing side panels");
      band(name + "Quarter", aft, first.from - 0.003);
      for (const bay of bays)
        band(
          name + (bay.front ? "FrontDoor" : "RearDoor"),
          Math.max(aft, bay.from + 0.004),
          Math.min(fore, bay.to - 0.004),
        );
      band(name + "Fender", last.to + 0.004, fore);
    }
    const [x, y, z] = side(car, s, d.front - 0.385, 0.731, 0.005);
    car.add(
      "front." + name + "Repeater",
      "Indicator",
      [x, y, z],
      ["black", "amber", "reflector"],
      (m) => {
        m.box("black", [x, y, z], [0.014, 0.038, 0.078]);
        m.box("amber", [x + 0.01 * s, y, z], [0.014, 0.029, 0.068]);
      },
      1,
    );
    if (p.mudFlaps) {
      const t = d.rear - R - 0.035,
        track = (d.survey?.tracks?.[1] ?? 2 * d.track) / 2;
      car.add(
        name + "Flap",
        "MudFlap",
        [s * track, d.floor, t],
        ["rubber"],
        (m) => {
          m.box("rubber", [s * track, d.floor + 0.003, t], [d.tyre + 0.021, 0.219, 0.017], 0.104);
        },
        1,
      );
    }
  }
  // The square filler lives on the right rear wing behind the arch.
  const [x, y, z] = side(car, -1, d.tail + 0.264, 0.602, 0.005);
  car.add(
    "fuelDoor",
    "FuelDoor",
    [x, y, z],
    ["body", "rubber"],
    (m) => {
      m.box("rubber", [x, y, z], [0.012, 0.146, 0.168]);
      m.box("body", [x - 0.005, y, z], [0.009, 0.137, 0.16]);
    },
    1,
  );
}
