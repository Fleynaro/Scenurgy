import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mul, sub, tau, up } from "../../shared/sheet-metal";
import type { TriControls as P } from "./parameters";
import { fin, hoop, origin, oval, side, sides, spire, type Put, type Sample } from "./drawing";

/** @param p - Edited shell. @param put - Part recorder. @param n - Camera
 * and device dependent sampling. The middle of the side view shows three
 * nested circles: dark sphere, rotating silver rim, outer support saddle.
 * Keep the structural shell still: only the raised gyro with its clips spins. */
export function brain(p: P, put: Put, n: Sample) {
  const r = p.globe * 0.805;
  put("core", "core", undefined, origin, "iron", (s) =>
    { oval(
      s,
      origin,
      mul(across, r),
      mul(up, r),
      mul(front, r),
      n(s, 32, 20, 12, 4),
      n(s, 16, 10, 6, 2),
    ); },
  );
  // Fixed meridians wrap the pressure shell, with the rim large enough
  // to clear the largest globe. A broad strip makes the gyro legible in
  // profile even at a distance; at Near the two rails frame its seam.
  for (const sign of sides) {
    const id = side(sign),
      axis = mul(across, sign);
    const x = sign * r * 0.29;
    put(
      id + ".belt",
      "collar",
      "core",
      [x, 0, 0],
      "trim",
      (s) => { hoop(s, [x, 0, 0], up, front, r * 0.997, 5, 3.2, n(s, 32, 20, 12, 4)); },
      1,
    );
    put(id + ".hub", "boss", "core", mul(axis, r * 0.95), "joint", (s) =>
      { s.tube(
        mul(axis, r * 0.76),
        mul(axis, r * 1.066),
        0.53 * p.hub,
        0.395 * p.hub,
        n(s, 24, 16, 10),
      ); },
    );
    put(id + ".rim", "collar", id + ".hub", mul(axis, r * 1.045), "trim", (s) =>
      { hoop(s, mul(axis, r * 1.054), up, front, 0.41 * p.hub, 0.07 * p.hub, 4, n(s, 28, 16, 10)); },
    );
    put(
      id + ".plug",
      "boss",
      id + ".hub",
      mul(axis, r * 1.08),
      "copper",
      (s) =>
        { s.tube(
          mul(axis, r * 1.044),
          mul(axis, r * 1.105),
          0.28 * p.hub,
          0.223 * p.hub,
          n(s, 20, 12, 8),
        ); },
      1,
    );
    put(
      id + ".button",
      "boss",
      id + ".plug",
      mul(axis, r * 1.12),
      "rim",
      (s) =>
        { s.tube(
          mul(axis, r * 1.099),
          mul(axis, r * 1.14),
          0.125 * p.hub,
          0.11 * p.hub,
          n(s, 14, 9, 6),
        ); },
      0,
    );
  }
  // The rotor revolves around the centreline, inside the fixed arch.
  // Two oblique strips emphasise its angle without implying a window.
  put("gyro", "hoop", "core", origin, "rim", (s) =>
    { hoop(s, origin, across, up, r + 6, 8, p.braces * 0.104, n(s, 36, 20, 12, 4)); },
  );
  for (const sign of sides) {
    const c: Vec3 = [0, 0, sign * p.braces * 0.072];
    put(
      "gyro." + side(sign),
      "cut",
      "gyro",
      c,
      "joint",
      (s) => { hoop(s, c, across, up, r + 6.6, 2.2, 1.4, n(s, 36, 20, 12, 4)); },
      1,
    );
  }
  // A single registration tab makes a turn legible on the otherwise
  // axisymmetric rim. Keep it at distance, even when the studs drop out.
  const tab: Vec3 = [0.8, 0.6, 0],
    tabEdge: Vec3 = [-0.6, 0.8, 0];
  const index = (h: number, x: number) => add(mul(tab, r + h), mul(tabEdge, x));
  put("gyro.tab", "stud", "gyro", index(5, 0), "copper", (s) =>
    { fin(s, [index(-3, -8), index(9, -7), index(9, 7), index(-3, 8)], mul(front, p.braces * 0.119)); },
  );
  for (let i = 0; i < 9; i++) {
    const angle = (i * tau) / 9,
      radial: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
    put(
      "gyro.clip" + String(i),
      "stud",
      "gyro",
      mul(radial, r + 6),
      "copper",
      (s) => { s.tube(mul(radial, r + 4), mul(radial, r + 8), 4.3, 3.3, 8); },
      0,
    );
  }
  put("gimbal", "hoop", "core", origin, "trim", (s) =>
    { hoop(s, origin, up, front, 105, 10, 0.142 * p.braces, n(s, 36, 20, 12, 4)); },
  );
  for (const sign of sides) {
    const c: Vec3 = [sign * p.braces * 0.142, 0, 0];
    put(
      "gimbal." + side(sign),
      "collar",
      "gimbal",
      c,
      "iron",
      (s) => { hoop(s, c, up, front, 104, 3, 1.6, n(s, 36, 20, 12, 4)); },
      1,
    );
  }
  // The through spindle carries the face on the +Z side and the drive
  // bank aft. Its diameter is independent of the pilotless spherical shell.
  put("axis", "axle", "core", [0, 0, -5], "joint", (s) =>
    { s.tube([0, 0, -173], [0, 0, 130], 25, 22, n(s, 20, 12, 8)); },
  );
  put("stem", "collar", "axis", [0, 0, 122], "trim", (s) =>
    { s.tube([0, 0, 104], [0, 0, 132], 31, 36, n(s, 24, 14, 8)); },
  );
  put("brow", "fairing", "stem", [0, 0, 155], "iron", (s) =>
    { s.tube([0, 0, 129], [0, 0, 193], 35, 12, n(s, 28, 16, 10)); },
  );
  put("mask", "collar", "brow", [0, 0, 133], "rim", (s) =>
    { s.tube([0, 0, 125], [0, 0, 140], 39, 38, n(s, 28, 16, 10)); },
  );
  for (const sign of sides) {
    // An inclined teardrop on each cheek follows the change of nose
    // radius. The third axis is the face normal, not the camera vector.
    const a = 0.57,
      b = Math.sqrt(1 - a * a),
      slope = Math.atan(23 / 64);
    const radial: Vec3 = [sign * b, a, 0],
      tangent: Vec3 = [-sign * a, b, 0],
      edge = add(mul(radial, Math.cos(slope)), mul(front, Math.sin(slope))),
      along = sub(mul(front, Math.cos(slope)), mul(radial, Math.sin(slope)));
    const c = add(mul(radial, 24), [0, 0, 161]),
      id = "mask." + side(sign);
    put(id, "socket", "brow", c, "joint", (s) =>
      { oval(
        s,
        c,
        mul(tangent, 0.112 * p.eyes),
        mul(edge, 5.1),
        mul(along, 27),
        n(s, 12, 8, 6),
        n(s, 8, 5, 4),
      ); },
    );
    const lens = add(c, mul(edge, 3.25));
    put(id + ".eye", "lens", id, lens, "eye", (s) =>
      { oval(
        s,
        lens,
        mul(tangent, 0.069 * p.eyes),
        mul(edge, 3.4),
        mul(along, 24),
        n(s, 14, 9, 6),
        n(s, 8, 6, 4),
      ); },
    );
    const dot = add(add(lens, mul(edge, 3)), mul(along, 5));
    put(
      id + ".glint",
      "lens",
      id + ".eye",
      dot,
      "star",
      (s) => { oval(s, dot, mul(tangent, 2.3), mul(edge, 1.4), mul(along, 7), 10, 5); },
      1,
    );
    put(
      id + ".cheek",
      "tube",
      "brow",
      add(mul(radial, 25), [0, -15, 151]),
      "trim",
      (s) => { s.tube([sign * 31, -13, 136], [sign * 11, -6, 195], 4, 2.8, 8); },
      1,
    );
  }
  spire(put, "nose", "brow", [0, 0, 183], 370, 8.4);
}
