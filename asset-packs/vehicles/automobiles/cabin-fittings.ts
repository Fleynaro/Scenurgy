import { seatStation, steeringColumn } from "./boarding";
import type { Car, Paint, Pen, V } from "./mesh";
import type { Canopy } from "./cabin";
import { previewCabinDatums } from "./layout";

/** Ring data for a loft. Station runs along +Y or +Z, scale multiplies
 * both transverse radii and shade belongs to the band ending at this ring. */
type Ring = readonly [station: number, scale: number, shade: Paint];

/** @param m - Selected part. @param n - Number of angular sectors.
 * @param alongY - Choose horizontal rings instead of the default XY drawing.
 * @param exponent - Coordinate power of the superellipse, one for a circle,
 * smaller positive powers for a broader, squarer shoulder.
 * @param point - Embeds a scaled ring in car space. Parameters are drawing
 * coordinates in [-1,1] and a longitudinal or vertical station.
 * @param first - Initial ring. @param rings - Successive rings in axis order.
 * @returns Nothing. A zero scale forms a triangular fan to a single pole.
 * A closed cap can belong to a different part, e.g. a mirror's silver face.
 */
export function loft(
  m: Pen,
  n: number,
  alongY: boolean,
  exponent: number,
  point: (x: number, y: number, t: number) => V,
  first: Ring,
  rings: Ring[],
): void {
  const section = (i: number, ring: Ring) => {
    // Wrap the final angular station onto the first exactly. Suppressing
    // sin(pi) residue also keeps fractional powers symmetric at the axes.
    const a = (2 * Math.PI * (i % n)) / n;
    const power = (v: number) => (Math.abs(v) < 1e-10 ? 0 : Math.sign(v) * Math.abs(v) ** exponent);
    return point(power(Math.cos(a)) * ring[1], power(Math.sin(a)) * ring[1], ring[0]);
  };
  let from = first;
  for (const to of rings) {
    const dz = to[0] - from[0],
      dr = from[1] - to[1];
    for (let i = 0; i < n; i++) {
      const angle = (2 * Math.PI * (i + 0.5)) / n;
      // The radial/axial normal of a ring strip has the signs of the
      // station increment and negative radius increment respectively.
      const x = dz * Math.cos(angle),
        y = dz * Math.sin(angle);
      const out: V = alongY ? [x, dr, y] : [x, y, dr];
      const a = section(i, from),
        b = section(i + 1, from);
      const c = section(i + 1, to),
        d = section(i, to);
      if (!from[1]) m.face(to[2], out, a, c, d);
      else m.face(to[2], out, a, b, c, to[1] ? d : undefined);
    }
    from = to;
  }
}

/** @param car - Body width and appearance controls. @param at - Upper shell.
 * @param side - Mirror attachment side, signed outboard direction.
 * @returns Nothing. Pods use a tapered forward shell with a rear insert.
 * Sizes are artistic half-dimensions in metres. Cameras use a smaller oval
 * body, vintage mirrors a near-circular polished surround.
 */
export function mirrors(car: Car, at: Canopy, side: number): void {
  const { p, d } = car,
    mode = p.mirrors;
  const camera = mode === "camera",
    round = mode === "retro",
    sport = mode === "sport";
  const rx = camera ? 0.052 : round ? 0.09 : 0.117;
  const ry = camera ? 0.032 : round ? 0.088 : sport ? 0.052 : 0.071;
  const depth = camera ? 0.119 : round ? 0.075 : 0.148;
  const foot = at(side, 0.87, 0.065);
  const x = side * (d.half + (camera ? 0.077 : 0.104)),
    y = foot[1] + 0.084,
    z = foot[2] - 0.044;
  const id = car.isLeft(side) ? "cabin.left.mirror" : "cabin.right.mirror";
  const exponent = round ? 1 : sport ? 0.72 : 0.63;
  const coat: Paint = round ? "chrome" : sport ? "carbon" : camera ? "black" : "body";
  const sectors = (m: Pen) => (m.level === 0 ? 24 : m.level === 1 ? 12 : 6);
  // Tilt the outboard edge aft for a swept plan view and pull the nose
  // inboard. The reflective insert follows this plane including the tilt.
  const pod = (a: number, b: number, t: number): V => [
    x + rx * (a - side * 0.14 * t),
    y + ry * (b + side * 0.09 * a),
    z + depth * (t - 0.34) - side * 0.027 * a,
  ];
  car.add(id, "WingMirror", [x, y, z], [coat, "plastic"], (m) => {
    const rings: Ring[] =
      m.level === 2
        ? [
            [0.48, 1, coat],
            [1, 0, coat],
          ]
        : [
            [0.015, 1, "plastic"],
            [0.38, 1, coat],
            [0.73, 0.84, coat],
            [0.94, 0.5, coat],
            [1, 0, coat],
          ];
    loft(m, sectors(m), false, exponent, pod, [0, 0.85, "plastic"], rings);
  });
  const inset = camera ? "lens" : "mirror";
  car.add(id + ".insert", camera ? "CameraLens" : "MirrorGlass", pod(0, 0, 0), [inset], (m) => {
    loft(m, sectors(m), false, exponent, pod, [0, 0, inset], [[0, 0.85, inset]]);
  });
  car.add(id + ".arm", "MirrorArm", foot, ["plastic"], (m) => {
    const stalk: V = [x - side * rx * 0.64, y - ry * 0.46, z];
    m.rod("plastic", foot, stalk, camera ? 0.016 : 0.026, m.level === 0 ? 10 : 5);
    if (m.level === 0)
      m.rod("plastic", foot, [foot[0] + side * 0.038, foot[1] + 0.009, foot[2] - 0.006], 0.042, 10);
  });
  if (!camera && !round)
    car.add(
      id + ".signal",
      "MirrorIndicator",
      pod(side * 0.35, 0, 0.97),
      ["amber"],
      (m) => {
        // Follow the tapered nose in three spans. The 6 mm lens is proud of
        // the housing so the indicator stays visible from the front quarter.
        const a = pod(-side * 0.19, 0, 1),
          b = pod(side * 0.5, 0, 0.94),
          c = pod(side * 0.86, 0, 0.73);
        m.rod("amber", a, b, 0.006, 5, false);
        m.rod("amber", b, c, 0.006, 5, false);
        m.rod("amber", c, pod(side, 0, 0.38), 0.006, 5, false);
      },
      1,
    );
}

/** @param car - Resolved equipment choice. @param at - Roof surface.
 * @returns Nothing. Rail feet meet the roof outside even the broadest
 * panoramic pane. The removable equipment shares the two crossbar heights.
 */
export function roofEquipment(car: Car, at: Canopy): void {
  const { p } = car,
    gear = p.roofGear;
  if (gear === "none") return;
  const roof = p.height;
  const x = at(0.84, 0.5, 1)[0],
    back = at(0.84, 0.18, 1)[2],
    front = at(0.84, 0.82, 1)[2];
  const mid = (back + front) / 2,
    half = (front - back) / 2;
  const rail = roof + 0.043,
    bar = rail + 0.034;
  for (const sign of [-1, 1]) {
    const id = car.isLeft(sign) ? "cabin.left.rail" : "cabin.right.rail";
    car.add(id, "RoofRail", [sign * x, rail, mid], ["trim", "plastic"], (m) => {
      // Incline the 18 mm rail ends towards their mounts. Both mounts
      // enter the metal by a few mm to account for roof chord error.
      const n = m.level === 0 ? 10 : m.level === 1 ? 6 : 4;
      m.rod("trim", [sign * x, rail, back], [sign * x, rail, front], 0.018, n, false);
      for (const end of [-1, 1]) {
        const [u, h, z] = at(sign * 0.84, 0.5 + end * 0.411, 1);
        m.rod("plastic", [u, h - 0.005, z], [sign * x, rail, mid + end * half], 0.026, n);
      }
    });
    if (gear === "rails") continue;
    const z = mid + sign * half * 0.82;
    car.add(
      sign < 0 ? "cabin.rearBar" : "cabin.frontBar",
      "RoofCrossbar",
      [0, bar, z],
      ["plastic"],
      (m) => {
        m.box("plastic", [0, bar, z], [2 * x + 0.052, 0.036, 0.062]);
      },
    );
  }
  if (gear === "rails") return;
  if (gear === "lightbar") {
    const z = mid + 0.82 * half,
      h = bar + 0.063;
    car.add("cabin.roofLamp", "RoofLamp", [0, h, z], ["black", "head"], (m) => {
      m.box("black", [0, h, z], [1.94 * x, 0.092, 0.084]);
      const count = m.level === 2 ? 1 : 12;
      const spacing = (x * 1.8) / count;
      for (let i = 0; i < count; i++)
        m.box(
          "head",
          [(i - (count - 1) / 2) * spacing, h, z + 0.043],
          [0.89 * spacing, 0.056, 0.008],
        );
    });
    return;
  }
  if (gear === "box") {
    // 345 mm deep aero box, sized to leave both ends within the roof
    // envelope on short cars. The shoulder band is the lid joint.
    const base = bar + 0.016;
    const point = (a: number, b: number, t: number): V => [
      a * x * 0.92,
      base + t,
      b * half * 1.46 + mid,
    ];
    car.add("cabin.box", "RoofBox", [0, base, mid], ["black", "plastic"], (m) => {
      const profile: Ring[] =
        m.level === 2
          ? [
              [0, 0.75, "plastic"],
              [0.14, 1, "plastic"],
              [0.345, 0, "black"],
            ]
          : [
              [0, 0.77, "plastic"],
              [0.095, 0.98, "plastic"],
              [0.12, 1, "black"],
              [0.143, 0.985, "plastic"],
              [0.158, 1, "black"],
              [0.29, 0.87, "black"],
              [0.34, 0.58, "black"],
              [0.345, 0, "black"],
            ];
      loft(
        m,
        m.level === 0 ? 28 : m.level === 1 ? 14 : 8,
        true,
        0.67,
        point,
        [0, 0, "plastic"],
        profile,
      );
    });
    return;
  }
  car.add("cabin.basket", "RoofBasket", [0, bar, mid], ["plastic"], (m) => {
    // Luggage sits on strips bridging the two crossbars. A thin tubular
    // perimeter is carried on four vertical stanchions, not a solid slab.
    const h = bar + 0.031;
    const count = m.level === 0 ? 6 : 3;
    for (let i = 0; i < count; i++)
      m.box("plastic", [((2 * i) / (count - 1) - 1) * x, h, mid], [0.047, 0.028, 2 * half]);
    for (const sign of [-1, 1]) {
      m.box("plastic", [x * sign, h + 0.097, mid], [0.035, 0.04, 2 * half]);
      m.box("plastic", [0, h + 0.097, mid + sign * half], [2 * x, 0.04, 0.035]);
      for (const s of [-1, 1])
        m.box("plastic", [x * sign, h + 0.048, mid + s * (half - 0.016)], [0.033, 0.1, 0.033]);
    }
  });
}

/** @param car - Cabin opening. @param at - Upper shell coordinates.
 * @returns Nothing. Model the visible portions above the 170 mm deep dark
 * interior tray. Each seat has an independent back and head restraint. */
export function cockpit(car: Car, at: Canopy, articulated = false): void {
  const { d, p } = car;
  const rise = p.height - d.belt;
  const span = d.frontBase - d.rearBase;
  for (const rear of [false, true]) {
    // Omit the second row on two-door cars and very short cabs. Seat centres
    // are drawn between actual pillars, allowing the glass rake to vary.
    if (rear && (p.doors === "two" || span < 1.94)) continue;
    for (const sign of [-1, 1]) {
      const t = seatStation(car, at, rear, articulated);
      const station = at(sign * 0.48, t, 0.48);
      const [x, , z] = station;
      const id = "cabin." + (rear ? "rear" : "front") + (sign < 0 ? "Left" : "Right") + "Seat";
      const width = Math.min(0.254, d.glassWidth * 0.325);
      const shoulder = rise * (rear ? 0.31 : 0.405);
      const rest = rise * (rear ? 0.565 : 0.715);
      const datum = articulated ? previewCabinDatums(d) : undefined;
      const base = datum?.seat ?? d.belt - 0.17;
      const drop = (datum?.trim ?? base) - base;
      if (datum)
        car.add(
          id + ".mount",
          "SeatRail",
          [x, (datum.floor + base) / 2, z + 0.16],
          ["plastic"],
          (m) => {
            for (const edge of [-1, 1])
              m.box(
                "plastic",
                [x + edge * width * 0.58, (datum.floor + base) / 2, z + 0.15],
                [0.035, base - datum.floor, 0.31],
              );
          },
          1,
        );
      // The back slopes rearward by 84 mm over its visible height. Widen
      // the upper bolsters and curl them toward the occupant in front.
      const back = (u: number, v: number, h: number): V => [
        x + u * width,
        base + h * (shoulder + 0.17),
        z + 0.065 * v + 0.084 * (1 - h) + 0.048 * u * u,
      ];
      car.add(id, "SeatBack", station, ["seat"], (m) => {
        const bands: Ring[] =
          m.level === 2
            ? [
                [0, 0.94, "seat"],
                [1, 0.78, "seat"],
                [1, 0, "seat"],
              ]
            : [
                [0, 0.94, "seat"],
                [0.6, 1, "seat"],
                [0.89, 0.95, "seat"],
                [1, 0.71, "seat"],
                [1, 0, "seat"],
              ];
        loft(
          m,
          m.level === 0 ? 16 : m.level === 1 ? 10 : 4,
          true,
          0.61,
          back,
          [0, 0, "seat"],
          bands,
        );
      });
      const head = (u: number, v: number, h: number): V => [
        x + u * width * 0.56,
        d.belt + shoulder + (rest - shoulder) * h - drop,
        z + v * 0.062 - 0.014 * h,
      ];
      car.add(id + ".headrest", "Headrest", head(0, 0, 0.5), ["seat", "chrome"], (m) => {
        const start = m.level === 0 ? 0.15 : 0;
        const rings: Ring[] =
          m.level === 2
            ? [
                [0, 1, "seat"],
                [1, 1, "seat"],
                [1, 0, "seat"],
              ]
            : [
                [start, 0.74, "seat"],
                [0.32, 1, "seat"],
                [0.83, 0.96, "seat"],
                [1, 0.72, "seat"],
                [1, 0, "seat"],
              ];
        loft(
          m,
          m.level === 0 ? 16 : m.level === 1 ? 8 : 4,
          true,
          0.56,
          head,
          [start, 0, "seat"],
          rings,
        );
        if (start)
          for (const s of [-1, 1])
            m.rod("chrome", head(s * 0.38, 0, 0), head(s * 0.38, 0, start), 0.009, 6, false);
      });
    }
  }
  // Tuck the instrument panel and steering hub under the base of the
  // windshield. Lower the hub in very low cabins to clear the sloped glass.
  const z = d.frontBase - 0.235;
  car.add("cabin.dash", "Dashboard", [0, d.belt, z], ["dash"], (m) => {
    const pad = (a: number, b: number, h: number): V => [
      a * d.glassWidth * 0.94,
      d.belt + h,
      z + b * 0.21,
    ];
    loft(
      m,
      m.level === 0 ? 24 : m.level === 1 ? 12 : 8,
      true,
      0.38,
      pad,
      [-0.17, 0, "dash"],
      [
        [-0.17, 1, "dash"],
        [-0.026, 1, "dash"],
        [0.014, 0.89, "dash"],
        [0.024, 0, "dash"],
      ],
    );
  });
  const column = articulated ? steeringColumn(car) : undefined;
  const hub: V = column?.hub ?? [-d.glassWidth * 0.46, d.belt - 0.028, z - 0.32];
  car.add(
    "cabin.dash.steering",
    "SteeringWheel",
    hub,
    ["plastic", "dash"],
    (m) => {
      m.rod("dash", hub, [hub[0], column ? d.belt - 0.069 : hub[1] - 0.041, z], 0.042, 8);
      const n = column ? (m.level === 0 ? 24 : 12) : m.level === 0 ? 18 : 9;
      const rim = (i: number): V => {
        const a = (i * 2 * Math.PI) / n;
        if (column)
          return [
            hub[0] + column.radius * Math.sin(a),
            hub[1] + column.radius * column.up[1] * Math.cos(a),
            hub[2] + column.radius * column.up[2] * Math.cos(a),
          ];
        return [
          hub[0] + 0.166 * Math.sin(a),
          hub[1] + 0.148 * Math.cos(a),
          hub[2] + 0.066 * Math.cos(a),
        ];
      };
      for (let i = 0; i < n; i++) {
        m.rod("plastic", rim(i), rim((i + 1) % n), 0.016, m.level === 0 ? 6 : 4, false);
        if (i % (n / 3) === 0) m.rod("dash", hub, rim(i), 0.018, 5, false);
      }
    },
    1,
  );
  const mount = at(0, 1, 0.87);
  const glass: V = [0, mount[1] - 0.043, mount[2] - 0.119];
  car.add(
    "cabin.insideMirror",
    "RearViewMirror",
    glass,
    ["plastic", "mirror"],
    (m) => {
      m.rod("plastic", mount, glass, 0.012, 6);
      m.box("plastic", glass, [0.235, 0.073, 0.034]);
      m.box("mirror", [0, glass[1], glass[2] - 0.018], [0.212, 0.057, 0.005]);
    },
    1,
  );
}
