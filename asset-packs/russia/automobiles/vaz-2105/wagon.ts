import {
  glasshouse,
  deck,
  seatStation,
  curveSamples,
  type Car,
  type CoachSurvey,
  type Paint,
  type V,
  type Pen,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";

/** Independent glass and liftgate stations. Preserve the original front
 * scuttle, axles, B-post pin, four entry doors and steering column. */
export const wagonSurvey = {
  quarter: true,
  quarterStart: 0.034,
  // From the supplied side elevation: lamps and backlight lean separately.
  // Keep the glass foot just forward of the steel knee and shorten the
  // roof, not the wheelbase or the cargo deck.
  rearBase: -1.711,
  roofRear: -1.413,
  rearRake: 0.22,
  rearDrop: 0.014,
  liftgate: { sill: 0.483, radians: 1.76 },
} as const satisfies Partial<CoachSurvey>;

/** @param car - Common lamp circuits. @param side - Stable semantic name.
 * @param s - Lateral sign. @param y - Bank centre including ride height.
 * @returns Nothing. The amber/white stack belongs to a fixed jamb and the
 * inboard red strip stays live on either side of the open rear door. */
export function verticalTail(car: Car, side: string, s: number, y: number) {
  const root = "rear." + side;
  const x = s * 0.673;
  const { d } = car;
  const u = x / d.half;
  const height = d.end(-1, u, 1)[1] - d.floor;
  const rake = wagonSurvey.rearRake / height;
  const anchor = (yy: number, z: number): number => z + (yy - d.floor) * rake;
  const box = (m: Pen, paint: Paint, [x, y, z]: V, size: V) => {
    m.box(paint, [x, y, anchor(y, z)], size, rake);
  };
  car.add(root, "TailLamp", [x, y, anchor(y, -1.987)], ["red", "black", "trim"], (m) => {
    box(m, "black", [x, y, -1.98], [0.168, 0.335, 0.075]);
    box(m, "red", [x, y, -2.018], [0.15, 0.312, 0.012]);
    if (m.level === 2) return;
    for (const offset of [-0.077, 0.077])
      box(m, "trim", [x + offset, y, -2.023], [0.006, 0.31, 0.006]);
    for (const offset of [-0.044, 0.081])
      box(m, "black", [x + s * 0.029, y + offset, -2.028], [0.092, 0.006, 0.011]);
    if (!m.level)
      for (const offset of [-0.118, -0.089, -0.053, -0.019, 0.018, 0.054, 0.09, 0.129])
        box(m, "red", [x - s * 0.046, y + offset, -2.024], [0.052, 0.004, 0.006]);
  });
  car.add(
    root + ".indicator",
    "Indicator",
    [x + s * 0.029, y + 0.018, anchor(y + 0.018, -2.027)],
    ["amber"],
    (m) => {
      box(m, "amber", [x + s * 0.029, y + 0.018, -2.027], [0.09, 0.119, 0.01]);
    },
  );
  car.add(
    root + ".reverse",
    "ReverseLamp",
    [x + s * 0.029, y - 0.096, anchor(y - 0.096, -2.027)],
    ["reflector"],
    (m) => {
      box(m, "reflector", [x + s * 0.029, y - 0.096, -2.027], [0.09, 0.099, 0.01]);
    },
  );
}

type LoadOptions = Pick<
  VazParameters,
  "bootLining" | "bootMat" | "spareWheel" | "toolkit" | "livery"
> & { readonly rearWiper?: boolean; readonly recessedCorners?: boolean };

/** @param car - Measured wagon. @param p - Independent luggage options.
 * @returns Nothing. Build a whole rear aperture; the narrow ledge from the
 * backlight to the lower leaf belongs to the moving assembly, not the sill.
 * The rear opening therefore has no fixed boot well across the middle. */
export function wagonCargo(car: Car, p: LoadOptions) {
  const { d } = car;
  const pane = glasshouse(car);
  // The opening inherits the car's actual knee and moving sill; borrowing
  // a different car's rake would leave gaps between its gate and lining.
  // A wraparound saloon lid shares the aperture below the glass, but
  // pivots on the short deck. Form its outer face along the original
  // deck crown rather than spanning the boot with a straight chord.
  const saloon = car.p.body === "sedan";
  const sill = d.survey?.liftgate?.sill ?? wagonSurvey.liftgate.sill;
  const span = 0.743;
  const rail = (u: number, t: number, under = false): V => {
    if (saloon) {
      const f = 0.046 + 0.954 * t;
      const [x, y, z] = deck(car, -1, u * (0.91 + (span - 0.91) * t), f);
      return under ? [x, y - 0.016 * (1 - t), z + 0.031 * t] : [x, y, z];
    }
    return pane(u, 0, 0);
  };
  const lip = d.end(-1, 0, sill);
  const floor = lip[1] - 0.017;
  const row = seatStation(car, pane, true, true);
  const stop = pane(0.48, row, 0.48)[2] - 0.076;
  // The sill shares the new rake, but the floor still runs to the latch.
  const rear = lip[2] + 0.025;
  const paint: Paint = p.bootLining === "carpet" ? "dash" : "body";
  const rake = (d.survey?.rearRake ?? wagonSurvey.rearRake) / (d.end(-1, 0, 1)[1] - d.floor);
  const cap = (u: number, v: number): V => d.end(-1, u, v);
  const band = (m: Pen, lo: number, hi: number, draw: (a: number, b: number) => void) => {
    const count = m.level === 0 ? 12 : m.level === 1 ? 8 : 4;
    const at = (i: number) => lo + ((hi - lo) * i) / count;
    for (let i = 0; i < count; i++) draw(at(i), at(i + 1));
  };
  car.add("tailPanel", "RearApron", cap(0, 0.235), ["body", "black", "accent"], (m) => {
    const low = p.livery === "blackout" ? "black" : p.livery === "lower" ? "accent" : "body";
    const panels = (a: number, b: number, top: number) => {
      let h = 0;
      for (const k of [0.13, 0.27, sill, 0.61, 0.82, 0.94, 1]) {
        if (k > top) break;
        m.face(k <= 0.27 ? low : "body", [0, 0, -1], cap(a, h), cap(b, h), cap(b, k), cap(a, k));
        h = k;
      }
    };
    band(m, -span, span, (a, b) => {
      panels(a, b, sill);
    });
    for (const s of [-1, 1]) {
      panels(s * span, s * 0.91, 1);
      panels(s * 0.91, s, 1);
    }
  });
  // Turn the jamb inwards around a fixed rubber rebate. Its top follows
  // the same diagonal as the liftgate shoulder, giving glass its full
  // width above the narrower aperture between the upright lamp towers.
  car.add(
    "bootSurround",
    "BootSurround",
    lip,
    [...new Set<Paint>(["body", "rubber", paint])],
    (m) => {
      band(m, -span, span, (a, b) => {
        const edge = (u: number): V => [cap(u, sill)[0], floor, rear];
        m.face("body", [0, 1, 0], cap(a, sill), cap(b, sill), edge(b), edge(a));
      });
      for (const s of [-1, 1]) {
        const step = (v: number): V => {
          const y = cap(s * span, v)[1];
          return [s * 0.565, y, rear + (y - floor) * rake];
        };
        for (const [a, b] of [
          [sill, 0.61],
          [0.61, 0.82],
          [0.82, 0.94],
          [0.94, 1],
        ] as const)
          m.face(paint, [-s, 0, 0], cap(s * span, a), cap(s * span, b), step(b), step(a));
        const shoulder = rail(s, 0);
        const post = cap(s * span, 1);
        if (saloon) {
          const nr = m.level === 0 ? 10 : 5;
          for (let i = 0; i < nr; i++) {
            const t = i / nr,
              v = (i + 1) / nr;
            m.face(
              "body",
              [0, 1, 0],
              rail(s, t),
              rail(s, v),
              deck(car, -1, s, 0.046 + 0.954 * v),
              deck(car, -1, s, 0.046 + 0.954 * t),
            );
            if (m.level < 2) m.rod("rubber", rail(s, t), rail(s, v), 0.0035, 5);
          }
        } else m.face("body", [0, 1, 0], shoulder, post, cap(s, 1), deck(car, -1, s, 0));
        m.face(paint, [-s, 0, 0], shoulder, post, step(1));
        if (m.level < 2) {
          m.rod("rubber", cap(s * span, sill), post, 0.008, 6);
          if (!saloon) m.rod("rubber", post, shoulder, 0.008, 6);
        }
      }
      if (saloon)
        band(m, -1, 1, (a, b) => {
          m.face(
            "body",
            [0, 1, 0],
            deck(car, -1, a, 0),
            deck(car, -1, b, 0),
            deck(car, -1, b, 0.046),
            deck(car, -1, a, 0.046),
          );
        });
      if (m.level < 2) m.rod("rubber", cap(-span, sill), cap(span, sill), 0.008, 6);
    },
  );
  car.add(
    "boot",
    saloon ? "BootLid" : "Tailgate",
    cap(0, 0.7),
    [...new Set<Paint>(["body", paint])],
    (m) => {
      const interior = (u: number, t: number): V => {
        const [x, y, z] = cap(u, t);
        return [x, y, z + 0.031];
      };
      band(m, -span, span, (a, b) => {
        const normal: V = [0, 0, -1];
        for (const [l, h] of [
          [sill, 0.61],
          [0.61, 0.82],
          [0.82, 0.94],
          [0.94, 1],
        ] as const) {
          m.face("body", normal, cap(a, l), cap(b, l), cap(b, h), cap(a, h));
          m.face(paint, [0, 0, 1], interior(a, l), interior(b, l), interior(b, h), interior(a, h));
          for (const e of [-span, span])
            if (Math.min(Math.abs(e - a), Math.abs(e - b)) < 1e-7)
              m.face(
                "body",
                [Math.sign(e), 0, 0],
                cap(e, l),
                cap(e, h),
                interior(e, h),
                interior(e, l),
              );
        }
        const l = a / span,
          r = b / span;
        if (saloon) {
          const rows = m.level === 0 ? 10 : 5;
          for (let i = 0; i < rows; i++) {
            const t = i / rows,
              v = (i + 1) / rows;
            m.face("body", [0, 1, 0], rail(l, t), rail(r, t), rail(r, v), rail(l, v));
            m.face(
              paint,
              [0, -1, 0],
              rail(l, t, true),
              rail(r, t, true),
              rail(r, v, true),
              rail(l, v, true),
            );
            for (const s of [-1, 1])
              if (Math.min(Math.abs(l - s), Math.abs(r - s)) < 1e-7)
                m.face(
                  "body",
                  [s, 0, 0],
                  rail(s, t),
                  rail(s, v),
                  rail(s, v, true),
                  rail(s, t, true),
                );
          }
          m.face("body", [0, 0, 1], rail(l, 0), rail(r, 0), rail(r, 0, true), rail(l, 0, true));
        } else {
          m.face("body", [0, 1, 0], rail(l, 0), rail(r, 0), cap(b, 1), cap(a, 1));
          m.face(paint, [0, -1, 0], rail(l, 0), rail(r, 0), interior(b, 1), interior(a, 1));
        }
        m.face(
          "body",
          [0, -1, 0],
          cap(a, sill),
          cap(b, sill),
          interior(b, sill),
          interior(a, sill),
        );
      });
      if (!saloon)
        for (const s of [-1, 1])
          m.face("body", [s, 0, 0], pane(s, 0, 0), cap(s * span, 1), interior(s * span, 1));
    },
  );
  const fabric = p.bootLining === "carpet" ? "seat" : "body";
  if (!saloon) doorHardware(car, fabric, p.rearWiper ?? true);
  loadFloor(car, p, { floor, rear, stop, paint: fabric });
}

/** @param car - Measured rear opening. @param paint - Lining finish.
 * @param wiper - Fit a blade to the moving glass.
 * @returns Nothing. Hinges, wiper and the lock are all children of the
 * movable sheet so that impact and manual poses use the same transform. */
function doorHardware(car: Car, paint: Paint, wiper: boolean) {
  const pane = glasshouse(car);
  const [, y, z] = car.d.end(-1, 0, 0.837);
  const slope =
    (car.d.survey?.rearRake ?? wagonSurvey.rearRake) / (car.d.end(-1, 0, 1)[1] - car.d.floor);
  const inside = (dy: number, depth: number): V => [0, y + dy, z + dy * slope + depth];
  car.add("boot.pull", "DoorHandle", [0, y, z - 0.029], ["black", "trim"], (m) => {
    m.box("black", [0, y, z - 0.019], [0.271, 0.048, 0.047]);
    if (m.level) return;
    m.box("trim", [0, y + 0.011, z - 0.041], [0.262, 0.012, 0.01]);
    m.rod("trim", [0, y - 0.008, z - 0.042], [0, y - 0.008, z - 0.051], 0.011, 12);
  });
  car.add(
    paint === "seat" ? "boot.carpet" : "boot.card",
    "DoorCard",
    inside(-0.074, 0.047),
    [paint, "rubber"],
    (m) => {
      m.box(paint, inside(-0.074, 0.048), [1.024, 0.275, 0.025], slope);
      m.box("rubber", inside(-0.168, 0.068), [0.196, 0.032, 0.027], slope);
      if (!m.level)
        for (const v of [-0.104, -0.005])
          m.box(paint, inside(v, 0.06), [0.88, 0.012, 0.012], slope);
    },
    1,
  );
  for (const s of [-1, 1]) {
    const at = pane(s * 0.635, 0, 0.98);
    car.add(
      "boot." + (car.isLeft(s) ? "left" : "right") + "Hinge",
      "PanelHinge",
      at,
      ["body", "gunmetal"],
      (m) => {
        m.box("body", at, [0.091, 0.035, 0.061]);
        m.rod(
          "gunmetal",
          [at[0] - 0.046, at[1], at[2] - 0.028],
          [at[0] + 0.046, at[1], at[2] - 0.028],
          0.012,
          8,
        );
      },
      1,
    );
  }
  if (!wiper) return;
  const pt = (u: number, h: number): V => {
    const [x, y, z] = pane(u, 0, h);
    return [x, y, z - 0.012];
  };
  car.add(
    "boot.wiper",
    "Wiper",
    pt(0, 0.042),
    ["black", "rubber"],
    (m) => {
      m.rod("black", pane(0, 0, 0.041), pt(0, 0.041), 0.027, 10);
      m.rod("black", pt(0, 0.041), pt(0.372, 0.137), 0.012, 6);
      m.rod("rubber", pt(0.044, 0.137), pt(0.7, 0.137), 0.009, 6);
    },
    1,
  );
}

/** @param car - Real wheel and suspension envelope.
 * @param p - Independent lining, mat, spare and tool controls.
 * @param bay - Tail to seat-back cargo interval in metres and trim finish.
 * @returns Nothing. The spare and tank move below the load plane. The side
 * cards and arch humps continue to the bench, never across the open cabin. */
function loadFloor(
  car: Car,
  p: LoadOptions,
  bay: { floor: number; rear: number; stop: number; paint: Paint },
) {
  const { floor, rear, stop, paint } = bay;
  const { d } = car;
  const length = stop - rear;
  // A radiused rear recedes much farther at the outer ends of the
  // carpet cards than at the lock. Read the actual cap, never the badge
  // or nominal bumper length. Keep the centre of the load floor flush
  // to the rubber sill and its outer shoulders behind the return.
  const corner = p.recessedCorners
    ? Math.max(0, d.end(-1, 0.95, d.survey?.liftgate?.sill ?? 0.5)[2] + 0.018 - rear)
    : 0;
  const rake = (d.survey?.rearRake ?? wagonSurvey.rearRake) / (d.end(-1, 0, 1)[1] - d.floor);
  // Keep the luggage deck level and the back of the side liners inside
  // the fixed raked jamb. The front edges still terminate at the seat.
  const liner = (
    m: Pen,
    finish: Paint,
    x: number,
    width: number,
    lo: number,
    hi: number,
    depth = 0,
  ) => {
    const at = (side: number, top: boolean, front: boolean): V => {
      const y = top ? hi : lo;
      return [x + side * width * 0.5, y, front ? stop : rear + depth + corner + (y - floor) * rake];
    };
    for (const s of [-1, 1])
      m.face(
        finish,
        [s, 0, 0],
        at(s, false, false),
        at(s, false, true),
        at(s, true, true),
        at(s, true, false),
      );
    for (const t of [false, true])
      m.face(
        finish,
        [0, t ? 1 : -1, 0],
        at(-1, t, false),
        at(1, t, false),
        at(1, t, true),
        at(-1, t, true),
      );
    for (const f of [false, true])
      m.face(
        finish,
        [0, 0, f ? 1 : -1],
        at(-1, false, f),
        at(1, false, f),
        at(1, true, f),
        at(-1, true, f),
      );
  };
  const mid = (rear + stop) / 2;
  const end = d.rear - (d.r + d.gap) - 0.02;
  car.add("cargoWell", "CargoWell", [0, floor, mid], [paint, "plastic", "trim"], (m) => {
    m.box(paint, [0, floor - 0.019, mid + corner / 2], [1.35, 0.038, length - corner]);
    if (corner > 0) m.box(paint, [0, floor - 0.019, rear + corner / 2], [1.088, 0.038, corner]);
    m.box("plastic", [0, floor - 0.11, stop - 0.013], [1.255, 0.21, 0.026]);
    m.box("trim", [0, floor + 0.008, rear + 0.015], [1.122, 0.014, 0.03]);
    for (const s of [-1, 1]) {
      const height = d.belt - floor - 0.035;
      const w = 0.67;
      liner(m, paint, s * w, 0.085, floor, floor + height);
      liner(m, "plastic", s * w, 0.094, d.belt - 0.044, d.belt - 0.025, 0.01);
      // The sheet-metal housings cover only the suspension arc; adding a
      // box along the full well would turn a flat cargo deck into a trench.
      const arch = (z: number) =>
        Math.max(
          floor + 0.001,
          d.r + 0.017 + Math.sqrt(Math.max(0, (d.r + d.gap + 0.013) ** 2 - (z - d.rear) ** 2)),
        );
      const start = end - 0.013;
      const n = m.level === 0 ? 16 : m.level === 1 ? 9 : 5;
      const edge = (i: number, outer = false, low = false): V => {
        const z = start + ((stop - start) * i) / n;
        return [s * (outer ? 0.679 : 0.446), low ? floor : arch(z), z];
      };
      for (let i = 0; i < n; i++) {
        m.face(paint, [0, 1, 0], edge(i), edge(i, true), edge(i + 1, true), edge(i + 1));
        m.face(
          paint,
          [-s, 0, 0],
          edge(i),
          edge(i + 1),
          edge(i + 1, false, true),
          edge(i, false, true),
        );
      }
      for (const i of [0, n])
        m.face(
          paint,
          [0, 0, i ? 1 : -1],
          edge(i),
          edge(i, true),
          edge(i, true, true),
          edge(i, false, true),
        );
    }
  });
  const mat = p.bootMat ? "plastic" : paint;
  car.add(
    "cargoWell.floor",
    "CargoLiner",
    [0, floor + 0.005, mid],
    [mat, "rubber", "trim"],
    (m) => {
      m.box(mat, [0, floor + 0.005, mid], [0.892, 0.01, length - 0.06]);
      m.box("trim", [0, floor + 0.013, rear + 0.087], [0.112, 0.009, 0.034]);
      if (!m.level && (p.bootMat || p.bootLining === "bare"))
        for (let i = -5; i <= 5; i++)
          m.box(
            p.bootMat ? "rubber" : "body",
            [0.08 * i, floor + 0.011, mid + 0.027],
            [0.012, 0.006, length - 0.17],
          );
    },
  );
  const under = floor - 0.15;
  const z = rear + 0.322;
  car.add("cargoWell.tank", "FuelTank", [-0.343, under, z], ["gunmetal", "black"], (m) => {
    m.box("gunmetal", [-0.343, under, z], [0.504, 0.164, 0.402]);
    if (!m.level)
      for (const x of [-0.486, -0.19]) m.box("black", [x, under, z], [0.035, 0.175, 0.411]);
  });
  if (p.spareWheel)
    car.add("cargoWell.spare", "SpareWheel", [0.306, under, z], ["tyre", "rim", "black"], (m) => {
      const n = curveSamples(m, [12, 18, 24, 36], [8, 12, 14, 18], 8);
      const pt = (y: number): V => [0.306, under + y, z];
      m.rod("tyre", pt(-0.085), pt(0.085), d.r, n);
      m.rod("rim", pt(-0.088), pt(0.088), d.rim, n);
      if (!m.level) m.rod("black", pt(-0.095), pt(-0.088), 0.05, n);
    });
  if (p.toolkit)
    car.add(
      "cargoWell.tools",
      "ToolRoll",
      [0, floor + 0.066, stop - 0.187],
      ["plastic", "seat"],
      (m) => {
        const pt = (x: number): V => [x, floor + 0.066, stop - 0.187];
        m.rod("plastic", pt(-0.278), pt(0.086), 0.054, m.level ? 8 : 14);
        for (const x of [-0.22, 0.01]) m.rod("seat", pt(x), pt(x + 0.026), 0.058, 8);
      },
      1,
    );
}
