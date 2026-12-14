import { tieHatchLeaf } from "./identity";
import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mid, mul, sub, tau, up } from "../panel-writer";
import { unit, type Layout, type Put, type Writer } from "./drawing";
import type { TieControls } from "./parameters";

/** At the corner of the control domain a wide viewport can exceed the
 * 45° extent of the inner chart. Move that shell outward rather than letting
 * the last ring fold back on itself or shrinking the requested window. */
const linerRadius = (p: TieControls) => Math.max(p.radius - 0.068, Math.SQRT2 * p.port + 0.016);

/** Six radial cube-face charts instead of deleting triangles from a sphere.
 * A square at unit axial distance has polar radius 1/max(|cos|,|sin|).
 * Project its perimeter to the unit sphere. Interpolate from each opening
 * to this perimeter then renormalize. Adjacent charts sample identical seams
 * because every angular count is a multiple of eight. The glazing and hatch
 * are real holes at every LOD, not caps painted over solid opaque geometry. */
function skin(w: Writer, l: Layout, p: TieControls, inside: boolean) {
  const n = w.n(48, 32, 16),
    steps = inside ? w.n(4, 2, 1) : w.n(6, 3, 2);
  const r = inside ? linerRadius(p) : p.radius,
    sign = inside ? -1 : 1;
  const normal = (pt: Vec3) => mul(sub(pt, l.pod), sign);
  for (const [axis, u, v, opening] of [
    [front, across, up, p.port],
    [mul(front, -1), across, up, 0],
    [up, across, front, l.hatchR],
    [mul(up, -1), across, front, 0],
    [across, up, front, 0],
    [mul(across, -1), up, front, 0],
  ] as const) {
    const axial = Math.sqrt(r * r - opening * opening);
    const sample = (i: number, j: number) => {
      const a = (tau * i) / n,
        c = Math.cos(a),
        s = Math.sin(a),
        edge = 1 / Math.max(Math.abs(c), Math.abs(s));
      const q = opening / axial + ((edge - opening / axial) * j) / steps;
      return add(l.pod, mul(unit(add(axis, add(mul(u, c * q), mul(v, s * q)))), r));
    };
    for (let i = 0; i < n; i++) {
      let a = sample(i, 0),
        b = sample(i + 1, 0);
      for (let j = 1; j <= steps; j++) {
        const c = sample(i + 1, j),
          d = sample(i, j);
        if (j === 1 && !opening) w.sheet(mul(axis, sign), a, c, d, undefined, normal);
        else w.sheet(mul(axis, sign), a, b, c, d, normal);
        a = d;
        b = c;
      }
    }
  }
}
/** @param l - Shared datum for both shell skins, service ring and canopy.
 * Thin proud strips follow the skin, never a projected lighting map. */
export function shell(p: TieControls, l: Layout, put: Put, rearExtension = 0) {
  put("pod", "hull", undefined, l.pod, "hull", (w) => {
    skin(w, l, p, false);
  });
  put(
    "liner",
    "liner",
    "pod",
    l.pod,
    "lining",
    (w) => {
      skin(w, l, p, true);
    },
    1,
  );
  const pos = (a: number, t: number, r: number): Vec3 => [
    r * Math.cos(a) * Math.sin(t),
    l.cy + r * Math.sin(a) * Math.sin(t),
    r * Math.cos(t),
  ];
  // Stop longitude lines before either polar access ring. Side strips can
  // travel around the full body; top strips terminate at the hatch bezel.
  for (let i = 0; i < p.panelCount; i++) {
    const angle = (tau * (i + 0.5)) / p.panelCount,
      first = Math.asin(p.port / p.radius) + 0.035;
    const end =
      Math.sin(angle) > 0.85 ? Math.min(1.02, Math.acos((l.hatchR + 0.065) / p.radius)) : 2.55;
    put(
      "joint" + String(i),
      "seam",
      "pod",
      pos(angle, first, p.radius),
      "metal",
      (w) => {
        const steps = w.n(26, 16, 8),
          v = (i: number, s: number) =>
            pos(angle + s * 0.0055, first + ((end - first) * i) / steps, p.radius + 0.003);
        for (let j = 0; j < steps; j++)
          w.sheet(sub(v(j, 0), l.pod), v(j, -1), v(j, 1), v(j + 1, 1), v(j + 1, -1));
      },
      1,
    );
  }
  // Low-profile mounting plates frame the sight glass. The two angular
  // edges follow the tangent plane of the sphere rather than facing +Z.
  for (const side of [-1, 1]) {
    const r = p.radius,
      angle = Math.asin((p.port + 0.091) / r) + 0.126;
    const n: Vec3 = [side * Math.sin(angle), 0, Math.cos(angle)],
      v: Vec3 = [side * Math.cos(angle), 0, -Math.sin(angle)];
    const at = (x: number, y: number, d: number) =>
      add(add(add(l.pod, mul(n, r + d)), mul(v, x)), mul(up, y));
    const base = side < 0 ? "leftLock" : "rightLock";
    put(
      base,
      "plate",
      "pod",
      at(0, 0, 0),
      "edge",
      (w) => {
        w.beam(
          at(-0.125, 0, -0.006),
          at(0.165, 0, -0.006),
          mul(up, 0.114),
          mul(n, 0.021),
          mul(up, 0.071),
          mul(n, 0.021),
        );
      },
      1,
    );
    put(
      base + ".rib",
      "latch",
      base,
      at(0, 0, 0.017),
      "metal",
      (w) => {
        w.bar(at(-0.102, 0, 0.018), at(0.135, 0, 0.018), n, 0.052, 0.011);
      },
      1,
    );
    for (const k of [-1, 1])
      put(
        base + ".rivet" + String(k + 1),
        "bolt",
        base,
        at(-0.078, 0.063 * k, 0.02),
        "hull",
        (w) => {
          w.tube(at(-0.078, 0.063 * k, 0.015), at(-0.078, 0.063 * k, 0.031), 0.021, 0.019, 8);
        },
        0,
      );
  }
  viewport(p, l, put);
  access(p, l, put);
  const tail: Vec3 = [0, l.cy, -p.radius - rearExtension],
    back = (z: number): Vec3 => add(tail, mul(front, z));
  // Opaque hexagonal recess with a radial metallic collar. No transparency
  // or second window: the sphere continues behind the service panel.
  put("rear", "vent", "pod", tail, "hull", (w) => {
    // An open-ended flange joins the round shell. A closed cylinder sunk
    // through the pressure wall would expose its cap behind the pilot.
    w.tube(back(0.127), back(-0.039), 0.515, 0.472, w.n(40, 24, 12), false);
    w.ring(back(-0.039), up, across, 0.472, 0.442, w.n(40, 24, 12));
  });
  put("rear.flange", "collar", "rear", back(-0.045), "metal", (w) => {
    w.tube(back(-0.039), back(-0.061), 0.451, 0.428, w.n(40, 24, 12));
  });
  put("rear.plate", "plate", "rear", back(-0.066), "hot", (w) => {
    w.tube(back(-0.061), back(-0.067), 0.325, 0.318, 6);
  });
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32,
      v: Vec3 = [Math.cos(a), Math.sin(a), 0];
    const b = add(back(-0.072), mul(v, 0.378));
    put(
      "rear.vane" + String(i),
      "vent",
      "rear",
      b,
      "edge",
      (w) => {
        w.bar(
          add(back(-0.072), mul(v, 0.33)),
          add(back(-0.095), mul(v, 0.428)),
          front,
          0.049,
          0.031,
        );
      },
      1,
    );
  }
  for (const s of [-1, 1]) {
    const id = s === 1 ? "right" : "left",
      v: Vec3 = [s * 0.58, l.cy, -rearExtension - Math.sqrt(p.radius ** 2 - 0.58 ** 2)];
    put(id + ".drive", "drive", "pod", v, "metal", (w) => {
      w.tube(add(v, mul(front, 0.03)), sub(v, mul(front, 0.1)), 0.148, 0.13);
    });
    put(id + ".light", "lamp", id + ".drive", v, "signal", (w) => {
      w.ring(sub(v, mul(front, 0.102)), up, across, 0.077);
    });
    // Paired small exterior service fittings below the glazing are decorative.
    const a: Vec3 = [
      s * 0.27,
      l.cy - p.port - 0.075,
      Math.sqrt(p.radius ** 2 - (p.port + 0.075) ** 2 - 0.27 ** 2),
    ];
    put(
      id + ".port",
      "socket",
      "pod",
      a,
      "edge",
      (w) => {
        w.tube(sub(a, mul(front, 0.041)), add(a, mul(front, 0.108)), 0.13, 0.069, 12, false);
      },
      1,
    );
    put(
      id + ".plug",
      "socket",
      id + ".port",
      a,
      "joint",
      (w) => {
        w.tube(add(a, mul(front, 0.107)), add(a, mul(front, 0.145)), 0.054, 0.048, 10);
      },
      1,
    );
  }
}
/** Circular outer frame and flat-top octagon. The eight outer panes share
 * exact perimeter samples with the circular cut and central octagon. */
function viewport(p: TieControls, l: Layout, put: Put) {
  const z = l.front + 0.018,
    centre: Vec3 = [0, l.cy, z],
    r = p.port,
    h = p.centre;
  const at = (a: number, r: number, q = z): Vec3 => [Math.cos(a) * r, l.cy + Math.sin(a) * r, q];
  const start = Math.PI / 8,
    step = Math.PI / 4;
  put("window", "frame", "pod", centre, "joint", (w) => {
    const n = w.n(48, 32, 16);
    // Deep rebate closes the thickness of both skins without an opaque disk.
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        b = (tau * (i + 1)) / n;
      const inner = Math.sqrt(linerRadius(p) ** 2 - r * r) - 0.015;
      w.sheet(
        sub(centre, at(a, r)),
        at(a, r, inner),
        at(b, r, inner),
        at(b, r, z + 0.035),
        at(a, r, z + 0.035),
      );
      w.sheet(
        sub(at(a, r), centre),
        at(a, r + 0.078, z - 0.12),
        at(b, r + 0.078, z - 0.12),
        at(b, r + 0.05, z + 0.035),
        at(a, r + 0.05, z + 0.035),
      );
    }
    w.ring([0, l.cy, z + 0.035], across, up, r + 0.05, r - 0.022, n);
    w.ring([0, l.cy, z - 0.105], up, across, r + 0.08, r - 0.012, n);
  });
  put("window.centre", "glass", "window", centre, "glass", (w) => {
    w.ring(centre, across, up, h, 0, 8, start);
  });
  for (let i = 0; i < 8; i++) {
    const a = start + i * step,
      b = a + step,
      x = at(a, h),
      y = at(b, h);
    put(
      "window.pane" + String(i),
      "glass",
      "window",
      at((a + b) / 2, (r + h) / 2),
      "glass",
      (w) => {
        const n = w.n(6, 4, 2);
        // Map each circle sector onto its chord on the inner octagon.
        const inner = (j: number) => add(x, mul(sub(y, x), j / n));
        for (let j = 0; j < n; j++)
          w.sheet(
            front,
            inner(j),
            at(a + (j * step) / n, r),
            at(a + ((j + 1) * step) / n, r),
            inner(j + 1),
          );
      },
    );
    put("window.frame" + String(i), "rib", "window", mid(x, y), "metal", (w) => {
      w.bar(x, y, front, p.strut * 1.28, 0.065);
    });
    put("window.spoke" + String(i), "rib", "window", at(a, (r + h) / 2), "bezel", (w) => {
      w.bar(x, at(a, r), front, p.strut, 0.057);
    });
    put(
      "window.strip" + String(i),
      "trim",
      "window",
      at(a, (r + h) / 2),
      "edge",
      (w) => {
        w.bar(
          at(a, h + 0.021, z + 0.029),
          at(a, r - 0.024, z + 0.029),
          front,
          p.strut * 0.46,
          0.006,
        );
      },
      1,
    );
    const inner = (d: number, turn: number) => at(a + turn, 0.5 * (r + h), z - d);
    put(
      "window.catch" + String(i),
      "trim",
      "window",
      inner(0.035, 0),
      "metal",
      (w) => {
        w.bar(at(a, h + 0.02, z - 0.036), at(a, r - 0.01, z - 0.036), front, p.strut * 0.59, 0.014);
        for (const q of [0.075, 0.112, 0.174])
          w.bar(
            at(a, h + q, z - 0.045),
            at(a, h + q + 0.018, z - 0.045),
            front,
            p.strut * 0.81,
            0.009,
          );
      },
      0,
    );
    put(
      "window.bolt" + String(i),
      "bolt",
      "window",
      at(a, r + 0.012),
      "metal",
      (w) => {
        w.tube(at(a, r + 0.012, z + 0.034), at(a, r + 0.012, z + 0.044), 0.012, 0.011, 6);
      },
      0,
    );
  }
}
/** A continuous lid angle rotates the cap, moulding, vents and latch about
 * the same fixed, aft tangent as the collision proxy. There is no second,
 * permanently closed dome behind it. */
function access(p: TieControls, l: Layout, put: Put) {
  const r = l.hatchR,
    rim = r + 0.038,
    base = Math.sqrt(linerRadius(p) ** 2 - r * r) + l.cy - 0.01;
  const cap = (height: number) => add(l.lid, mul(l.lidUp, height));
  put("throat", "frame", "pod", l.mouth, "metal", (w) => {
    const n = w.n(48, 32, 16);
    const edge = (i: number, r: number, y: number): Vec3 => [
      r * Math.cos((tau * i) / n),
      y,
      r * Math.sin((tau * i) / n),
    ];
    for (let i = 0; i < n; i++) {
      const y = l.mouth[1];
      w.sheet(
        sub(l.mouth, edge(i, r, y)),
        edge(i, r, y),
        edge(i + 1, r, y),
        edge(i + 1, r, base),
        edge(i, r, base),
      );
      w.sheet(
        sub(edge(i, r, y), l.mouth),
        edge(i, rim + 0.03, y),
        edge(i + 1, rim + 0.03, y),
        edge(i + 1, rim + 0.03, base),
        edge(i, rim + 0.03, base),
      );
    }
    w.ring(l.mouth, front, across, rim + 0.03, r, n);
  });
  put("hinge", "hinge", "throat", l.hinge, "joint", (w) => {
    w.tube(sub(l.hinge, mul(across, 0.19)), add(l.hinge, mul(across, 0.19)), 0.049);
  });
  put(tieHatchLeaf, "hatch", "throat", l.lid, "hull", (w) => {
    w.tube(cap(0), cap(0.052), rim, r + 0.012, w.n(48, 32, 16));
  });
  put(
    "lid.seal",
    "trim",
    tieHatchLeaf,
    cap(-0.003),
    "joint",
    (w) => {
      w.ring(cap(-0.003), across, l.lidFront, r * 0.95, r * 0.83, w.n(48, 32, 16));
    },
    1,
  );
  put(
    "lid.plate",
    "plate",
    tieHatchLeaf,
    cap(0.063),
    "edge",
    (w) => {
      w.tube(cap(0.052), cap(0.073), r * 0.78, r * 0.64, 8);
    },
    1,
  );
  if (p.hatchGrille)
    for (let i = -2; i <= 2; i++) {
      const a = add(cap(0.076), mul(l.lidFront, i * r * 0.14));
      put(
        "lid.vent" + String(i + 2),
        "vent",
        tieHatchLeaf,
        a,
        "joint",
        (w) => {
          w.box(a, [r * 0.75, 0.009, r * 0.066], -l.theta);
        },
        0,
      );
    }
  const latch = add(cap(0.083), mul(l.lidFront, r * 0.78));
  put(
    "lid.latch",
    "latch",
    tieHatchLeaf,
    latch,
    "metal",
    (w) => {
      w.box(latch, [0.18, 0.024, 0.035], -l.theta);
      for (const side of [-1, 1])
        w.box(
          add(sub(latch, mul(l.lidUp, 0.018)), mul(across, side * 0.074)),
          [0.025, 0.041, 0.038],
          -l.theta,
        );
    },
    1,
  );
}
