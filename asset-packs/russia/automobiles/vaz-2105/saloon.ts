import {
  curveSamples,
  doorBays,
  glasshouse,
  loft,
  previewCabinDatums,
  seatStation,
  type Car,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { ribbedCard } from "./ribbed-card";
import { instruments } from "./dashboard";
import type { VazParameters } from "./parameters";

/** @param car - Actual cabin section. @param p - Upholstery, fittings.
 * @returns Nothing. The backrest and support are measured from the same
 * station as the IK ports, including the 120 mm effective cushion thickness. */
export function furnish(car: Car, p: VazParameters) {
  seatsAndDoors(car, p);
  instruments(car, p);
}

/** @param car - Live canopy and running-gear frame.
 * @param p - Upholstery and trim only. @returns Nothing.
 * The front fascia and instruments vary between bodies but all seating
 * geometry must stay on the frames already used by passenger IK. */
export function seatsAndDoors(
  car: Car,
  p: Pick<
    VazParameters,
    "doorCards" | "pleats" | "seatPattern" | "bolsters" | "headrests" | "floorMats"
  >,
) {
  const { d } = car,
    at = glasshouse(car);
  const { floor, seat } = previewCabinDatums(d),
    root = "cabin.interior";
  car.add(root, "PassengerCompartment", [0, floor, 0], ["black"], (m) => {
    m.box("black", [0, floor - 0.016, -0.027], [1.174, 0.03, 1.94]);
  });
  for (const rear of [false, true]) {
    const row = rear ? "rear" : "front",
      t = seatStation(car, at, rear, true);
    for (const s of [-1, 1]) {
      const [x, , z] = at(s * 0.48, t, 0.48);
      const key = row + (car.isLeft(s) ? "Left" : "Right"),
        id = root + "." + key;
      const width = rear ? 0.293 : 0.24;
      const anchor: V = [x, seat + 0.12, z + 0.203];
      const n = (m: Parameters<typeof curveSamples>[0]) =>
        curveSamples(m, [8, 12, 20, 32], [8, 8, 12, 16], 8);
      car.add(id, "SeatCushion", anchor, ["seat", "black"], (m) => {
        loft(
          m,
          n(m),
          true,
          0.34,
          (a, b, h) => [x + a * width, seat + h - b * 0.018, z + 0.215 + b * 0.228],
          [0, 0, "black"],
          [
            [0, 0.89, "black"],
            [0.024, 1, "seat"],
            [0.09, 1, "seat"],
            [0.12, 0.9, "seat"],
            [0.12, 0, "seat"],
          ],
        );
        if (m.level === 0 && !rear)
          for (const sign of [-1, 1]) {
            m.box(
              "black",
              [x + sign * 0.161, (floor + seat) / 2, z + 0.162],
              [0.042, seat - floor + 0.021, 0.331],
            );
          }
      });
      const lean = rear ? 0.106 : 0.089;
      const back = "cabin." + key + "Seat";
      car.add(back, "SeatBack", [x, seat + 0.334, z], ["seat"], (m) => {
        loft(
          m,
          n(m),
          true,
          0.45,
          (a, b, h) => [x + width * a, seat + h, z + b * 0.065 - h * lean],
          [0.056, 0, "seat"],
          [
            [0.056, 0.93, "seat"],
            [0.141, 1, "seat"],
            [0.49, 0.932, "seat"],
            [0.535, 0.865, "seat"],
            [0.548, 0.788, "seat"],
            [0.548, 0, "seat"],
          ],
        );
        if (m.level === 2) return;
        for (const sign of [-1, 1]) {
          const sx = x + sign * 0.784 * width;
          const rise = p.bolsters * 0.00052;
          loft(
            m,
            n(m),
            true,
            0.64,
            (a, b, h) => [
              sx + a * 0.044,
              seat + h,
              z + 0.052 + (b * 0.036 + rise) * Math.sin(h * 5) - h * lean,
            ],
            [0.081, 0, "seat"],
            [
              [0.134, 0.86, "seat"],
              [0.28, 1, "seat"],
              [0.467, 0.62, "seat"],
              [0.518, 0, "seat"],
            ],
          );
        }
      });
      if (!rear && p.headrests)
        car.add(
          back + ".head",
          "Headrest",
          [x, seat + 0.668, z - 0.064],
          ["seat", "chrome"],
          (m) => {
            for (const sign of [-1, 1])
              m.rod(
                "chrome",
                [x + sign * 0.073, seat + 0.5, z - 0.058],
                [x + sign * 0.073, seat + 0.657, z - 0.058],
                0.007,
                8,
              );
            loft(
              m,
              n(m),
              true,
              0.47,
              (a, b, h) => [x + 0.139 * a, seat + 0.585 + h, z - 0.057 + b * 0.061 - h * 0.12],
              [0, 0, "seat"],
              [
                [0, 0.82, "seat"],
                [0.022, 1, "seat"],
                [0.128, 1, "seat"],
                [0.16, 0.84, "seat"],
                [0.16, 0, "seat"],
              ],
            );
          },
          1,
        );
      car.add(
        id + ".stitching",
        "SeatPleats",
        anchor,
        ["seat"],
        (m) => {
          // The pleats share the same pigment as the vinyl panel; highlights
          // come from convex seams rather than a darkened texture stripe.
          const n = m.geometryQuality === "eco" ? 3 : p.pleats;
          for (let i = 0; i < n; i++) {
            const px = x + width * 1.165 * ((i + 0.5) / n - 0.5);
            m.rod(
              "seat",
              [px, seat + 0.156, z + 0.064 - 0.156 * lean],
              [px, seat + 0.489, z + 0.062 - 0.489 * lean],
              0.005,
              5,
            );
            m.rod("seat", [px, seat + 0.129, z + 0.095], [px, seat + 0.105, z + 0.396], 0.0046, 5);
          }
        },
        0,
      );
      if (p.seatPattern === "check")
        car.add(
          id + ".checks",
          "SeatPleats",
          anchor,
          ["seat"],
          (m) => {
            // Follow the actual tessellated front of the backrest instead of
            // floating a flat decal across its curvature or across side bolsters.
            // The first quadrant is the positive-Z arc of the same 0.45-power
            // profile as the seat; invert each chord for the requested X.
            const count = n(m);
            const quadrant = Array.from({ length: count / 4 + 1 }, (_, i) => {
              const a = (2 * Math.PI * i) / count;
              return { x: Math.max(0, Math.sin(a)) ** 0.45, z: Math.max(0, Math.cos(a)) ** 0.45 };
            });
            const depth = (u: number) => {
              for (let i = 1; i < quadrant.length; i++) {
                const a = quadrant[i - 1],
                  b = quadrant[i];
                if (a && b && u <= b.x) return a.z + ((b.z - a.z) * (u - a.x)) / (b.x - a.x);
              }
              return 0;
            };
            const step = (width * 1.165) / p.pleats;
            const mark = Math.min(0.006, step * 0.23);
            const rows = curveSamples(m, [3, 6, 10, 14], [0, 0, 0, 0], 0);
            for (let col = 1; col < p.pleats; col++) {
              const dx = (col - p.pleats * 0.5) * step;
              for (let j = 0; j < rows; j++) {
                const f = (j + 0.5) / rows;
                const backPoint = (a: number, b: number): V => {
                  const h = 0.161 + f * 0.314 + mark * b;
                  const w = dx + mark * a;
                  const scale = 1 - (h - 0.141) * (0.068 / 0.349);
                  return [
                    x + w,
                    seat + h,
                    z - h * lean + 0.065 * scale * depth(Math.abs(w) / (width * scale)) + 0.0006,
                  ];
                };
                // The cushion's front edge slopes down 18 mm from centre.
                // Lift the woven thread just enough not to fight that cap.
                const bottomPoint = (a: number, b: number): V => {
                  const dz = 0.054 + 0.32 * f + mark * b;
                  return [
                    x + dx + mark * a,
                    seat + 0.1206 - (0.018 * (dz - 0.215)) / 0.228,
                    z + dz,
                  ];
                };
                m.face(
                  "seat",
                  [0, 0, 1],
                  backPoint(-1, -1),
                  backPoint(1, -1),
                  backPoint(1, 1),
                  backPoint(-1, 1),
                );
                m.face(
                  "seat",
                  [0, 1, 0],
                  bottomPoint(-1, -1),
                  bottomPoint(1, -1),
                  bottomPoint(1, 1),
                  bottomPoint(-1, 1),
                );
              }
            }
          },
          0,
        );
      const bx = x - s * 0.246;
      car.add(
        id + ".buckle",
        "BeltBuckle",
        [bx, seat + 0.115, z + 0.075],
        ["black", "red"],
        (m) => {
          m.box("black", [bx, seat + 0.1, z + 0.078], [0.031, 0.09, 0.049]);
          m.box("red", [bx, seat + 0.145, z + 0.078], [0.022, 0.01, 0.034]);
        },
        0,
      );
      if (p.floorMats)
        car.add(
          id + ".mat",
          "FloorMat",
          [x, floor, z + 0.543],
          ["rubber", "plastic"],
          (m) => {
            m.box("rubber", [x, floor + 0.006, z + 0.555], [0.367, 0.012, 0.27]);
            if (m.geometryQuality !== "eco")
              for (let r = -4; r <= 4; r++)
                m.box("plastic", [x, floor + 0.012, z + 0.555 + 0.025 * r], [0.278, 0.004, 0.009]);
          },
          0,
        );
      if (rear && s < 0)
        car.add(root + ".bench", "SeatCushion", [0, seat, z + 0.18], ["seat"], (m) => {
          m.box("seat", [0, seat + 0.057, z + 0.211], [0.206, 0.115, 0.414]);
          m.box("seat", [0, seat + 0.294, z - 0.039], [0.207, 0.475, 0.107]);
        });
    }
  }
  for (const s of [-1, 1]) {
    for (const [i, bay] of doorBays(car).entries()) {
      const id = root + "." + (car.isLeft(s) ? "left" : "right") + "Door" + String(i + 1);
      const z = (bay.from + bay.to) / 2,
        w = bay.to - bay.from - 0.058;
      const x = s * 0.734,
        y = d.belt - 0.223;
      if (p.doorCards === "ribbed") {
        ribbedCard(car, id, s, y, z, w);
        continue;
      }
      car.add(
        id,
        "DoorCard",
        [x, y, z],
        ["seat", "plastic", "black"],
        (m) => {
          m.box("seat", [x, y, z], [0.027, 0.339, w]);
          m.box("black", [x, y + 0.17, z], [0.045, 0.064, w]);
          if (!m.level)
            for (const j of [-1, 0, 1])
              m.box("plastic", [x - 0.014 * s, y - 0.113 + j * 0.024, z], [0.005, 0.004, w * 0.89]);
        },
        1,
      );
      car.add(
        id + ".pull",
        "Armrest",
        [x, y, z],
        ["black", "plastic"],
        (m) => {
          m.box("black", [x - 0.039 * s, y - 0.037, z], [0.085, 0.049, 0.235]);
          m.rod(
            "plastic",
            [x - 0.063 * s, y - 0.038, z + 0.045],
            [x - 0.035 * s, y + 0.092, z + 0.147],
            0.018,
            8,
          );
          m.box("black", [x - 0.024 * s, y + 0.092, z + 0.148], [0.031, 0.044, 0.05]);
        },
        1,
      );
      car.add(
        id + ".winder",
        "WindowCrank",
        [x, y, z + 0.222],
        ["black", "trim"],
        (m) => {
          const f = z + w * 0.314;
          m.rod("trim", [x, y + 0.027, f], [x - 0.034 * s, y + 0.027, f], 0.022, 12);
          m.rod(
            "black",
            [x - 0.032 * s, y + 0.027, f],
            [x - 0.042 * s, y - 0.047, f + 0.042],
            0.011,
          );
          m.rod(
            "black",
            [x - 0.041 * s, y - 0.047, f + 0.042],
            [x - 0.071 * s, y - 0.047, f + 0.042],
            0.017,
          );
        },
        0,
      );
      car.add(
        id + ".latch",
        "InteriorDoorRelease",
        [x, y + 0.105, z - 0.036],
        ["chrome", "black"],
        (m) => {
          m.box("black", [x - 0.018 * s, y + 0.105, z - 0.036], [0.016, 0.054, 0.116]);
          m.box("chrome", [x - 0.029 * s, y + 0.11, z - 0.038], [0.011, 0.012, 0.082]);
        },
        0,
      );
    }
  }
}
