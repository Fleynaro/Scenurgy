import {
  curveSamples,
  doorBays,
  loft,
  side,
  type Car,
  type V,
  type Canopy,
  type Paint,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";
import { pressings } from "./pressings";
import { hardpoints } from "./survey";

/** @param car - Body frame. @param pane - Live side glazing.
 * @param s - +X left, -X right. @returns Nothing.
 * The 1,875 mm envelope is to the OUTSIDE of the mirror pods. A generic
 * mirror locator measured to the centre would put a second whole pod
 * outside that envelope. Parent the arms and silvering to their own doors. */
export function tenMirror(car: Car, pane: Canopy, s: number) {
  const id = car.isLeft(s) ? "cabin.left.mirror" : "cabin.right.mirror",
    foot = pane(s, 0.877, 0.076);
  const sport = car.p.mirrors === "sport",
    round = car.p.mirrors === "retro";
  const w = round ? 0.071 : sport ? 0.075 : 0.085,
    h = round ? 0.069 : sport ? 0.041 : 0.055;
  const x = hardpoints.mirrors / 2000 - w,
    y = foot[1] + 0.028,
    z = foot[2] - 0.051;
  const coat: Paint = round ? "chrome" : sport ? "body" : "plastic";
  const pod = (u: number, v: number, t: number): V => [
    s * x + w * u - 0.008 * s * (t + 0.02),
    y + h * v + 0.006 * s * u,
    z + 0.099 * t - 0.022 * s * u,
  ];
  const power = round ? 1 : 0.57;
  const sectors = (m: Parameters<typeof curveSamples>[0]) =>
    curveSamples(m, [8, 12, 20, 32], [8, 8, 12, 12], 8);
  car.add(id, "WingMirror", pod(0, 0, 0), [...new Set<Paint>([coat, "black"])], (m) => {
    loft(
      m,
      sectors(m),
      false,
      power,
      pod,
      [-0.02, 0.85, "black"],
      [
        [-0.02, 1, "black"],
        [0.12, 1, coat],
        [0.68, 0.86, coat],
        [1, 0.48, coat],
        [1.02, 0, coat],
      ],
    );
  });
  car.add(id + ".insert", "MirrorGlass", pod(0, 0, -0.02), ["mirror"], (m) => {
    loft(m, sectors(m), false, power, pod, [-0.02, 0, "mirror"], [[-0.02, 0.85, "mirror"]]);
  });
  car.add(id + ".arm", "MirrorArm", foot, ["plastic"], (m) => {
    m.rod("plastic", foot, pod(-s * 0.73, -0.36, 0.53), 0.023, m.level ? 6 : 10);
    if (!m.level)
      m.face(
        "plastic",
        [s, 0, 0],
        pane(s, 0.807, 0.064),
        pane(s, 0.933, 0.064),
        pane(s, 0.925, 0.33),
      );
  });
}

/** @param car - Surveyed fender. @param s - Flank sign.
 * @param prefix - Semantic side. @param p - Wheel lip settings. @returns Nothing.
 * The stamped quarter drops over the tyre crown. Keep the full hidden
 * wheel well for spring travel, but return the visible outer sheet only
 * through the free space outboard of the sidewall. Raised wheel lips use
 * their own exposed shape instead of putting two incompatible lips here. */
function wheelSpat(car: Car, s: number, prefix: string, p: TenParameters) {
  const d = car.d;
  if (car.p.flares !== "plain" || p.rearArchDrop === 0) return;
  const z = d.rear,
    radius = d.r + d.gap;
  const outer = (d.survey?.tracks?.[1] ?? 2 * d.track) / 2 + d.tyre * 0.53;
  const reach = radius * 0.965;
  const at = (q: number, t: number): V => {
    const station = z + q * reach;
    const high = d.r + Math.sqrt(radius ** 2 - (station - z) ** 2) + 0.011;
    // Blend a flattened, softly radiused crown into the legs of the
    // original aperture, without pinching the hidden suspension well.
    const cap = d.r + radius - p.rearArchDrop / 1000;
    const flat = cap - 0.081 * q ** 4;
    const drop = Math.max(0.0005, high - flat) * (1 - Math.abs(q) ** 12);
    const y = high - drop * t;
    const fraction = (y - d.floor) / (d.shoulder(station) - d.floor);
    const x = Math.max(outer + 0.009, d.flank(station, fraction) + 0.0035);
    return [s * x, y, station];
  };
  car.add(prefix + "Quarter.return", "QuarterPanel", at(0, 0.5), ["body", "rubber"], (m) => {
    const n = curveSamples(m, [8, 12, 16, 24], [8, 8, 12, 12], 8);
    const lip = (q: number): V => {
      const [x, y, a] = at(q, 1);
      return [x - s * 0.007, y - 0.006, a];
    };
    for (let i = 0; i < n; i++) {
      const a = (2 * i) / n - 1,
        b = (2 * (i + 1)) / n - 1;
      const p = at(a, 0),
        r = at(a, 1),
        u = at(b, 0),
        v = at(b, 1);
      // Match the surrounding stamped panel analytically. Using a flat
      // face normal here printed the old semicircle through the paint.
      const slope = ([, y, station]: V): V => {
        const height = d.shoulder(station) - d.floor;
        const f = (y - d.floor) / height;
        const dxdy =
          (d.flank(station, f + 0.0001) - d.flank(station, f - 0.0001)) / (0.0002 * height);
        const dxdz = (d.flank(station + 0.001, f) - d.flank(station - 0.001, f)) / 0.002;
        return [s, -dxdy, -dxdz];
      };
      if (i === 0) m.face("body", [s, 0, 0], p, v, u, undefined, slope);
      else if (i === n - 1) m.face("body", [s, 0, 0], p, r, u, undefined, slope);
      else m.face("body", [s, 0, 0], p, r, v, u, slope);
      m.face("rubber", [s, -1, 0], r, lip(a), lip(b), v);
    }
  });
}

/** @param car - Measured coach. @param p - Optional strips and guards.
 * @returns Nothing. Split the rub strip at the actual front AND rear
 * shut lines, otherwise a black rail floats across the opened doorways. */
export function tenTrim(car: Car, p: TenParameters) {
  const { d } = car;
  for (const s of [-1, 1]) {
    const prefix = car.isLeft(s) ? "left" : "right";
    wheelSpat(car, s, prefix, p);
    // The fixed inboard splash shield hides the engine bay and carpet
    // beyond each tyre. Leave steering and spring travel in front of it.
    for (const axle of [d.front, d.rear]) {
      const id = prefix + (axle > 0 ? "FrontWell" : "RearWell") + ".shield";
      const x = s * (d.track - d.tyre * 0.65);
      car.add(id, "WheelWell", [x, d.r, axle], ["void"], (m) => {
        const n = m.level === 0 ? 16 : 8;
        const point = (i: number): V => [
          x,
          d.r + (d.r + d.gap) * Math.sin((i * Math.PI) / n),
          axle + (d.r + d.gap) * Math.cos((i * Math.PI) / n),
        ];
        for (let i = 0; i < n; i++)
          m.face("void", [s, 0, 0], [x, d.r, axle], point(i), point(i + 1));
      });
    }
    pressings(car, p, s, prefix);
    if (p.waistStrip !== "none")
      for (const bay of doorBays(car)) {
        const id = prefix + (bay.front ? "FrontDoor" : "RearDoor") + ".moulding";
        const coat: Paint = p.waistStrip === "painted" ? "body" : "rubber";
        const lo = Math.max(bay.from + 0.005, d.rear + d.r + d.gap - 0.018),
          hi = bay.to - 0.005;
        const point = (t: number, v: number): V =>
          side(
            car,
            s,
            lo + (hi - lo) * t,
            0.535 + v * 0.029 * (0.76 + Math.min(0.24, t * 8, (1 - t) * 8)),
            0.007 + 0.006 * (1 - v * v),
          );
        car.add(id, "SideMoulding", point(0.5, 0), [coat], (m) => {
          const count = m.level === 0 ? 9 : m.level === 1 ? 5 : 3;
          for (let i = 0; i < count; i++) {
            const a = i / count,
              b = (i + 1) / count;
            for (const k of [-1, 1])
              m.face(coat, [s, 0, 0], point(a, 0), point(b, 0), point(b, k), point(a, k));
          }
        });
      }
    const z = d.front - 0.388;
    const at = side(car, s, z, 0.701, 0.003);
    car.add(
      prefix + "Fender." + prefix + "Repeater",
      "Indicator",
      at,
      ["rubber", "reflector", "amber"],
      (m) => {
        if (p.indicators === "clear")
          m.box("amber", [at[0] + s * 0.017, at[1], at[2]], [0.002, 0.019, 0.018]);
        m.box("rubber", at, [0.018, 0.038, 0.075]);
        m.box(
          p.indicators === "clear" ? "reflector" : "amber",
          [at[0] + s * 0.012, at[1], at[2]],
          [0.009, 0.028, 0.064],
        );
      },
      1,
    );
    if (p.mudFlaps)
      car.add(
        prefix + "Quarter.flap",
        "MudFlap",
        [d.half * s, d.floor, d.rear - d.r - d.gap],
        ["rubber"],
        (m) => {
          m.box(
            "rubber",
            [s * (d.half - 0.132), d.floor - 0.029, d.rear - d.r - d.gap - 0.013],
            [0.186, 0.139, 0.016],
            0.112,
          );
        },
        1,
      );
    if (s < 0) {
      const at = side(car, s, d.rear - 0.303, 0.76, 0.005);
      car.add(
        prefix + "Quarter.fill",
        "FuelDoor",
        at,
        ["rubber", "body"],
        (m) => {
          const pt = (x: number, y: number, mm: number) =>
            side(car, s, d.rear - 0.303 + x * 0.086, 0.76 + y * 0.097, mm / 1000);
          for (const k of [-1, 1]) {
            m.face(
              "rubber",
              [s, 0, 0],
              pt(k, -1, 5),
              pt(k, 1, 5),
              pt(k * 0.962, 0.956, 5),
              pt(k * 0.962, -0.956, 5),
            );
            m.face(
              "rubber",
              [s, 0, 0],
              pt(-1, k, 5),
              pt(1, k, 5),
              pt(0.962, k * 0.956, 5),
              pt(-0.962, k * 0.956, 5),
            );
          }
          m.face(
            "body",
            [s, 0, 0],
            pt(-0.962, -0.956, 5),
            pt(0.962, -0.956, 5),
            pt(0.962, 0.956, 5),
            pt(-0.962, 0.956, 5),
          );
        },
        1,
      );
    }
  }
}
