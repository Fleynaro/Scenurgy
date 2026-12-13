import type { Vec3 } from "@scenurgy/contracts";
import { astromechBay } from "../../shared/astromech-well";
import { add, front, across, mul, up } from "../../shared/sheet-metal";
import { block, pipe, sides, type Frame, type Put } from "./frame";
import type { Delta7Controls } from "./parameters";

/** A constant-width service trunk in the wing (or the spine). Its PLAN opening
 * is made by the airframe before this is installed. A rectangular counterbore
 * accepts the feet; the two shoulder shutters are fitted afterwards. No hole
 * is hidden by a black decal and no chassis is sectioned or scaled to fit.
 * @param p - Receiver and pigment controls. @param f - Unscaled ship drawing.
 * @param put - Register a piece with its slot and delayed fabrication. */
export function receiver(p: Delta7Controls, f: Frame, put: Put) {
  const { halfLength: l, halfWidth: w, depth } = astromechBay;
  const { floor, lip } = f;
  const at = (x: number, y: number, z: number): Vec3 => add(lip, [x, y, z]);
  const coating = p.inverse !== p.central ? "ivory" : "accent";
  block(put, "well", "socket", "keel", "graphite", add(floor, [0, -0.018, 0]), [
    2 * w,
    0.036,
    2 * l,
  ]);
  // The nominal wing is only 20 cm thick. Extend a real service blister
  // below it: the 36 mm sole plate and four liners enclose the full depth.
  for (const d of sides) {
    const id = d < 0 ? "port" : "starboard",
      key = id + ".wall";
    block(put, key, "wall", "well", "cast", at(d * (w + 0.014), -depth / 2 - 0.018, 0), [
      0.028,
      depth + 0.036,
      2 * l + 0.056,
    ]);
    block(
      put,
      id + ".bulkhead",
      "brace",
      "well",
      "cast",
      at(0, -depth / 2 - 0.018, d * (l + 0.014)),
      [2 * w, depth + 0.036, 0.028],
    );
    // Enclose the full 87 cm foot span up to the sole. The tapered
    // extension below the sole is entirely cosmetic. Forward reach grows
    // on the inboard side only, respecting the narrowest swept leading edge.
    const top = p.central ? -0.442 : -0.098,
      base = -depth - 0.041;
    const skirt = id + ".skirt";
    put(skirt, "blister", key, at(d * (w + 0.04), -0.48, 0), coating, (m) => {
      // Rings round the plan-view corners. The middle station is wide
      // enough to admit the square liner; the two outer stations contract.
      const rim = (index: number) => {
        const half = index === 0 ? (p.central ? 0.571 : 0.555) : index === 1 ? 0.488 : 0.479;
        const y = index === 0 ? top : index === 1 ? -0.59 : base;
        const front = index === 0 ? 0.935 : index === 1 ? 0.568 : 0.394;
        const back = index === 0 ? 0.45 : index === 1 ? 0.405 : 0.369;
        const tip = index === 0 ? (d < 0 ? 0.51 : 0.72) : index === 1 ? 0.426 : 0.352;
        return [
          at(0, y, -back),
          at(d * 0.404, y, -back),
          at(d * half, y, -0.34),
          at(d * half, y, 0.342),
          at(d * 0.429, y, tip),
          at(d * 0.21, y, front),
          at(0, y, front),
        ];
      };
      const start = rim(0),
        step = rim(1),
        end = rim(2),
        centre = at(0, base, 0);
      for (let i = 0; i < 6; i++) {
        const x = start[i],
          v = start[i + 1],
          a = step[i],
          b = step[i + 1],
          u = end[i],
          w2 = end[i + 1];
        if (!x || !v || !a || !b || !u || !w2) throw new Error("Mismatched service trunk rings");
        const out: Vec3 = [x[0] + v[0] - 2 * lip[0], 0, x[2] + v[2] - 2 * lip[2]];
        m.sheet(out, x, v, b, a);
        m.sheet(out, a, b, w2, u);
        m.sheet([0, -1, 0], centre, u, w2);
      }
    });
    block(
      put,
      id + ".access",
      "skin",
      skirt,
      "cast",
      at(d * 0.233, base - 0.006, 0.006),
      [0.422, 0.014, 0.621],
      1,
    );
    for (let i = 0; i < 5; i++)
      block(
        put,
        id + ".slot" + String(i),
        "vent",
        skirt,
        "graphite",
        at(d * 0.24, base - 0.014, -0.169 + i * 0.047),
        [0.248, 0.008, 0.023],
        1,
      );
    block(put, id + ".seal", "gasket", key, "graphite", at(d * (w + 0.024), 0.012, 0), [
      0.046,
      0.024,
      2 * l,
    ]);
    // The standard wing counterbores the lip by 64 mm. Return the edge
    // to deck level even when both cover halves have been withdrawn.
    if (!p.central && !p.retainer) {
      block(put, id + ".reveal", "rim", key, "cast", at(d * (w + 0.012), 0.032, 0), [
        0.024,
        0.064,
        2 * l + 0.048,
      ]);
      block(put, id + ".return", "rim", key, "cast", at(0, 0.032, d * (l + 0.012)), [
        2 * w,
        0.064,
        0.024,
      ]);
    }
    // A split lid reduces the clearance to a 554 mm neck only *above*
    // the widest shoulder. The swept bearing is free even at extreme yaw.
    if (p.retainer) {
      const hub = at(0, 0.096, 0);
      put(key + ".collar", "ledge", key, at(d * 0.375, 0.096, 0), coating, (m) => {
        // Split at rectangle corners rather than stretching a radial sample
        // across one. The actual tangent (not just the polygon's radius)
        // must clear every head at every LOD, including yawed lens covers.
        const theta = Math.atan2(l, w),
          segments = m.n(6, 4, 3);
        const point = (angle: number, height: number, radius?: number): Vec3 => {
          const c = d * Math.cos(angle),
            s = Math.sin(angle),
            r = radius ?? Math.min(w / Math.abs(c), l / Math.abs(s));
          return at(c * r, height, s * r);
        };
        for (const [start, end] of [
          [-Math.PI / 2, -theta],
          [-theta, theta],
          [theta, Math.PI / 2],
        ] as const) {
          for (let i = 0; i < segments; i++) {
            const a = start + ((end - start) * i) / segments,
              b = start + ((end - start) * (i + 1)) / segments;
            const ia = point(a, 0.096, 0.277),
              ib = point(b, 0.096, 0.277);
            m.sheet(up, ia, ib, point(b, 0.096), point(a, 0.096));
            m.sheet(
              [-d * Math.cos(a), 0, -Math.sin(a)],
              ia,
              ib,
              point(b, 0.074, 0.277),
              point(a, 0.074, 0.277),
            );
            m.sheet(
              mul(up, -1),
              point(a, 0.074, 0.277),
              point(b, 0.074, 0.277),
              point(b, 0.074),
              point(a, 0.074),
            );
          }
        }
        m.box(at(d * (w + 0.024), 0.059, 0), [0.05, 0.074, 2 * l]);
        m.box(at((d * w) / 2, 0.048, d * (l + 0.028)), [w, 0.096, 0.056]);
        m.box(at((d * w) / 2, 0.048, -d * (l + 0.028)), [w, 0.096, 0.056]);
      });
      put(
        key + ".bezel",
        "gasket",
        key + ".collar",
        hub,
        "graphite",
        (m) => {
          m.ring(
            add(hub, [0, 0.002, 0]),
            front,
            across,
            0.299,
            0.277,
            m.n(22, 14, 9),
            d < 0 ? Math.PI : 0,
            Math.PI,
          );
        },
        1,
      );
      for (const sign of sides)
        pipe(
          put,
          key + ".bolt" + String(sign + 1),
          "fixture",
          key + ".collar",
          "steel",
          at(d * 0.359, 0.094, sign * 0.212),
          at(d * 0.359, 0.108, sign * 0.212),
          0.029,
          1,
        );
    }
  }
}
