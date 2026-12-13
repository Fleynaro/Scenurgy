import { across, front, mul, up, tau } from "../../shared/sheet-metal";
import type { Vec3 } from "@scenurgy/contracts";
import { sides, type Put } from "./drawing";
import type { AcclamatorControls as P } from "./parameters";

/** @param p - Engine spacing and scale. @returns Paired outlets mounted
 * under the trailing shoulder on either side of the central tail. Each
 * barrel intersects the wing at its root. Its aft rim faces -Z. */
export function mounts(p: P) {
  return sides.flatMap((side) => {
    const key = side < 0 ? "port" : "starboard";
    const main = {
      id: key + ".drive",
      x: side * p.engineSpace,
      y: -34,
      z: -293,
      r: (26 * p.engineScale) / 100,
    };
    const small = { id: key + ".aux", x: side * (p.engineSpace + 44), y: -17, z: -250, r: 10.7 };
    return p.auxiliaries ? [main, small] : [main];
  });
}
/** @param p - Bounded controls. @param put - Construction sink.
 * The shroud, dark return, emitter, hub and vanes are real concentric
 * surfaces. A clear sight line down a spoke gap terminates on a lens. */
export function drives(p: P, put: Put) {
  for (const { id, x, y, z, r } of mounts(p)) {
    const at = (offset: number): Vec3 => [x, y, z + r * offset];
    const length = -169 - z;
    const end: Vec3 = [x, y, -169];
    put(id, "engine", "body", [x, y, (z - 169) / 2], "nickel", (s) => {
      const count = s.n(32, 18, 10);
      s.tube(at(0.21), end, r * 0.94, r * 1.04, count, false);
      s.ring(end, across, up, 1.04 * r, 0, count);
      // Seal the interior end flush with the face of the engine.
      s.tube(at(0), at(0.21), r * 0.93, r * 0.94, count, false);
    });
    for (let i = 0; i < p.shroudBands; i++) {
      const a = 0.26 + ((length / r - 0.78) * i) / p.shroudBands;
      put(
        id + ".rib" + String(i),
        "collar",
        id,
        at(a + 0.045),
        i % 2 ? "rim" : "plate",
        (s) => {
          const n = s.n(32, 18, 10);
          s.tube(at(a), at(a + 0.15), r * 1.015, r * 1.015, n, false);
          s.ring(at(a), across, mul(up, -1), r * 1.015, 0.91 * r, n);
          s.ring(at(a + 0.15), across, up, r * 1.015, 0.91 * r, n);
        },
        i === 0 ? 2 : i % 2 === 0 ? 1 : 0,
      );
    }
    put(id + ".rim", "lip", id, at(0), "rim", (s) => {
      s.ring(at(0), across, mul(up, -1), r * 0.93, r * 0.82, s.n(32, 18, 10));
    });
    put(id + ".nozzle", "nozzle", id, at(0.09), "graphite", (s) => {
      const n = s.n(32, 18, 10);
      const v = (i: number, t: number, d: number): Vec3 => [
        x + Math.cos((tau * i) / n) * r * d,
        y + Math.sin((tau * i) / n) * r * d,
        z + r * t,
      ];
      for (let i = 0; i < n; i++)
        s.sheet(
          mul(front, -1),
          v(i, 0, 0.82),
          v(i + 1, 0, 0.82),
          v(i + 1, 0.15, 0.73),
          v(i, 0.15, 0.73),
        );
    });
    put(id + ".lens", "emitter", id + ".nozzle", at(0.15), "glow", (s) => {
      s.ring(at(0.15), across, mul(up, -1), r * 0.73, 0, s.n(32, 18, 10));
    });
    put(id + ".hub", "boss", id, at(0.055), "nickel", (s) => {
      const n = s.n(24, 14, 8);
      s.tube(at(-0.06), at(0.15), r * 0.34, r * 0.44, n, false);
      s.ring(at(-0.06), across, mul(up, -1), r * 0.34, r * 0.145, n);
    });
    for (let i = 0; i < p.vanes; i++) {
      const angle = (i * tau) / p.vanes;
      const point = (t: number, d: number): Vec3 => [
        x + r * d * Math.cos(t),
        y + r * d * Math.sin(t),
        z + r * 0.044,
      ];
      put(
        id + ".web" + String(i),
        "spoke",
        id,
        point(angle, 0.57),
        "graphite",
        (s) => {
          s.sheet(
            mul(front, -1),
            point(angle - 0.082, 0.34),
            point(angle + 0.082, 0.34),
            point(angle + 0.06, 0.82),
            point(angle - 0.06, 0.82),
          );
        },
        1,
      );
    }
  }
}
