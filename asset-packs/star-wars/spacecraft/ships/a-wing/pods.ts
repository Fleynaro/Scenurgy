import { skinPlate } from "./skin-plate";
import type { Vec3 } from "@scenurgy/contracts";
import { across, add, mul, sub, tau, up } from "../../shared/sheet-metal";
import { box, loft, name, rod, sides, type Frame, type Put } from "./drawing";
import type { ArrowControls as P } from "./parameters";

/** @param d - Port or starboard. @param n - Near radial budget. Both large
 * jackets terminate in a working light behind an open, stand-off ring. Four
 * smaller lights on the flat rear bridge are separate optical owners. */
export function pods(p: P, f: Frame, put: Put, d: number, n: number) {
  const id = name(d),
    body = id + ".pod",
    r = p.bore,
    down = mul(up, -1);
  const at = (z: number) => f.pod(d, z);
  // The input's right nacelle was centred 1.195 m off-axis. Express
  // every pressed plate relative to this datum, mirror in X and place
  // its centre at the edited spacing. Height and width change together.
  const shell = (x: number, y: number, z: number) =>
    f.at(
      d * (p.spacing / 2 + ((x - 1.19482) * r) / 0.4289),
      (y * r) / 0.4289,
      z < -3.449 ? -3.45 : z,
    );
  put(body, "engine", "tail", at(-1.711), "band", (m) => {
    if (m.level === 0 && n >= 16) skinPlate("jacket", m, d, shell);
    else m.tube(at(-2.586), at(-0.67), r, r, m.n(n * 2, 24, 12));
  });
  // The shallow circumferential lines belong to their individual jacket.
  // They are not material changes spread over extra full-body cylinders.
  for (let i = 0; i < p.bands; i++) {
    const z = -0.915 - (i * 1.427) / (p.bands - 1);
    put(
      body + ".seam" + String(i),
      "line",
      body,
      at(z),
      "dark",
      (m) => {
        m.tube(at(z), at(z + 0.011), r + 0.004, r + 0.004, m.n(n * 2, 24, 12), false);
      },
      1,
    );
  }
  // Rolled edges widen toward the throat trim. Both aft rings expose
  // actual empty bore; the only cap lies at the emissive well.
  for (const [part, start, end] of [
    ["lip", -2.802, -2.58],
    ["hoop", -3.45, -3.167],
  ] as const) {
    const root = id + "." + part,
      outer = r * (part === "lip" ? 1.067 : 1.014);
    put(root, "rim", body, at((start + end) * 0.5), "shell", (m) => {
      if (m.level === 0 && n >= 16) {
        skinPlate(part, m, d, shell);
        return;
      }
      const k = m.n(n * 2, 24, 12),
        inner = r * 0.862;
      m.tube(at(start), at(end), outer, outer, k, false);
      m.ring(at(start), across, down, outer, inner, k);
      m.ring(at(end), across, up, outer, inner, k);
      const point = (z: number, i: number) =>
        add(at(z), [inner * Math.cos((tau * i) / k), inner * Math.sin((tau * i) / k), 0]);
      for (let i = 0; i < k; i++) {
        m.sheet(
          sub(at(start), point(start, i)),
          point(start, i),
          point(end, i),
          point(end, i + 1),
          point(start, i + 1),
        );
      }
    });
    for (const [i, delta] of [0.036, 0.143].entries()) {
      const z = start + delta;
      put(
        root + ".trim" + String(i),
        "line",
        root,
        at(z),
        "steel",
        (m) => {
          m.tube(at(z), at(z + 0.015), outer + 0.003, outer + 0.003, m.n(n * 2, 24, 12), false);
        },
        1,
      );
    }
  }
  put(id + ".socket", "well", body, at(-2.641), "dark", (m) => {
    m.ring(at(-2.641), across, down, r * 0.942, 0, m.n(n * 2, 24, 12));
  });
  put(id + ".light", "light", body, at(-2.676), "glow", (m) => {
    // The centre and the slotted Fresnel annulus are a single optical
    // owner. At flight distance subpixel cuts collapse to the simple disk.
    // No halo or engine colour is baked into adjacent hull surfaces.
    const count = m.n(n * 2, 24, 12);
    if (m.level > 0) {
      m.ring(at(-2.676), across, down, r * 0.65, 0, count);
      return;
    }
    m.ring(at(-2.676), across, down, r * 0.477, 0, count);
    m.ring(at(-2.678), across, down, r * 0.545, r * 0.49, count);
    const arc = tau / p.ribsAft;
    for (let i = 0; i < p.ribsAft; i++)
      m.ring(
        at(-2.681),
        across,
        down,
        r * 0.65,
        r * 0.564,
        Math.max(2, Math.ceil(count / p.ribsAft)),
        arc * (i + 0.066),
        arc * 0.868,
      );
  });
  // Radial louvres establish scale when looking toward the aft end.
  // They stop well before the rim and leave the central disc visible.
  for (let i = 0; i < p.ribsAft; i++) {
    const t = (i * tau) / p.ribsAft;
    const centre = add(at(-2.649), [r * 0.768 * Math.cos(t), r * 0.768 * Math.sin(t), 0]);
    rod(
      put,
      id + ".tooth" + String(i),
      "louvre",
      body,
      "trim",
      centre,
      add(centre, [0, 0, -0.097]),
      0.019,
      1,
      0.015,
    );
  }
  for (const e of sides) {
    const { id: fin, ht, point } = f.vane(d, e);
    // A waisted root, broad curved shoulder and soft rear corners are
    // intrinsic to this particular silhouette. The outer ring is carried
    // by both continuous fins; it is not parked in open space.
    const root = r * 0.914,
      high = ht - 0.155,
      nose = -1.008 - (0.356 * p.sweep) / 100;
    const edge = (t: number) => root + (ht - root) * t;
    const outline = (w: number) => [
      point(root, -0.746, w),
      point(edge(0.16), -0.82, w),
      point(edge(0.27), nose + 0.24, w),
      point(high, nose + 0.071, w),
      point(ht - 0.063, nose + 0.015, w),
      point(ht - 0.012, nose - 0.062, w),
      point(ht, nose - 0.172, w),
      point(ht, -3.123, w),
      point(ht - 0.018, -3.241, w),
      point(ht - 0.078, -3.321, w),
      point(ht - 0.147, -3.365, w),
      point(root, -3.365, w),
    ];
    put(fin, "foil", body, point(edge(0.46), -2.205), "shell", (m) => {
      if (m.level !== 0 || n < 16) {
        loft(m, outline(-0.029), outline(0.029));
        return;
      }
      // Use the supplied indexed fin at inspection distance. Remove
      // its authored cant before adding the editable one. Keep its root
      // tucked into the pod and the last 0.8 m centred on the aft collar.
      const low = e > 0 ? 0.4014 : 0.3967,
        high = e > 0 ? 1.3365 : 1.1451;
      skinPlate(e > 0 ? "upper" : "lower", m, d, (x, y, z) => {
        const t = (Math.abs(y) - low) / (high - low);
        const rake = Math.max(0, Math.min(1, (z + 2.56) / 1.22));
        const dz = 0.356 * (1 - p.sweep / 100) * rake * t;
        return point(edge(t), z + dz, x - 1.214 + y * 0.0875);
      });
    });
    // The short centre bracket ties the outboard hoop to the jacket,
    // even if a fin is cut free. It is retained at silhouette LOD.
    const bracket = add(at(-3.321), [0, e * r * 0.962, 0]);
    rod(
      put,
      fin + ".brace",
      "brace",
      body,
      "steel",
      bracket,
      add(at(-2.727), [0, e * r * 0.958, 0]),
      0.039,
    );
    // An inset is bonded on each side independently. Avoid a through-cut
    // when a partial livery stripe ends in the middle of a fin.
    for (const s of sides) {
      const side = fin + (s < 0 ? ".inside" : ".outside");
      const pointOn = (t: number, z: number) => point(edge(t), z, s * 0.032);
      put(
        side,
        "line",
        fin,
        pointOn(0.54, -2.45),
        "steel",
        (m) => {
          m.sheet(
            [d * s, 0, 0],
            pointOn(0.111, -2.403),
            pointOn(0.837, -2.403),
            pointOn(0.837, -2.413),
            pointOn(0.111, -2.413),
          );
        },
        1,
      );
      if (p.tips)
        put(side + ".mark", "panel", fin, pointOn(0.86, -2.341), "band", (m) => {
          m.sheet(
            [d * s, 0, 0],
            pointOn(0.791, nose - 0.084),
            pointOn(0.919, nose - 0.17),
            pointOn(0.919, -3.128),
            pointOn(0.791, -3.231),
          );
        });
    }
    // The four smaller rear apertures sit on staggered shoulder banks.
    // Group them under the tail, not under a removable white fin.
    const aux = fin + ".aux",
      centre = f.at(d * 0.347, e * 0.181, -2.511);
    const z = (delta: number) => add(centre, [0, 0, delta]);
    put(aux, "well", "tail", centre, "panel", (m) => {
      m.tube(z(-0.119), z(0.021), 0.143, 0.167, m.n(n, 15, 8));
    });
    put(aux + ".rim", "rim", aux, z(-0.122), "trim", (m) => {
      m.ring(z(-0.122), across, down, 0.149, 0.096, m.n(n, 15, 8));
    });
    put(fin + ".lamp", "light", aux, z(-0.124), "glow", (m) => {
      m.ring(z(-0.124), across, down, 0.084, 0, m.n(n, 14, 8));
    });
    for (let i = 0; i < 3; i++)
      box(
        put,
        aux + ".rib" + String(i),
        "vent",
        aux,
        "dark",
        add(centre, [-d * 0.228, e * 0.061 * (i - 1), -0.011]),
        [0.122, 0.025, 0.039],
        1,
      );
  }
}
