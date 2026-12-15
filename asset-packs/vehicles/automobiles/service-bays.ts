import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismControl, MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { glasshouse } from "./cabin";
import { deck, run } from "./coachwork";
import { mix } from "./layout";
import type { Car, Paint, Pen, V } from "./mesh";
import type { ServiceSettings } from "./service-settings";
import { sideDoorControls } from "./side-doors";
import { spoilerOnRoof } from "./tuning";

/** True for rear closures that include the backlight and use a roof hinge. */
export function liftgateBody({ p }: Car): boolean {
  return ["hatchback", "wagon", "suv", "offroad", "van"].includes(p.body);
}
/** Signed transverse and longitudinal cuts in the shared deck parametrisation.
 * Leave the main fender edges and the apron in place. The liftgate reaches the
 * backlight, which travels with it, instead of a fixed transverse web. */
export function closureLimits(car: Car, end: number) {
  return { half: 0.91, inner: end < 0 && liftgateBody(car) ? 0 : 0.046, outer: 0.965 };
}

/** One real service well, expressed through cutout rails rather than bounds. */
interface Well {
  /** Lowest closed height above the usable deck area. */
  readonly roof: number;
  /** Tray floor in local metres. */
  readonly floor: number;
  /** Minimum inset transverse half span. */
  readonly half: number;
  /** Cargo or engine bay's longitudinal datum. */
  readonly z: number;
  /** Positive central usable length. */
  readonly length: number;
}

/** Register a full continuous bucket. Lining slopes from the actual curved
 * aperture to a rectangular floor; it cannot be seen outside the rocker.
 * At LOD2 the well still opens, with fewer strips and no small fittings. */
export function well(
  car: Car,
  end: number,
  depth: number,
  liner?: Paint,
  wheelHousings = false,
): Well {
  const front = end > 0;
  const root = front ? "engineBay" : "cargoWell";
  const trim: Paint = liner ?? (front ? "gunmetal" : "plastic");
  const { half: u, inner: a, outer: b } = closureLimits(car, end);
  const lip = (x: number, t: number): V => deck(car, end, x, t, -0.022);
  const z0 = lip(0, a)[2],
    z1 = lip(0, b)[2];
  const length = Math.abs(z1 - z0) * 0.77;
  const z = (z0 + z1) / 2;
  // Restrict all upper hardware by the lower of several sampled shell
  // heights. The taper may be steep at the front of a low coupe.
  let roof = Infinity,
    half = Infinity;
  for (const t of run(a, b, 6)) {
    roof = Math.min(roof, lip(u, t)[1], lip(0, t)[1]);
    half = Math.min(half, lip(u, t)[0]);
  }
  half *= front ? 0.75 : 0.84;
  const floor = Math.max(car.d.floor + 0.04, roof - Math.min(0.47, (roof - car.d.floor) * depth));
  const lower = (x: number, t: number): V => [x * half, floor, z + end * (t - 0.5) * length];
  // On a low transverse front end the outer wings rise above the
  // tyre. A straight line from their lip to the floor can cross the
  // wheel; fold the walls in at the deck, then drop vertically.
  const shelf = (x: number, t: number): V => {
    const [, height] = lip(x * u, mix(a, b, t));
    const [xx, , zz] = lower(x, t);
    return [xx, height - 0.021, zz];
  };
  car.add(root, front ? "EngineBay" : "CargoWell", [0, floor, z], ["plastic", trim], (m) => {
    const counts = m.level === 0 ? 10 : m.level === 1 ? 6 : 3;
    const bands = run(0, 1, counts);
    for (const [i, l] of bands.entries()) {
      const r = bands[i + 1];
      if (r === undefined) break;
      for (const side of [-1, 1]) {
        const wall = (n: V, x0: number, t0: number, x1: number, t1: number) => {
          const l0 = lip(u * x0, mix(a, b, t0)),
            l1 = lip(u * x1, mix(a, b, t1));
          if (wheelHousings) m.face(trim, [0, 1, 0], l0, l1, shelf(x1, t1), shelf(x0, t0));
          m.face(
            trim,
            n,
            wheelHousings ? shelf(x0, t0) : l0,
            wheelHousings ? shelf(x1, t1) : l1,
            lower(x1, t1),
            lower(x0, t0),
          );
        };
        wall([-side, 0, 0], side, l, side, r);
        const stop = (side + 1) / 2;
        wall([0, 0, -side * end], mix(-1, 1, l), stop, mix(-1, 1, r), stop);
      }
    }
    m.face(liner ?? "plastic", [0, 1, 0], lower(-1, 0), lower(1, 0), lower(1, 1), lower(-1, 1));
  });
  if (front)
    for (const side of [-1, 1]) {
      const [x, y, zz] = lip(side * u * 0.62, car.d.survey?.frontHinged ? b : a);
      car.add(
        "engineBay.hinge" + (car.isLeft(side) ? "Left" : "Right"),
        "PanelHinge",
        [x, y - 0.02, zz],
        ["gunmetal"],
        (m) => {
          m.box("gunmetal", [x, y - 0.03, zz], [0.065, 0.034, Math.min(0.08, length * 0.21)]);
        },
        1,
      );
    }
  return { roof, floor, half, z, length };
}

/** Rotatable block frame. The semantic cylinders and their fasteners keep
 * their aspect and axes when the same package is transverse. */
interface Block {
  point(side: number, height: number, along: number): V;
  box(
    m: Pen,
    paint: Paint,
    side: number,
    height: number,
    along: number,
    x: number,
    y: number,
    z: number,
  ): void;
  readonly width: number;
  readonly length: number;
  readonly height: number;
}
function block(bay: Well, settings: ServiceSettings): Block {
  const transverse = settings.engineMount === "transverse";
  const length =
    Math.min(0.87, transverse ? bay.half * 1.52 : bay.length * 0.78) *
    (0.45 + (0.55 * settings.engineSize) / 100);
  const width =
    Math.min(0.72, transverse ? bay.length * 0.74 : bay.half * 1.49) *
    (0.5 + (0.5 * settings.engineSize) / 100);
  const height = Math.max(
    0.025,
    (bay.roof - bay.floor - 0.06) * (0.4 + (0.6 * settings.engineHeight) / 100),
  );
  const point = (side: number, h: number, along: number): V =>
    transverse
      ? [along * length, bay.floor + 0.02 + h * height, bay.z - side * width]
      : [side * width, bay.floor + 0.02 + h * height, bay.z + along * length];
  return {
    point,
    width,
    length,
    height,
    box(m, paint, s, h, a, x, y, z) {
      m.box(
        paint,
        point(s, h, a),
        transverse ? [z * length, y * height, x * width] : [x * width, y * height, z * length],
      );
    },
  };
}

/** A styled but non-simulated power package. Stationary engine subparts have
 * individual semantic slots and are never addressed by the hood hinge. */
function powertrain(car: Car, bay: Well, settings: ServiceSettings) {
  if (settings.powerUnit === "empty") return;
  const b = block(bay, settings);
  const electric = settings.powerUnit === "electric";
  const vee = settings.powerUnit === "vee";
  const colour =
    settings.engineCover === "painted"
      ? "body"
      : settings.engineCover === "satin"
        ? "disc"
        : "plastic";
  car.add(
    "engineBay.engine",
    electric ? "ElectricDriveUnit" : "EngineBlock",
    b.point(0, 0.45, 0),
    ["disc", "gunmetal"],
    (m) => {
      if (electric) {
        m.rod(
          "disc",
          b.point(-0.47, 0.44, -0.05),
          b.point(0.47, 0.44, -0.05),
          Math.min(0.35 * b.height, 0.25 * b.length),
          m.level === 0 ? 14 : m.level === 1 ? 10 : 6,
        );
        b.box(m, "gunmetal", 0, 0.24, 0.05, 0.83, 0.43, 0.66);
      } else {
        b.box(m, "disc", 0, 0.46, 0.02, vee ? 0.91 : 0.71, 0.68, 0.91);
        b.box(m, "gunmetal", 0, 0.14, 0.055, 0.76, 0.23, 0.64);
      }
    },
  );
  const covers = vee ? [-0.27, 0.27] : [0];
  for (const [i, s] of covers.entries())
    car.add(
      "engineBay.engine.cover" + String(i),
      electric ? "PowerInverter" : "EngineCover",
      b.point(s, 0.88, 0),
      [colour, "gunmetal", "disc"],
      (m) => {
        const width = vee ? 0.42 : 0.73;
        b.box(m, colour, s, 0.87, 0, width, 0.19, electric ? 0.79 : 0.84);
        b.box(m, "gunmetal", s, 0.74, 0, width * 1.06, 0.055, 0.87);
        if (m.level === 0)
          for (const rail of [-0.24, -0.1, 0.1, 0.24]) {
            b.box(
              m,
              "disc",
              s + rail * width,
              0.978,
              0,
              width * 0.065,
              0.033,
              electric ? 0.65 : 0.48,
            );
          }
      },
    );
  if (!electric) {
    const bank = vee ? 0.46 : 0.4;
    car.add(
      "engineBay.engine.manifold",
      "EngineManifold",
      b.point(bank, 0.65, 0),
      ["gunmetal", "disc"],
      (m) => {
        m.rod(
          "gunmetal",
          b.point(bank, 0.65, -0.36),
          b.point(bank, 0.65, 0.36),
          Math.min(0.031, b.height * 0.18),
          m.level === 0 ? 10 : 6,
        );
        if (m.level !== 2)
          for (const k of [-0.3, -0.1, 0.1, 0.3])
            m.rod(
              "disc",
              b.point(bank, 0.65, k),
              b.point(0.25, 0.81, k),
              Math.min(0.026, b.height * 0.14),
              m.level === 0 ? 8 : 5,
            );
      },
    );
  }
  if (settings.engineAuxiliaries) auxiliary(car, bay, electric);
}

/** Draw hardware in perimeter strips left around the central block, not on
 * top of an engine whose height control could otherwise intersect hoses. */
function auxiliary(car: Car, bay: Well, electric: boolean) {
  const { floor, roof, z, length, half } = bay;
  const h = roof - floor;
  const place = (u: number, v: number, t: number): V => [u * half, floor + v * h, z + t * length];
  const rad = place(0, 0.4, 0.45);
  car.add("engineBay.radiator", "VehicleRadiator", rad, ["gunmetal", "disc"], (m) => {
    m.box("gunmetal", rad, [half * 1.56, h * 0.72, length * 0.083]);
    if (m.level !== 2)
      for (const j of run(-0.28, 0.28, m.level === 0 ? 10 : 5))
        m.box("disc", place(0, 0.4 + j, 0.404), [half * 1.49, h * 0.021, length * 0.011]);
  });
  const battery = place(-0.78, 0.26, -0.23);
  car.add(
    "engineBay.battery",
    "VehicleBattery",
    battery,
    ["black", "disc", "amber"],
    (m) => {
      m.box("black", battery, [half * 0.34, h * 0.46, length * 0.23]);
      if (m.level !== 2)
        for (const s of [-1, 1])
          m.box(
            electric && s > 0 ? "amber" : "disc",
            [battery[0] + s * half * 0.1, battery[1] + h * 0.25, battery[2]],
            [half * 0.072, h * 0.075, length * 0.074],
          );
    },
    1,
  );
  const tank = place(0.79, 0.29, -0.3);
  car.add(
    "engineBay.reservoir",
    "CoolantReservoir",
    tank,
    ["white", "black"],
    (m) => {
      const r = Math.min(half * 0.135, length * 0.1);
      m.rod(
        "white",
        [tank[0], floor + 0.02, tank[2]],
        [tank[0], tank[1] + h * 0.16, tank[2]],
        r,
        m.level === 0 ? 10 : 6,
      );
      m.rod(
        "black",
        [tank[0], tank[1] + h * 0.16, tank[2]],
        [tank[0], tank[1] + h * 0.23, tank[2]],
        r * 0.54,
        6,
      );
    },
    1,
  );
  car.add(
    "engineBay.services",
    electric ? "PowerHarness" : "CoolantLine",
    place(0.8, 0.26, 0.09),
    ["rubber", "amber"],
    (m) => {
      const path = [place(0.96, 0.27, -0.3), place(0.94, 0.34, 0.05), place(0.73, 0.35, 0.39)];
      const r = Math.min(0.018, half * 0.048, length * 0.055);
      for (const [i, a] of path.entries()) {
        const b = path[i + 1];
        if (b) m.rod(electric ? "amber" : "rubber", a, b, r, m.level === 0 ? 8 : 5);
      }
    },
    1,
  );
}

function cargo(car: Car, w: Well, details: boolean) {
  if (!details) return;
  const { half, length, z, floor, roof } = w;
  const sill = Math.min(0.07, (roof - floor) * 0.17);
  car.add(
    "cargoWell.mat",
    "CargoLiner",
    [0, floor + 0.006, z],
    ["dash", "rubber"],
    (m) => {
      m.box("dash", [0, floor + 0.006, z], [1.58 * half, 0.012, 0.89 * length]);
      if (m.level === 0)
        for (const s of run(-0.7, 0.7, 9))
          m.box("rubber", [s * half, floor + 0.016, z], [0.018, 0.007, length * 0.78]);
    },
    1,
  );
  for (const [i, side] of [-1, 1].entries()) {
    const x = side * half * 0.88;
    const a: V = [x, floor + sill, z + length * 0.32];
    car.add(
      "cargoWell.tieDown" + String(i),
      "CargoTieDown",
      a,
      ["disc", "plastic"],
      (m) => {
        m.box("plastic", [x, floor + 0.013, a[2]], [half * 0.14, 0.026, length * 0.14]);
        m.rod("disc", a, [x, a[1], z + length * 0.42], Math.min(0.009, length * 0.034), 6);
      },
      1,
    );
  }
}

/** Additional isolated preview construction. Already-open pickups have a
 * load bed, not a fictitious boot; their bed stays in the chassis. */
export function serviceBays(car: Car, settings: ServiceSettings): void {
  powertrain(car, well(car, 1, 0.71), settings);
  if (car.p.body !== "pickup")
    cargo(car, well(car, -1, 0.25 + (0.65 * settings.cargoDepth) / 100), settings.cargoFittings);
}

/** Generate pose metadata only for exact visible semantic surfaces of each
 * panel. Related glazing, scoops and spoiler geometry share their lid's
 * transform. The renderer may split a combined material draw only once. */
export function carMechanisms(car: Car, meshes: readonly GalleryMesh[]): MechanismManifest {
  const owners = new Set(meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
  const hinge = (
    part: string,
    controlId: string,
    label: string,
    pivot: V,
    angle: number,
    extra: string[],
  ): MechanismControl => ({
    id: controlId,
    label,
    initial: 0,
    durationTicks: 58,
    outputs: [...owners]
      .filter(
        (id) =>
          [part, ...extra].some((prefix) => id === prefix || id.startsWith(prefix + ".")) ||
          (extra.includes("spoiler") && /^spoiler\.(left|right)(Bracket|End)$/.test(id)),
      )
      .sort()
      .map((id) => ({ part: id, kind: "hinge", pivot, axis: [1, 0, 0], radians: angle })),
  });
  // A front-hinged lid lifts the scuttle edge, reversing both the pivot
  // and the sign. Damage latches must follow its opposite free edge.
  const forward = car.d.survey?.frontHinged;
  const aperture = closureLimits(car, 1);
  const controls = [
    hinge(
      "bonnet",
      "hood",
      "Hood",
      deck(car, 1, 0, forward ? aperture.outer : aperture.inner, -0.01),
      forward ? 1.18 : -1.02,
      [],
    ),
  ];
  if (car.p.body !== "pickup") {
    const hatch = liftgateBody(car);
    const attached = hatch ? ["cabin.backlight"] : [];
    if (!spoilerOnRoof(car)) attached.push("spoiler");
    controls.push(
      hinge(
        "boot",
        "trunk",
        hatch && car.d.survey?.liftgate ? "Liftgate" : "Trunk",
        hatch ? glasshouse(car)(0, 0, 1) : deck(car, -1, 0, closureLimits(car, -1).inner, -0.012),
        car.d.survey?.liftgate?.radians ?? (hatch ? 1.29 : 1.14),
        attached,
      ),
    );
  }
  controls.push(...sideDoorControls(car, owners));
  const manifest = { schemaVersion: 1, controls } as const;
  validateMechanismManifest(manifest, owners);
  return manifest;
}
