import type { Bus, V } from "../mesh";
import type { End } from "./profile";
import { detail, mix, pad } from "./profile";

/** @param b - Powered unit. @param a - Front chart.
 * @returns Wing and lid clearances at the radiator. Both lamp pockets
 * must fit below this line. The nose tapers only ahead of the steer axle.
 * The top follows the arch crown with a 65 mm shoulder, even on low floors. */
export function bonnet(b: Bus, a: End) {
  const { p, d } = b,
    id = a.id + ".hood";
  const arch = d.radius + d.arch;
  const centre = -a.hood / 2;
  // The lid meets the firewall below the sill. A shallow bulge may peak
  // farther forward. A fraction of the available lift is spent on slope.
  const high = a.sill - 0.035,
    wing = Math.max(arch + 0.065, d.clearance + 0.5, high * 0.72);
  const nose = high - (high - wing) * (0.06 + p.hoodSlope * 0.007);
  const span = a.half * (0.43 + p.hoodWidth * 0.0024);
  const crown = 0.014 + p.hoodCrown * 0.00072;
  /** @param z - Longitudinal station (m). @param u - Fraction across the lid.
   * @returns A raised centre with steep rolled edges. The last eighth-power
   * term keeps the middle broad while lowering the seams to wing level. */
  function lid(z: number, u: number): V {
    const t = Math.max(0, 1 + z / a.hood),
      h = mix(high, nose, t * t);
    const lift = crown * (0.34 + 0.66 * Math.sin(t * Math.PI));
    return [u * span * (1 - 0.095 * t * t), h + lift - (lift + 0.025) * u ** 8, z];
  }
  /** @param z - Longitudinal station (m). @param s - Side sign.
   * @param t - Fraction from the lid seam to the outside.
   * @returns Contoured wing, rising directly over the tyre centreline. */
  function shoulder(z: number, s: number, t: number): V {
    const [x, y] = lid(z, s);
    const edge = wing + 0.06 * Math.max(0, 1 - ((z - centre) / -centre) ** 2);
    return [mix(x, s * a.half, t), mix(y, edge, t) + 0.045 * Math.sin(Math.PI * t), z];
  }
  // Pull the central cowl into the curved firewall. The outer edge extends
  // to the side station itself, so even a deep round corner meets the wing.
  const rear = -a.hood - a.bow - 0.018;
  b.add(id, "Bonnet", lid(centre, 0), ["body"], (m) => {
    const n = detail(m, 16, 8, 4),
      k = detail(m, 10, 5, 2);
    for (let i = 0; i < n; i++) {
      const u = (2 * i) / n - 1,
        v = (2 * (i + 1)) / n - 1;
      for (let j = 0; j < k; j++) {
        const z = (rear * j) / k,
          w = (rear * (j + 1)) / k;
        m.face("body", [0, 1, 0], lid(z, u), lid(z, v), lid(w, v), lid(w, u));
      }
      const q = lid(0, u),
        r = lid(0, v);
      m.face("body", a.out, q, r, [r[0], d.clearance, 0], [q[0], d.clearance, 0]);
    }
  });
  b.proxy(id, [0, (nose + d.clearance) / 2, centre], [span * 1.8, nose - d.clearance, a.hood]);
  for (const s of [-1, 1]) {
    const key = id + (s < 0 ? ".left" : ".right"),
      side: V = [s, 0, 0];
    // If the valance sits above axle height, intersect y = r + R cos θ
    // with its lower edge. Otherwise continue vertically below both tangents.
    const angle = Math.acos(Math.max(0, (d.clearance - d.radius) / d.arch));
    const arc = (u: number, inset = 0, extra = 0): V => {
      const q = (2 * u - 1) * angle;
      return [
        s * (a.half - inset),
        d.radius + (d.arch + extra) * Math.cos(q),
        centre + (d.arch + extra) * Math.sin(q),
      ];
    };
    b.add(key, "Fender", shoulder(centre, s, 0.5), ["body"], (m) => {
      const n = detail(m, 24, 12, 6),
        k = detail(m, 6, 3, 2);
      /** @param l - Rear edge of a side slice. @param r - Forward edge.
       * @returns Nothing. Match the two arc endpoints to the shoulder skin. */
      function slice(l: V, r: V) {
        m.face("body", side, l, r, shoulder(r[2], s, 1), shoulder(l[2], s, 1));
        for (let j = 0; j < k; j++)
          m.face(
            "body",
            [0, 1, 0],
            shoulder(l[2], s, j / k),
            shoulder(r[2], s, j / k),
            shoulder(r[2], s, (j + 1) / k),
            shoulder(l[2], s, (j + 1) / k),
          );
      }
      const low = (z: number): V => [s * a.half, d.clearance, z];
      slice(low(a.seam), low(arc(0)[2]));
      for (let i = 0; i < n; i++) slice(arc(i / n), arc((i + 1) / n));
      slice(low(arc(1)[2]), low(0));
      for (let j = 0; j < k; j++) {
        const l = shoulder(0, s, j / k),
          r = shoulder(0, s, (j + 1) / k);
        m.face("body", a.out, l, r, [r[0], d.clearance, 0], [l[0], d.clearance, 0]);
      }
    });
    const trim = p.archTrim === "paint" ? "body" : p.archTrim;
    const reach = 0.008 + p.wheelFlare * 0.00025;
    b.add(key + ".lip", "ArchTrim", arc(0.5, -reach), [trim], (m) => {
      const n = detail(m, 24, 12, 6);
      for (let i = 0; i < n; i++) {
        const u = i / n,
          v = (i + 1) / n;
        m.face(
          trim,
          side,
          arc(u, -reach),
          arc(v, -reach),
          arc(v, -0.002, 0.036),
          arc(u, -0.002, 0.036),
        );
      }
    });
    b.add(
      key + ".liner",
      "WheelWell",
      arc(0.5, d.tyreWidth / 2),
      ["black"],
      (m) => {
        const n = detail(m, 24, 12, 6);
        for (let i = 0; i < n; i++) {
          const u = i / n,
            v = (i + 1) / n;
          m.face(
            "black",
            [0, -1, 0],
            arc(u, -reach),
            arc(v, -reach),
            arc(v, d.tyreWidth + 0.06),
            arc(u, d.tyreWidth + 0.06),
          );
        }
      },
      1,
    );
    // Twin pressed creases fan outward toward the windscreen. Each rib
    // follows the crown of the lid, leaving the middle third of either
    // half free for the optional cooling slots.
    const crease = (t: number, v: number): V => {
      const [x, y, z] = lid(-t * a.hood, s * (0.16 + 0.16 * t + 0.049 * v));
      return [x, y + (1 - Math.abs(v)) * (0.011 + 0.014 * Math.sin(Math.PI * t)), z];
    };
    b.add(
      key + ".crease",
      "Bonnet",
      crease(0.5, 0),
      ["body"],
      (m) => {
        const n = detail(m, 10, 5, 2);
        for (let i = 0; i < n; i++) {
          const l = i / n,
            r = (i + 1) / n;
          for (const side of [-1, 1])
            m.face("body", [0, 1, 0], crease(l, side), crease(r, side), crease(r, 0), crease(l, 0));
        }
      },
      1,
    );
    // The pod stands on the outboard shoulder above the lamp enclosure.
    const [px, py] = shoulder(-0.077, s, 0.74);
    const pod: V = [px, py + 0.022, -0.022];
    b.add(
      key + ".marker",
      "Indicator",
      pod,
      ["black", "amber"],
      (m) => {
        pad(m, "black", 1, pod, 0.106, 0.071, 0.137, 0.75);
        pad(m, "amber", 1, [px, py + 0.03, -0.012], 0.09, 0.054, 0.123, 0.77);
      },
      1,
    );
    if (p.hoodVents) {
      // Each opening follows the crowned surface of the actual bonnet.
      const vent = (z: number, u: number): V => {
        const [x, y] = lid(z, s * u);
        return [x, y + 0.007, z];
      };
      b.add(
        key + ".vent",
        "HoodVent",
        vent(centre, 0.59),
        ["black"],
        (m) => {
          for (let i = 0; i < 7; i++) {
            const z = -a.hood * (0.72 - i * 0.043);
            m.face(
              "black",
              [0, 1, 0],
              vent(z, 0.39),
              vent(z, 0.74),
              vent(z + 0.023, 0.74),
              vent(z + 0.023, 0.39),
            );
          }
        },
        1,
      );
    }
  }
  return { wing, top: nose - 0.025, half: span * 0.905 };
}
