import type { Paint, Truck, V } from "../mesh";
import type { Drawing, Patch } from "./profile";
import { detail, mix, move, panel } from "./profile";
import { bands } from "./shell";
import { press } from "./stamping";

/** @param t - Unit with steering axles. @param a - Cab drawing.
 * @returns Front stock for both the apron and lights. The bumper starts
 * above grade and remains below the lamp pockets at every ride height.
 * Half-width includes the steering tyres when the cab itself is narrower. */
export function stock({ d, p }: Truck, a: Drawing) {
  const half = Math.max(a.half, d.width / 2);
  const low = Math.min(d.clearance, d.deck - 0.52);
  const bumperHeight = Math.min(0.37, 0.385 * (d.deck - low));
  const chin = low + bumperHeight;
  // Fraction of the face devoted to the radiator. A full-width cab has
  // more lateral room than a long hood, both must keep clear of the lamps.
  const grille = Math.min(half * 0.64, a.noseX * 0.92) * (0.62 + p.grilleWidth * 0.0038);
  const overhang = 0.116 + 0.00135 * p.bumperDepth;
  const front = d.axles[0];
  if (!front) throw Error("Missing steering axle");
  const cheek = front.z + d.radius + 0.076;
  const corner = p.cabStyle === "vintage" ? 0.97 : 0.36 + p.cornerRadius * 0.0038;
  return { half, low, chin, bumperHeight, grille, overhang, cheek, corner };
}

/** Common front stock. All values refer to the same unscaled unit. */
export type Stock = ReturnType<typeof stock>;

/** @param t - Primary unit. @param a - Shared cab datums.
 * @param b - Width and bumper stations. @returns Nothing. A tapered lid
 * meets the curved firewall at the cowl and rolls down into two cheeks.
 * The fourth and twelfth powers keep the middle broad while concentrating
 * the shoulder highlight close to the outer edge of the sheet. */
export function nose(t: Truck, a: Drawing, b: Stock): void {
  const { d, p } = t,
    id = "cab.hood";
  // Vertical stock terminates ahead of the first tyre by 76 mm. Rounding
  // its front view keeps the side lamps seated even at minimum overhang.
  const height = a.base - b.chin;
  const face: V = [0, b.chin + height / 2, b.cheek / 2];
  t.add("cab.apron", "FrontApron", face, [a.lower], (m) => {
    press(m, a.lower, face, [2 * b.half, height, -b.cheek], 2, b.corner);
  });
  for (const s of [-1, 1]) wings(t, a, b, s);
  if (!d.hood) return;
  const crown = Math.min(0.17, 0.28 * (a.noseY - a.base)) * (0.5 + p.hoodCrown * 0.015);
  const lid: Patch = (u, v) => {
    const w = mix(a.half - a.radius, a.noseX, v);
    const y =
      mix(a.belt - 0.022, a.noseY, v * (0.62 + 0.38 * v)) -
      crown * (0.34 * u ** 4 + 0.66 * u ** 12);
    // Pull the rear edge under the firewall by 18 mm, avoiding a crack
    // under a strongly bowed windscreen. The lip turns back at the nose.
    const z = mix(-d.hood - a.bow * u * u - 0.018, -0.048 * u ** 4, v);
    return [u * w, y, z];
  };
  const graphics = bands(t),
    cuts = [-1, ...graphics.flat(), 1];
  t.add(id, "Bonnet", lid(0, 0.5), graphics.length ? ["cab", "accent"] : ["cab"], (m) => {
    const n = detail(m, 7, 4, 2);
    for (let i = 1; i < cuts.length; i++) {
      const l = cuts[i - 1],
        r = cuts[i];
      if (l === undefined || r === undefined) continue;
      const paint = i % 2 === 0 ? "accent" : "cab";
      panel(m, paint, [0, 1, 0], lid, l, r, 0, 1, Math.ceil((r - l) * detail(m, 14, 8, 4)), n);
    }
    // The side and nose faces terminate on the same lid equations. The
    // lower edges sit on the chassis rather than projecting into a tyre.
    for (const s of [-1, 1]) {
      panel(
        m,
        "cab",
        [s, 0, 0],
        (v, h) => {
          const [x, y, z] = lid(s, v);
          return [x, mix(a.base, y, h), z];
        },
        0,
        1,
        0,
        1,
        n,
      );
    }
    panel(
      m,
      "cab",
      [0, 0, 1],
      (u, h) => {
        const [x, y, z] = lid(u, 1);
        return [x, mix(a.base, y, h), z];
      },
      -1,
      1,
      0,
      1,
      detail(m, 28, 16, 8),
    );
  });
  for (const s of [-1, 1]) {
    // A narrow hood leaves two shoulders above the steerable wings. The
    // deck extension plugs the space between each cheek and the cab sill.
    const side = id + (s < 0 ? ".left" : ".right");
    // Fair the shoulder down towards the lamp. The inner seam overlaps
    // the bonnet by 40 mm, even on a wide chassis with a narrow cab.
    // This surface sweeps the available span rather than placing a fixed
    // rectangular rail which can be separated from a tapered hood.
    const w = Math.min(a.noseX, a.half - a.radius) - 0.04;
    const rise = Math.min(0.294, 0.56 * (a.noseY - a.base));
    const rear = -d.hood - a.radius - a.bow;
    const shoulder: Patch = (u, v) => {
      const x = mix(w, b.half, u);
      const y =
        a.base +
        rise *
          (0.78 + 0.23 * Math.sin(v * Math.PI) - 0.57 * v ** 5) *
          (1 - 0.23 * u ** 3 - 0.43 * u ** 9);
      return [s * x, y, mix(rear, -0.008, v)];
    };
    t.add(side, "Fender", shoulder(0.56, 0.52), ["cab"], (m) => {
      const n = detail(m, 10, 5, 2),
        k = detail(m, 8, 5, 3);
      panel(m, "cab", [0, 1, 0], shoulder, 0, 1, 0, 1, k, n);
      const wall = (point: V, h: number): V => [
        point[0],
        mix(a.base - 0.038, point[1], h),
        point[2],
      ];
      panel(m, "cab", [s, 0, 0], (v, h) => wall(shoulder(1, v), h), 0, 1, 0, 1, n);
      for (const e of [0, 1]) {
        panel(m, "cab", [0, 0, e === 1 ? 1 : -1], (u, h) => wall(shoulder(u, e), h), 0, 1, 0, 1, k);
      }
    });
    // Cowl line and bonnet latch share the actual side wall. Glossy metal
    // on the broad engine bay gives the long-nose profile a scale cue.
    const latch = lid(s, 0.125);
    const height = Math.min(0.131, (latch[1] - a.base) * 0.26);
    if (latch[1] - height > a.base + rise + 0.035) {
      const pt = move(latch, s * 0.008, -height * 0.73, 0);
      t.add(
        side + ".lock",
        "BonnetLatch",
        pt,
        ["steel", "black"],
        (m) => {
          m.box("black", pt, [0.025, height, 0.055]);
          m.box("steel", move(pt, s * 0.015, 0, 0), [0.018, height * 0.73, 0.031]);
        },
        1,
      );
    }
    if (p.hoodDetail === "louvres") {
      const loc = lid(s * 0.59, 0.47);
      t.add(
        side + ".vent",
        "HoodVent",
        loc,
        ["void"],
        (m) => {
          panel(
            m,
            "void",
            [0, 1, 0],
            (u, v) => move(lid(s * u, v), 0, 0.006, 0),
            0.46,
            0.745,
            0.26,
            0.68,
            4,
            5,
          );
        },
        1,
      );
      for (let i = 0; i < 6; i++) {
        const v = 0.29 + i * 0.068;
        t.add(
          side + ".vent.slat" + String(i),
          "VentLouvre",
          lid(s * 0.57, v),
          ["gear"],
          (m) => {
            panel(
              m,
              "gear",
              [0, 1, 0],
              (u, h) => move(lid(s * u, h), 0, 0.014, 0),
              0.45,
              0.75,
              v,
              v + 0.027,
              4,
            );
          },
          0,
        );
      }
    }
  }
  if (p.hoodDetail === "ridge" || p.hoodDetail === "intake") {
    const intake = p.hoodDetail === "intake",
      name = id + ".centre";
    const bulge: Patch = (u, v) => {
      const h = intake ? 0.089 * v : 0.051 * Math.sin(Math.PI * v);
      return move(
        lid(u * (intake ? 0.245 : 0.136), mix(0.13, 0.8, v)),
        0,
        0.004 + h * (1 - 0.7 * u ** 4),
        0,
      );
    };
    t.add(name, intake ? "HoodScoop" : "HoodBulge", bulge(0, 0.6), ["cab"], (m) => {
      panel(m, "cab", [0, 1, 0], bulge, -1, 1, 0, 1, detail(m, 12, 6, 2), detail(m, 10, 5, 2));
      for (const s of [-1, 1])
        panel(
          m,
          "cab",
          [s, 0, 0],
          (v, h) => {
            const q = bulge(s, v);
            return move(q, 0, -0.035 * (1 - h), 0);
          },
          0,
          1,
          0,
          1,
          detail(m, 10, 5, 2),
        );
    });
    if (intake)
      t.add(name + ".mouth", "AirIntake", bulge(0, 1), ["void"], (m) => {
        panel(
          m,
          "void",
          [0, 0, 1],
          (u, h) => move(bulge(u, 1), 0, -(0.09 - 0.062 * u ** 4) * (1 - h), 0),
          -1,
          1,
          0,
          1,
          detail(m, 12, 6, 2),
        );
      });
  }
}

/** @param t - Assembly. @param a - Shared cab profile.
 * @param b - Stock extending to both tyres. @param s - Transverse sign.
 * @returns Nothing. Trace the exact upper half of every steering tyre.
 * The frame leaves 160 mm above the tread, making room for a 38 mm
 * air gap, the 32 mm rolled lip and 90 mm or more of sheet above it. */
function wings(t: Truck, a: Drawing, b: Stock, s: number): void {
  const { d, p } = t,
    r = d.radius,
    outer = b.half;
  const start = d.width / 2 - p.trackInset / 1000 - d.tyreWidth - 0.023;
  const id = s < 0 ? "cab.left" : "cab.right";
  const finish: Paint = (
    { black: "plastic", painted: "cab", metal: "steel", contrast: "accent" } as const
  )[p.mudguardFinish];
  const steer = d.axles.filter((ax) => ax.steer);
  let previous = b.cheek;
  // Inter-axle gaps, then the opening behind the last tyre, are candidates
  // for a running board. Use only genuinely free length under the doors.
  let access: [number, number] | undefined;
  for (const [i, ax] of steer.entries()) {
    const key = id + ".wing" + String(i),
      z = ax.z;
    const arc = (u: number, radius: number, x: number): V => [
      s * x,
      r + radius * Math.sin(Math.PI * u),
      z + radius * Math.cos(Math.PI * u),
    ];
    t.add(key, "Fender", arc(0.5, r + 0.07, outer), [a.lower], (m) => {
      const n = detail(m, 26, 14, 8);
      panel(
        m,
        a.lower,
        [s, 0, 0],
        (u, v) => {
          const [x, y, w] = arc(u, r + 0.07, outer);
          return [x, mix(y, a.base, v), w];
        },
        0,
        1,
        0,
        1,
        n,
      );
      m.box(
        a.lower,
        [(s * (start + outer)) / 2, a.base - 0.032, z],
        [outer - start, 0.06, 2 * r + 0.14],
      );
    });
    t.add(key + ".lip", "ArchTrim", arc(0.5, r + 0.056, outer), [finish, "rubber"], (m) => {
      const n = detail(m, 26, 14, 8);
      panel(
        m,
        finish,
        [s, 0, 0],
        (u, v) => arc(u, r + 0.038 + 0.032 * v, outer + 0.016),
        0,
        1,
        0,
        1,
        n,
      );
      for (let j = 0; j < n; j++) {
        const u = j / n,
          v = (j + 1) / n,
          angle = (Math.PI * (u + v)) / 2;
        const normal: V = [0, Math.sin(angle), Math.cos(angle)];
        m.face(
          finish,
          normal,
          arc(u, r + 0.07, outer),
          arc(v, r + 0.07, outer),
          arc(v, r + 0.07, outer + 0.016),
          arc(u, r + 0.07, outer + 0.016),
        );
        m.face(
          "rubber",
          [0, -normal[1], -normal[2]],
          arc(u, r + 0.038, start),
          arc(v, r + 0.038, start),
          arc(v, r + 0.038, outer + 0.016),
          arc(u, r + 0.038, outer + 0.016),
        );
      }
    });
    const front = z + r + 0.07;
    if (previous - front > 0.016) {
      const w = previous - front;
      t.box(
        key + ".web",
        "WheelWell",
        a.lower,
        [(s * (start + outer)) / 2, (r + a.base) / 2, front + w / 2],
        [outer - start, a.base - r, w],
      );
      if (w > 0.36) access = [front, previous];
    }
    previous = z - r - 0.07;
  }
  // The next driven wheel may sit underneath a particularly long cab.
  // Reserve its front tangent before assigning the steps or their brackets.
  const next = d.axles[steer.length];
  const back = Math.max(-d.cabLength, next ? next.z + r + 0.09 : -d.cabLength);
  if (previous - back > 0.22) access = [back, previous];
  // Box the available run behind the arch. A recessed return behind the
  // treads prevents a clear sightline through the engine bay. An inboard
  // bridge supports the steps even when cab stock is narrower than track.
  if (previous - back > 0.055) {
    const length = previous - back;
    const outerEdge = outer - Math.min(0.159, 0.42 * (outer - start));
    const innerEdge = Math.min(start, a.half - 0.081, outerEdge - 0.072);
    const station = (back + previous) / 2;
    const middle: V = [(s * (innerEdge + outerEdge)) / 2, (b.low + a.base) / 2, station];
    t.add(id + ".well", "StepWell", middle, [a.lower, "gunmetal"], (m) => {
      m.box("gunmetal", middle, [outerEdge - innerEdge, a.base - b.low, length]);
      m.box(
        a.lower,
        [(s * (innerEdge + outer)) / 2, a.base - 0.061, station],
        [outer - innerEdge, 0.12, length],
      );
      for (const dir of [-1, 1])
        m.box(
          a.lower,
          [s * (outer - 0.089), (b.low + a.base) / 2, station + (dir * (length - 0.024)) / 2],
          [0.171, a.base - b.low, 0.023],
        );
    });
  }
  if (!p.cabSteps) return;
  // When tyres occupy the entire door sill, make a recessed upper tread
  // above the wheel. Its height remains above the crown of the arch lip.
  const [lo, hi] = access ?? [-d.hood - a.length * 0.77, -d.hood - a.length * 0.25];
  const len = Math.min(0.92, hi - lo - 0.046),
    z = (lo + hi) / 2;
  const count = access ? Math.max(1, Math.round((a.base - b.low) / 0.315)) : 1;
  const pitch = access ? (a.base - b.low) / count : 0.055;
  for (let i = 0; i < count; i++) {
    const key = id + ".step" + String(i),
      y = a.base - (i + 1) * pitch + 0.027;
    const centre: V = [s * (outer - 0.079), y, z];
    t.add(
      key,
      "CabStep",
      centre,
      ["gear", "steel", "rubber"],
      (m) => {
        m.box("gear", centre, [0.255, 0.05, len]);
        for (const q of [-1, 1])
          m.box("steel", move(centre, -s * 0.091, pitch / 2, q * len * 0.39), [
            0.054,
            pitch,
            0.045,
          ]);
        if (m.level === 0)
          for (let j = 0; j < 7; j++)
            m.box("rubber", move(centre, s * 0.018, 0.026, (len * (j - 3)) / 8), [
              0.194,
              0.009,
              len * 0.031,
            ]);
      },
      1,
    );
  }
}
