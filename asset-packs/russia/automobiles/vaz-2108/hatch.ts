import {
  curveSamples,
  deck,
  glasshouse,
  seatStation,
  type Car,
  type CarParameters,
  type Paint,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";

export interface HatchOptions {
  readonly bootLining: "carpet" | "bare";
  readonly bootMat: boolean;
  readonly spareWheel: boolean;
  readonly toolkit: boolean;
  readonly parcelShelf: "none" | "plain" | "speakers";
  readonly spareCover: boolean;
  readonly defroster: boolean;
  readonly wiper: boolean;
  readonly livery: CarParameters["livery"];
}

/** @param car - Shared high-sill shell with a surveyed roof pivot.
 * @param p - The parcel shelf and spare are not part of the door.
 * @returns Nothing. Keep a fixed rear plate and tail lamps beneath the
 * opening. Split the moving stamped skin along exactly the same jambs
 * as the aperture, not a full-width plate hidden by black paint. */
export function hatch(car: Car, p: HatchOptions) {
  const { d } = car,
    pane = glasshouse(car);
  const gate = d.survey?.liftgate;
  if (!gate) throw Error("A glazed hatch requires an explicit sill and hinge");
  const { sill } = gate,
    span = 0.904;
  const cap = (u: number, v: number, inside = 0): V => {
    const [x, y, z] = d.end(-1, u, v);
    return [x, y, z + inside];
  };
  const rail = (u: number) => pane(u / span, 0, 0);
  const across = (m: Pen, draw: (a: number, b: number) => void) => {
    const n = m.level === 0 ? 12 : m.level === 1 ? 8 : 4;
    const column = (i: number) => span * ((2 * i) / n - 1);
    for (let i = 0; i < n; i++) draw(column(i), column(i + 1));
  };
  const bottom = [0.18, 0.35, 0.5, sill],
    top = [sill + (1 - sill) * 0.42, sill + (1 - sill) * 0.79, 1];
  const low = p.livery === "blackout" ? "black" : p.livery === "lower" ? "accent" : "body";
  const lining: Paint = p.bootLining === "carpet" ? "seat" : "body";
  car.add("tailPanel", "RearApron", cap(0, 0.346), [...new Set<Paint>(["body", low])], (m) => {
    const strip = (a: number, b: number, rows: readonly number[]) => {
      let lo = 0;
      for (const hi of rows) {
        m.face(
          hi <= 0.35 ? low : "body",
          [0, 0, -1],
          cap(a, lo),
          cap(b, lo),
          cap(b, hi),
          cap(a, hi),
        );
        lo = hi;
      }
    };
    across(m, (a, b) => {
      strip(a, b, bottom);
    });
    for (const s of [-1, 1]) strip(s * span, s, [...bottom, ...top]);
  });
  car.add("bootSurround", "BootSurround", cap(0, sill), ["body", "rubber", "plastic"], (m) => {
    across(m, (a, b) => {
      m.face(
        "body",
        [0, 1, 0],
        cap(a, sill),
        cap(b, sill),
        cap(b, sill, 0.083),
        cap(a, sill, 0.083),
      );
      m.face(
        "plastic",
        [0, 0, 1],
        cap(a, sill, 0.083),
        cap(b, sill, 0.083),
        cap(b, 0.28, 0.124),
        cap(a, 0.28, 0.124),
      );
    });
    for (const s of [-1, 1]) {
      const u = s * span;
      let lo = sill;
      for (const hi of top) {
        m.face("body", [-s, 0, 0], cap(u, lo), cap(u, hi), cap(u, hi, 0.083), cap(u, lo, 0.083));
        lo = hi;
      }
      m.face("body", [0, 1, 0], rail(u), cap(u, 1), cap(s, 1), deck(car, -1, s, 0));
      m.face("plastic", [-s, 0, 0], rail(u), cap(u, 1), cap(u, 1, 0.083));
      if (m.level < 2) {
        m.rod("rubber", cap(u, sill), cap(u, 1), 0.008, 6);
        m.rod("rubber", cap(u, 1), rail(u), 0.008, 6);
      }
    }
    if (m.level < 2) m.rod("rubber", cap(-span, sill), cap(span, sill), 0.008, 6);
  });
  car.add("boot", "Tailgate", cap(0, sill + (1 - sill) / 2), ["body", "plastic"], (m) => {
    across(m, (a, b) => {
      let lo = sill;
      for (const hi of top) {
        m.face("body", [0, 0, -1], cap(a, lo), cap(b, lo), cap(b, hi), cap(a, hi));
        m.face(
          "plastic",
          [0, 0, 1],
          cap(a, lo, 0.026),
          cap(b, lo, 0.026),
          cap(b, hi, 0.026),
          cap(a, hi, 0.026),
        );
        lo = hi;
      }
      m.face("body", [0, 1, 0], rail(a), rail(b), cap(b, 1), cap(a, 1));
      m.face("plastic", [0, -1, 0], rail(a), rail(b), cap(b, 1, 0.026), cap(a, 1, 0.026));
      m.face(
        "body",
        [0, -1, 0],
        cap(a, sill),
        cap(b, sill),
        cap(b, sill, 0.026),
        cap(a, sill, 0.026),
      );
    });
    for (const s of [-1, 1]) {
      const u = s * span;
      m.face("body", [s, 0, 0], rail(u), cap(u, 1), cap(u, 1, 0.026));
      let lo = sill;
      for (const hi of top) {
        m.face("body", [s, 0, 0], cap(u, lo), cap(u, hi), cap(u, hi, 0.026), cap(u, lo, 0.026));
        lo = hi;
      }
    }
  });
  const [, y, z] = cap(0, sill + (1 - sill) * 0.46);
  car.add("boot.pull", "DoorHandle", [0, y, z - 0.025], ["black", "trim"], (m) => {
    m.box("black", [0, y, z - 0.019], [0.287, 0.043, 0.043]);
    if (!m.level) {
      m.box("trim", [0, y + 0.009, z - 0.042], [0.185, 0.006, 0.009]);
      m.rod("trim", [0, y - 0.006, z - 0.039], [0, y - 0.006, z - 0.049], 0.012, 12);
    }
  });
  car.add(
    "boot.carpet",
    "DoorCard",
    [0, y, z + 0.037],
    [lining, "rubber"],
    (m) => {
      m.box(lining, [0, y, z + 0.037], [1.162, 0.134, 0.021]);
      m.box("rubber", [0, y - 0.017, z + 0.051], [0.194, 0.026, 0.014]);
    },
    1,
  );
  const [, ly, lz] = cap(0, sill, 0.054);
  car.add(
    "bootSurround.striker",
    "TailgateStriker",
    [0, ly, lz],
    ["disc"],
    (m) => {
      m.box("disc", [0, ly + 0.002, lz], [0.081, 0.005, 0.032]);
      for (const s of [-1, 1])
        m.rod("disc", [s * 0.014, ly, lz], [s * 0.014, ly + 0.019, lz], 0.003, 6);
      m.rod("disc", [-0.014, ly + 0.018, lz], [0.014, ly + 0.018, lz], 0.003, 6);
    },
    0,
  );
  const point = (u: number, t: number, dy: number): V => {
    const [x, y, z] = pane(u, 0, t);
    return [x, y + dy, z - 0.56 * dy];
  };
  if (p.wiper)
    car.add(
      "boot.wiper",
      "Wiper",
      point(0, 0.074, 0.012),
      ["black", "rubber"],
      (m) => {
        m.rod("black", point(0, 0.058, 0), point(0, 0.058, 0.021), 0.024, 10);
        m.rod("black", point(0, 0.058, 0.021), point(0.365, 0.155, 0.022), 0.011, 6);
        for (let i = 0; i < 6; i++)
          m.rod(
            "rubber",
            point(0.052 + 0.1 * i, 0.155, 0.013),
            point(0.152 + 0.1 * i, 0.155, 0.013),
            0.007,
            6,
          );
      },
      1,
    );
  if (p.defroster)
    car.add(
      "boot.heater",
      "RearDefroster",
      point(0, 0.5, 0.001),
      ["gunmetal"],
      (m) => {
        for (let row = 1; row <= 8; row++) {
          const h = 0.12 + 0.084 * row;
          for (let k = -4; k < 4; k++)
            m.rod(
              "gunmetal",
              point(0.2 * k, h, 0.0015),
              point(0.2 * (k + 1), h, 0.0015),
              0.0007,
              4,
            );
        }
      },
      0,
    );
  luggage(car, p, lining);
}

/** @param car - Rear seat station and tyre swept envelope.
 * @param p - Load options. @param lining - Intrinsic cloth or body colour.
 * @returns Nothing. Do not close the spare well with the stamped floor.
 * A four-piece skirt leaves a real recess even when the spare is absent. */
export function luggage(car: Car, p: HatchOptions, lining: Paint) {
  const { d } = car,
    pane = glasshouse(car),
    floor = d.floor + 0.287;
  const rear = d.tail + 0.133,
    stop = pane(0.48, seatStation(car, pane, true, true), 0.48)[2] - 0.119;
  const length = stop - rear,
    mid = (rear + stop) / 2,
    well = Math.min(0.322, length * 0.47),
    under = floor - 0.119;
  const radius = Math.min(well - 0.009, d.r),
    width = Math.min(0.203, d.tyre);
  if (length < 0.31) throw RangeError("No space for cargo behind rear bench");
  car.add(
    "cargoWell",
    "CargoWell",
    [0, floor, mid],
    [...new Set<Paint>([lining, "plastic", "body"])],
    (m) => {
      m.box("body", [0, under - width / 2 - 0.009, mid], [0.668, 0.018, well * 2 + 0.015]);
      m.box("plastic", [0, floor - 0.084, stop - 0.009], [0.922, 0.2, 0.018]);
      for (const s of [-1, 1]) {
        m.box(lining, [s * 0.393, floor - 0.014, mid], [0.126, 0.028, length]);
        m.box("plastic", [s * 0.33, floor - 0.11, mid], [0.015, 0.215, well * 2]);
        m.box("plastic", [0, floor - 0.11, mid + s * well], [0.66, 0.215, 0.013]);
        m.box(
          lining,
          [0, floor - 0.014, mid + s * (length * 0.25 + well * 0.5)],
          [0.66, 0.028, length * 0.5 - well],
        );
      }
    },
  );
  for (const s of [-1, 1]) {
    const name = car.isLeft(s) ? "left" : "right";
    car.add(
      "cargoWell." + name + "Arch",
      "CargoLiner",
      [s * 0.53, floor, d.rear],
      [lining],
      (m) => {
        const n = m.level === 0 ? 14 : m.level === 1 ? 8 : 5;
        const edge = (i: number, x: number, foot = false): V => {
          const z = rear + (i * length) / n;
          const crown =
            d.r + 0.017 + Math.sqrt(Math.max(0, (d.r + d.gap + 0.018) ** 2 - (z - d.rear) ** 2));
          return [s * x, foot ? floor : Math.max(crown, floor + 0.004), z];
        };
        for (let i = 0; i < n; i++) {
          // End the side carpet on the curved arch instead of running
          // an invisible square toe into the rotating rear tyre.
          const upper = (j: number): V => [s * 0.681, d.belt, rear + (j * length) / n];
          m.face(lining, [-s, 0, 0], edge(i, 0.681), upper(i), upper(i + 1), edge(i + 1, 0.681));
          m.face(
            lining,
            [0, 1, 0],
            edge(i, 0.456),
            edge(i, 0.681),
            edge(i + 1, 0.681),
            edge(i + 1, 0.456),
          );
          m.face(
            lining,
            [-s, 0, 0],
            edge(i, 0.456),
            edge(i + 1, 0.456),
            edge(i + 1, 0.456, true),
            edge(i, 0.456, true),
          );
        }
        // The rear section meets the fixed sill. At the front the
        // seat back (not an end cap crossing the wheel) closes the arch.
        m.face(
          lining,
          [0, 0, -1],
          edge(0, 0.456),
          edge(0, 0.681),
          edge(0, 0.681, true),
          edge(0, 0.456, true),
        );
      },
    );
  }
  if (p.spareWheel)
    car.add("cargoWell.spare", "SpareWheel", [0, under, mid], ["tyre", "rim", "black"], (m) => {
      const n = curveSamples(m, [12, 18, 28, 36], [8, 12, 14, 18], 8);
      const lift = (h: number): V => [0, under + h, mid];
      m.rod("tyre", lift(-width / 2), lift(width / 2), radius, n);
      m.rod("rim", lift(-width / 2), lift(width / 2 + 0.003), Math.min(d.rim, radius * 0.8), n);
      if (!m.level) {
        m.rod("black", lift(width / 2 + 0.002), lift(width / 2 + 0.011), 0.041, 10);
        for (let i = 0; i < 8; i++) {
          const angle = (2 * Math.PI * i) / 8;
          const at = (y: number): V => [
            0.118 * Math.cos(angle),
            under + width / 2 + y,
            mid + 0.118 * Math.sin(angle),
          ];
          m.rod("black", at(0.001), at(0.006), 0.02, 8);
        }
      }
    });
  if (p.spareCover)
    car.add("cargoWell.floor", "CargoLiner", [0, floor, mid], [lining, "rubber", "trim"], (m) => {
      m.box(lining, [0, floor + 0.005, mid], [0.896, 0.01, length - 0.017]);
      if (p.bootMat) {
        m.box("rubber", [0, floor + 0.013, mid], [0.881, 0.008, length - 0.03]);
        if (!m.level)
          for (let i = -5; i <= 5; i++)
            m.box("rubber", [0.076 * i, floor + 0.018, mid], [0.014, 0.005, length - 0.059]);
      }
      m.box("trim", [0, floor + 0.02, rear + 0.075], [0.103, 0.009, 0.033]);
    });
  if (p.toolkit)
    car.add(
      "cargoWell.tools",
      "ToolRoll",
      [0.358, floor + 0.079, mid],
      ["plastic", "seat"],
      (m) => {
        const at = (t: number): V => [0.373, floor + 0.077, mid + t];
        m.rod("plastic", at(-0.183), at(0.183), 0.049, m.level ? 8 : 14);
        for (const t of [-0.13, 0.103]) m.rod("seat", at(t), at(t + 0.024), 0.053, 8);
      },
      1,
    );
  if (p.parcelShelf === "none") return;
  const top = d.belt - 0.042;
  car.add("cargoWell.shelf", "ParcelShelf", [0, top, mid], ["dash", "rubber"], (m) => {
    m.box("dash", [0, top, mid + 0.052], [1.282, 0.021, length - 0.118]);
    m.box("rubber", [0, top, rear + 0.111], [1.291, 0.027, 0.016]);
  });
  if (p.parcelShelf === "speakers")
    for (const s of [-1, 1]) {
      const at = (h: number): V => [s * 0.422, top + h, mid + 0.073];
      car.add(
        "cargoWell.shelf." + (car.isLeft(s) ? "left" : "right"),
        "ParcelSpeaker",
        at(0.013),
        ["black", "plastic"],
        (m) => {
          const n = curveSamples(m, [8, 14, 24, 30], [8, 10, 12, 14], 7);
          m.rod("black", at(0.006), at(0.021), 0.105, n);
          m.rod("plastic", at(0.02), at(0.025), 0.089, n);
          if (!m.level)
            for (let i = -4; i <= 4; i++) {
              const z = i * 0.018;
              m.box(
                "black",
                [s * 0.422, top + 0.026, mid + 0.073 + z],
                [2 * Math.sqrt(0.087 ** 2 - z * z), 0.003, 0.005],
              );
            }
        },
        1,
      );
    }
}
