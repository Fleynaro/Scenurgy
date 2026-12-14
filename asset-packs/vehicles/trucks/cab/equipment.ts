import type { Paint, Truck, V } from "../mesh";
import type { Drawing, Patch } from "./profile";
import { detail, mix, move, panel } from "./profile";
import { press } from "./stamping";
import { projector } from "./fascia";

/** @param t - Powered unit. @param a - Shared cab surfaces.
 * @returns Nothing. Front fittings follow the header. Upper hardware and
 * deflectors instead attach to the horizontal perimeter of the crown. */
export function equipment(t: Truck, a: Drawing): void {
  const { p } = t,
    at = a.end(1),
    top = a.section(2);
  const z = top.front - a.bow - a.radius,
    back = top.back + a.radius,
    w = top.x - a.radius;
  for (const s of [-1, 1]) {
    mirrors(t, a, s);
    if (p.stacks === "twin" || p.stacks === (s < 0 ? "left" : "right")) exhaust(t, a, s);
  }
  if (p.visor !== "none") {
    const mat: Paint = p.visor === "paint" ? "cab" : p.visor === "smoke" ? "black" : "chrome";
    const depth = 0.118 + p.visorDepth * 0.00177;
    // Wrap the overhang down at each corner. Its trailing edge is buried
    // just inside the header, with a separate dark underside and a rolled lip.
    const lip: Patch = (u, h) =>
      move(at(u, 1.112), 0, -h * (0.089 + 0.045 * u ** 6), mix(-0.019, depth, h));
    t.add("cab.screen.visor", "SunVisor", lip(0, 0.5), [mat, "rubber"], (m) => {
      const n = detail(m, 18, 10, 4);
      panel(m, mat, [0, 1, 0], lip, -1, 1, 0, 1, n);
      panel(m, "rubber", [0, -1, 0], (u, h) => move(lip(u, h), 0, -0.022, 0), -1, 1, 0, 1, n);
      panel(m, mat, [0, 0, 1], (u, h) => move(lip(u, 1), 0, -h * 0.022, 0), -1, 1, 0, 1, n);
      for (const s of [-1, 1])
        panel(m, mat, [s, 0, 0], (u, h) => move(lip(s, u), 0, -h * 0.022, 0), 0, 1, 0, 1);
    });
  }
  for (let i = 0; i < p.roofMarkers; i++) {
    const u = p.roofMarkers === 1 ? 0 : mix(-0.9, 0.9, i / (p.roofMarkers - 1));
    const pt = move(at(u, 1.51), 0, 0, 0.012),
      width = Math.min(0.089, (w * 1.47) / p.roofMarkers);
    t.add(
      "cab.roof.marker" + String(i),
      "RoofMarker",
      pt,
      ["black", "amber"],
      (m) => {
        m.box("black", pt, [width * 1.15, 0.049, 0.065]);
        if (m.level === 0) press(m, "amber", move(pt, 0, 0, 0.032), [width, 0.035, 0.027], 2, 0.83);
        else m.box("amber", move(pt, 0, 0, 0.032), [width, 0.035, 0.027]);
      },
      1,
    );
  }
  if (p.antenna) {
    const pt: V = [-w * 0.91, a.roof, z];
    t.add(
      "cab.roof.antenna",
      "Antenna",
      pt,
      ["black", "steel"],
      (m) => {
        m.rod("black", pt, move(pt, 0, 0.068, 0), 0.026, detail(m, 12, 6, 4));
        m.rod("steel", move(pt, 0, 0.05, 0), move(pt, 0, 0.48, -0.1), 0.005, 6);
      },
      1,
    );
  }
  if (p.roofLamps) {
    const c: V = [0, a.roof + 0.064, z + 0.037];
    t.add("cab.roof.lightRail", "RoofCrossbar", c, ["gear"], (m) => {
      m.rod("gear", move(c, -0.87 * w, 0, 0), move(c, 0.87 * w, 0, 0), 0.024, 8);
      for (const s of [-1, 1])
        m.box("gear", move(c, s * 0.707 * w, -0.039, 0), [0.05, 0.083, 0.062]);
    });
    const count = w > 0.61 ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const q = move(c, w * mix(-0.62, 0.62, i / (count - 1)), 0.077, 0.058);
      t.add(
        "cab.roof.lightRail.spot" + String(i),
        "RoofLamp",
        q,
        ["black", "chrome", "head"],
        (m) => {
          projector(m, q, 0.082, "head");
        },
      );
    }
  }
  if (p.fairing !== "none") {
    const swept = p.fairing === "swept";
    const lift = 0.14 + p.fairingHeight * 0.0058;
    // Keep the front quarter of the roof free for light bars. The swept
    // version follows a cubic ease and flares toward the load box.
    const fair: Patch = (u, v) => [
      u * mix(w * 0.88, top.x * 0.984, v),
      a.roof + 0.027 + lift * (swept ? v * v * (3 - 2 * v) : v) * (1 - 0.089 * u ** 6),
      mix(z - 0.24 * (z - back), back, v),
    ];
    t.add("cab.roof.fairing", "RoofFairing", fair(0, 0.5), [a.roofPaint], (m) => {
      const n = detail(m, 10, 6, 3),
        k = detail(m, 12, 6, 2);
      panel(m, a.roofPaint, [0, 1, 0], fair, -1, 1, 0, 1, k, n);
      for (const s of [-1, 1])
        panel(
          m,
          a.roofPaint,
          [s, 0, 0],
          (v, h) => {
            const [x, y, z0] = fair(s, v);
            return [x, mix(a.roof, y, h), z0];
          },
          0,
          1,
          0,
          1,
          n,
        );
      for (const e of [0, 1])
        panel(
          m,
          a.roofPaint,
          [0, 0, e ? -1 : 1],
          (u, h) => {
            const [x, y, z0] = fair(u, e);
            return [x, mix(a.roof, y, h), z0];
          },
          -1,
          1,
          0,
          1,
          k,
        );
    });
  }
  roofHardware(t, a, w, back, z);
}

/** @param t - Cab assembly. @param a - Crown height.
 * @param w - Available roof half-width. @param back - Rear roof tangent.
 * @param front - Front roof tangent. @returns Nothing. Place accessories
 * within the available crown rather than a fixed distance from the bumper. */
function roofHardware(t: Truck, a: Drawing, w: number, back: number, front: number): void {
  const { p } = t,
    id = "cab.roof";
  const centre: V = [0, a.roof + 0.088, mix(front, back, 0.149)];
  if (p.roofGear === "rack") {
    const height = p.fairing === "none" ? 0.102 : 0.18;
    const end = p.fairing === "none" ? back : mix(front, back, 0.22);
    for (const s of [-1, 1]) {
      const x = w * 0.757 * s;
      t.add(
        id + (s < 0 ? ".railL" : ".railR"),
        "RoofRail",
        [x, a.roof + height, front],
        ["steel", "black"],
        (m) => {
          m.rod("steel", [x, a.roof + height, front], [x, a.roof + height, end], 0.023, 8);
          for (const z of [front, end])
            m.box("black", [x, a.roof + height / 2, z], [0.063, height, 0.078]);
        },
      );
    }
    for (let i = 0; i < 3; i++)
      t.box(
        id + ".rack" + String(i),
        "RoofCrossbar",
        "gear",
        [0, a.roof + height, mix(front, end, i / 2)],
        [1.68 * w, 0.053, 0.044],
      );
  } else if (p.roofGear === "horns") {
    for (const sign of p.hornPair ? [-1, 1] : [1]) {
      const at = move(centre, w * 0.66 * sign, 0, 0);
      t.add(
        id + (sign < 0 ? ".hornL" : ".hornR"),
        "AirHorn",
        at,
        ["chrome", "black", "gear"],
        (m) => {
          m.box("gear", move(at, 0, -0.039, 0), [0.049, 0.096, 0.078]);
          m.rod("chrome", move(at, 0, 0, -0.176), move(at, 0, 0, 0.084), 0.027, 10);
          // Individual flared bells have an open black throat and chrome rim.
          const section = (u: number, v: number): V => {
            const r = 0.024 + 0.059 * v ** 3;
            return move(at, r * Math.cos(u), r * Math.sin(u), 0.065 + 0.14 * v);
          };
          const n = detail(m, 18, 10, 6);
          for (let i = 0; i < n; i++) {
            const a0 = (2 * Math.PI * i) / n,
              a1 = (2 * Math.PI * (i + 1)) / n;
            panel(
              m,
              "chrome",
              [Math.cos(a0), Math.sin(a0), 0],
              section,
              a0,
              a1,
              0,
              1,
              1,
              detail(m, 5, 3, 1),
            );
          }
          m.rod("black", move(at, 0, 0, 0.19), move(at, 0, 0, 0.204), 0.075, n);
        },
      );
    }
  } else if (p.roofGear === "lightbar") {
    t.add(id + ".bar", "LightBar", centre, ["chrome", "black", "head"], (m) => {
      press(m, "black", centre, [w * 1.56, 0.124, 0.126], 2);
      m.box("head", move(centre, 0, 0, 0.063), [w * 1.44, 0.061, 0.015]);
      for (const s of [-1, 1])
        m.box("chrome", move(centre, w * 0.58 * s, -0.063, 0), [0.047, 0.062, 0.072]);
      if (m.level === 0)
        for (let j = 0; j < 13; j++)
          m.box("black", move(centre, w * (j - 6) * 0.108, 0, 0.074), [0.008, 0.067, 0.013]);
    });
  } else if (p.roofGear === "beacons") {
    for (const s of [-1, 1]) {
      const pt = move(centre, s * w * 0.69, 0, 0),
        colour = s < 0 ? "blue" : "red";
      t.add(
        id + (s < 0 ? ".beaconL" : ".beaconR"),
        "Beacon",
        pt,
        ["black", colour, "chrome"],
        (m) => {
          const n = detail(m, 16, 10, 6);
          m.rod("black", move(pt, 0, -0.092, 0), move(pt, 0, -0.04, 0), 0.101, n);
          m.rod(colour, move(pt, 0, -0.04, 0), move(pt, 0, 0.092, 0), 0.083, n);
          m.rod("chrome", move(pt, 0, 0.092, 0), move(pt, 0, 0.098, 0), 0.077, n);
        },
      );
    }
  }
}

/** @param t - Powered unit. @param a - Side mapping.
 * @param s - Transverse side. @returns Nothing. The root stays on the
 * lower A pillar when rake or door width changes. Reflective faces point
 * toward the rear of the vehicle. Cameras replace the backing and mirror. */
function mirrors(t: Truck, a: Drawing, s: number): void {
  const { p } = t;
  if (p.mirrors === "none") return;
  const camera = p.mirrors === "camera",
    split = p.mirrors === "split",
    round = p.mirrors === "round";
  const id = s < 0 ? "cab.left.mirror" : "cab.right.mirror";
  const d = camera ? 0.118 : round ? 0.199 : 0.186;
  const h = camera ? 0.074 : round ? d : Math.min(0.352, (a.header - a.belt) * 0.449);
  const base = a.side(s)(0.977, 0.105);
  const point: V = [
    s * (a.half + 0.125 + 0.00184 * p.mirrorReach),
    a.belt + (a.header - a.belt) * 0.46,
    base[2] + 0.024,
  ];
  t.add(id, "WingMirror", point, ["black", "cab"], (m) => {
    press(m, camera ? "cab" : "black", point, [d, h, 0.112], 2, round ? 0.97 : 0.424);
    if (!camera)
      press(
        m,
        "cab",
        move(point, 0, 0, 0.039),
        [0.92 * d, 0.91 * h, 0.062],
        2,
        round ? 0.97 : 0.39,
      );
  });
  t.add(id + ".arm", "MirrorArm", base, ["black"], (m) => {
    const bend: V = [point[0], base[1], point[2]];
    m.rod("black", base, bend, 0.019, detail(m, 10, 6, 4));
    m.rod("black", bend, point, 0.018, detail(m, 10, 6, 4));
  });
  if (split) {
    const high = a.side(s)(0.967, 0.857);
    t.add(id + ".brace", "MirrorArm", high, ["black"], (m) => {
      m.rod("black", high, move(point, 0, h / 2 - 0.04, 0), 0.014, detail(m, 9, 6, 4));
    });
    const convex = move(point, 0, -h / 2 - 0.071, 0);
    t.add(id + ".wide", "WingMirror", convex, ["black"], (m) => {
      press(m, "black", convex, [d, 0.119, 0.101], 2, 0.4);
    });
    t.add(id + ".wide.glass", "MirrorGlass", convex, ["mirror"], (m) => {
      press(m, "mirror", move(convex, 0, 0, -0.05), [d * 0.88, 0.096, 0.014], 2);
    });
  }
  t.add(
    id + ".glass",
    camera ? "CameraLens" : "MirrorGlass",
    move(point, 0, 0, -0.056),
    ["mirror"],
    (m) => {
      press(
        m,
        "mirror",
        move(point, 0, 0, -0.056),
        [d * 0.879, h * 0.868, 0.017],
        2,
        camera || round ? 0.97 : 0.35,
      );
    },
  );
  if (!camera)
    t.box(
      id + ".turn",
      "MirrorIndicator",
      "amber",
      move(point, 0, 0, 0.069),
      [d * 0.68, 0.02, 0.008],
      1,
    );
}

/** @param t - Primary unit. @param a - Cab drawing. @param s - Side.
 * @returns Nothing. A shielded upright at the rear corner has independent
 * clamps. The open tip is backed by a recessed dark liner. */
function exhaust(t: Truck, a: Drawing, s: number): void {
  const { d, p } = t,
    id = s < 0 ? "cab.left.stack" : "cab.right.stack";
  const x = s * (a.half + 0.099),
    z = -d.cabLength + 0.144,
    top = a.roof + 0.089 + 0.0047 * p.stackHeight;
  const base: V = [x, a.base + 0.064, z];
  t.add(id, "ExhaustStack", base, ["chrome", "void"], (m) => {
    const n = detail(m, 18, 10, 6);
    m.rod("chrome", base, [x, top, z], 0.071, n, false);
    m.rod("void", [x, top - 0.042, z], [x, top - 0.031, z], 0.067, n);
    m.rod("chrome", [x - s * 0.301, base[1], z], base, 0.066, n);
  });
  const cap = a.base + a.H * 0.62;
  t.add(
    id + ".shield",
    "HeatShield",
    base,
    ["steel", "black"],
    (m) => {
      m.rod("steel", move(base, 0, 0.06, 0), [x, cap, z], 0.092, detail(m, 18, 10, 6));
      if (m.level === 0)
        for (let i = 1; i < 9; i++) {
          const y = mix(base[1] + 0.065, cap, i / 9);
          m.rod("black", [x, y, z], [x, y + 0.012, z], 0.093, 14, false);
        }
    },
    1,
  );
  for (const [i, h] of [0.2, 0.78].entries()) {
    const y = a.base + a.H * h;
    t.add(id + ".clamp" + String(i), "PipeClamp", [x, y, z], ["gear"], (m) => {
      m.box("gear", [x - s * 0.143, y, z], [0.288, 0.056, 0.073]);
      m.rod("gear", [x, y - 0.025, z], [x, y + 0.025, z], 0.096, detail(m, 16, 8, 5));
    });
  }
}
