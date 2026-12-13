import { across, add, front, mid, mul, up } from "../../shared/sheet-metal";
import type { Vec3 } from "@scenurgy/contracts";
import type { Frame } from "./frames";
import type { XWingControls } from "./parameters";
import { mix, sides, type Put } from "./surfaces";

/** @param p - Shape and finish. @param f - Pose. @param put - Part sink.
 * Convex chamfered sections use the same correspondence right through the
 * nose. Omitting the two top spans makes a real pilot aperture, rather than
 * hiding an intact roof behind a dark transparent cover. */
export function airframe(p: XWingControls, f: Frame, put: Put) {
  const { point } = f,
    taper = p.noseWidth / 100,
    drop = p.noseDrop;
  // [longitudinal station, half beam, upper chine height, belly height,
  // roof half-width]. Measurements in local drawing metres, relative to
  // the fuselage axis. Keep the cockpit edge fixed when changing nose stock.
  const stations = [
    [-4.46, 0.778, 0.733, -0.793, 0.55],
    [-4.26, 0.941, 0.84, -0.912, 0.65],
    [-1.365, 0.94, 0.84, -0.912, 0.65],
    [-0.8, 0.836, 0.48, -0.694, 0.554],
    [1.18, 0.753, 0.48, -0.523, 0.554],
    [1.72, 0.706, 0.427, -0.49, 0.487],
    [3.21, 0.575 * taper, 0.366 - drop * 0.3, -0.422 - drop * 0.3, 0.385 * taper],
    [4.82, 0.423 * taper, 0.309 - drop * 0.63, -0.363 - drop * 0.63, 0.254 * taper],
    [4.89, 0.407 * taper, 0.291 - drop * 0.65, -0.343 - drop * 0.65, 0.251 * taper],
    [4.97, 0.426 * taper, 0.31 - drop * 0.67, -0.361 - drop * 0.67, 0.263 * taper],
    [5.59, 0.354 * taper, 0.247 - drop * 0.8, -0.292 - drop * 0.8, 0.211 * taper],
    [6.041, 0.226 * taper, 0.148 - drop * 0.953, -0.193 - drop * 0.953, 0.136 * taper],
    [6.25, 0.086 * taper, 0.047 - drop, -0.082 - drop, 0.047 * taper],
  ] as const;
  const rings = stations.map(([z, x, top, bottom, w]) => {
    const d = top - bottom,
      a = top - d * 0.235,
      b = bottom + d * 0.231;
    return [
      point(-w, top, z),
      point(w, top, z),
      point(x, a, z),
      point(x, b, z),
      point(w, bottom, z),
      point(-w, bottom, z),
      point(-x, b, z),
      point(-x, a, z),
    ] as const;
  });
  // The finite station and corner tables must remain in correspondence.
  // Fail locally if a later section edit breaks one of the two loops.
  const station = (i: number) => {
    const r = rings[i];
    if (!r) throw Error("Missing T-65 rib " + String(i));
    return r;
  };
  const vertex = (ring: (typeof rings)[number], j: number) => {
    const v = ring[j];
    if (!v) throw Error("Missing T-65 corner " + String(j));
    return v;
  };
  const outward: readonly Vec3[] = [
    up,
    [1, 1, 0],
    across,
    [1, -1, 0],
    [0, -1, 0],
    [-1, -1, 0],
    [-1, 0, 0],
    [-1, 1, 0],
  ];
  for (const [owner, lo, hi, role, coat] of [
    ["body", 0, 7, "body", "hull"],
    ["nose.seam", 7, 8, "seal", "rim"],
    ["nose", 8, rings.length - 1, "nose", "plate"],
  ] as const) {
    put(
      owner,
      role,
      lo ? "body" : undefined,
      point(0, lo ? -drop * 0.7 : 0, lo ? 4.876 : 0),
      coat,
      (s) => {
        for (let i: number = lo; i < hi; i++) {
          const a = rings[i],
            b = rings[i + 1];
          if (!a || !b) throw Error("Incomplete T-65 station");
          for (const [j, n] of outward.entries()) {
            if ((i === 1 || i === 3) && j === 0) continue;
            const k = (j + 1) % 8;
            s.sheet(n, vertex(a, j), vertex(b, j), vertex(b, k), vertex(a, k));
          }
        }
        if (lo === 0 || hi === rings.length - 1) {
          const ring = station(lo === 0 ? 0 : hi),
            n = mul(front, lo === 0 ? -1 : 1);
          for (let j = 0; j < 8; j++)
            s.sheet(n, mid(ring[0], ring[4]), vertex(ring, j), vertex(ring, (j + 1) % 8));
        }
      },
    );
  }
  for (const side of sides) {
    const prefix = side < 0 ? "port" : "starboard";
    const outer = mul(across, side);
    // Endpoints interpolate along real station edges, preserving the stripe
    // over the taper even on a short, drooped test hull. 4 mm allows two
    // thin enamel layers without coplanar flicker in a close inspection.
    const stripe = (index: number, t: number, lift = 0.004) => {
      const a = station(index);
      return add(mix(a[side === 1 ? 2 : 7], a[side === 1 ? 3 : 6], t), mul(outer, lift));
    };
    if (p.stripe > 0) {
      const d = (0.316 * p.stripe) / 100;
      put(prefix + ".cheek", "band", "body", stripe(5, 0.5), "red", (s) => {
        for (let i = 3; i < 7; i++)
          s.sheet(
            outer,
            stripe(i, 0.5 - d),
            stripe(i, 0.5 + d),
            stripe(i + 1, 0.5 + d),
            stripe(i + 1, 0.5 - d),
          );
      });
    }
    if (!p.seams) continue;
    for (let i = 2; i <= 7; i++) {
      const a = stripe(i, 0.012, 0.011),
        b = stripe(i, 0.989, 0.011);
      put(
        prefix + ".rib" + String(i),
        "rib",
        "body",
        mid(a, b),
        "rim",
        (s) => {
          const delta: Vec3 = [0, 0, 0.009];
          s.sheet(outer, a, add(a, delta), add(b, delta), b);
        },
        0,
      );
    }
    // Individual replacement plates run along the top bevels. Their borders
    // use the exact host station; this avoids floating patches at narrow beam.
    for (let i = 3; i <= 6; i++) {
      const a = station(i),
        b = station(i + 1);
      const corner = (t: number, q: number) => {
        const top = mix(a[side === 1 ? 1 : 0], b[side === 1 ? 1 : 0], t);
        const low = mix(a[side === 1 ? 2 : 7], b[side === 1 ? 2 : 7], t);
        return add(mix(top, low, q), [side * 0.005, 0.005, 0]);
      };
      put(
        prefix + ".panel" + String(i),
        "panel",
        "body",
        corner(0.4, 0.6),
        i === 4 ? "gold" : "plate",
        (s) => {
          s.sheet(
            up,
            corner(0.045, 0.18),
            corner(0.052, 0.89),
            corner(0.52, 0.89),
            corner(0.595, 0.18),
          );
        },
        1,
      );
      put(
        prefix + ".latch" + String(i),
        "hatch",
        "body",
        corner(0.727, 0.78),
        "iron",
        (s) => {
          s.sheet(
            up,
            corner(0.707, 0.53),
            corner(0.71, 0.78),
            corner(0.759, 0.78),
            corner(0.76, 0.53),
          );
        },
        0,
      );
    }
  }
  // The fixed coaming meets the rear canopy frame at the pivot and the
  // sill lower down. Its sides contract toward the windscreen rails.
  put("coaming", "fairing", "body", point(0, 0.871, -1.288), "hull", (s) => {
    const at = (side: number) =>
      [
        point(side * 0.557, 0.48, -0.8),
        point(side * 0.408, 1.14, -1.02),
        point(side * 0.49, 0.84, -1.493),
      ] as const;
    const [a, b, c] = at(-1),
      [d, e, g] = at(1);
    s.sheet(up, b, e, g, c);
    s.sheet(front, a, d, e, b);
    s.sheet(across, d, e, g);
    s.sheet(mul(across, -1), a, b, c);
  });
  put("rear", "hatch", "body", point(0, 0, -4.476), "iron", (s) => {
    s.box(point(0, 0, -4.476), [1.098, 1.169, 0.045]);
    s.ring(point(0, 0, -4.508), across, mul(up, -1), 0.51, 0.327, s.n(28, 16, 8));
  });
  if (p.seams) {
    put(
      "rear.latch",
      "hatch",
      "rear",
      point(0, 0, -4.535),
      "plate",
      (s) => {
        s.ring(point(0, 0, -4.538), across, mul(up, -1), 0.491, 0.443, s.n(28, 16, 8));
        s.ring(point(0, 0, -4.54), across, mul(up, -1), 0.282, 0.19, s.n(28, 16, 8));
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * i) / 4;
          s.tube(
            point(0.245 * Math.cos(a), 0.245 * Math.sin(a), -4.542),
            point(0.455 * Math.cos(a), 0.455 * Math.sin(a), -4.542),
            0.023,
            0.03,
            6,
          );
        }
      },
      1,
    );
    // Panel breaks follow the transverse loft, so the entire nose can
    // narrow or droop without a fixed-size decorative box floating above it.
    for (let i = 4; i <= 9; i++) {
      const a = station(i),
        b = station(i + 1);
      const top = (x: number, t: number, rise: number) =>
        add(mix(mix(a[0], a[1], x), mix(b[0], b[1], x), t), [0, rise, 0]);
      const name = "service" + String(i);
      put(
        name,
        "panel",
        "body",
        top(0.48, 0.39, 0.004),
        i === 9 ? "rim" : "plate",
        (s) => {
          const low = i === 9 ? 0.227 : 0.11,
            high = i === 9 ? 0.773 : 0.89;
          s.sheet(
            up,
            top(low, 0.05, 0.004),
            top(high, 0.05, 0.004),
            top(high, 0.73, 0.004),
            top(low, 0.73, 0.004),
          );
        },
        1,
      );
      put(
        name + ".line",
        "rib",
        name,
        top(0.5, 0.045, 0.008),
        "iron",
        (s) => {
          s.sheet(
            up,
            top(0.025, 0.012, 0.008),
            top(0.975, 0.012, 0.008),
            top(0.975, 0.036, 0.008),
            top(0.025, 0.036, 0.008),
          );
        },
        0,
      );
      if (i !== 9)
        put(
          name + ".fixing",
          "hatch",
          name,
          top(0.337, 0.145, 0.008),
          "rim",
          (s) => {
            for (const x of [0.188, 0.755])
              s.sheet(
                up,
                top(x, 0.153, 0.008),
                top(x + 0.046, 0.153, 0.008),
                top(x + 0.046, 0.179, 0.008),
                top(x, 0.179, 0.008),
              );
          },
          0,
        );
    }
    put(
      "spine",
      "hatch",
      "body",
      point(0, 0.86, -3.183),
      "iron",
      (s) => {
        s.box(point(0, 0.86, -3.183), [0.963, 0.057, 2.083]);
      },
      1,
    );
    for (const [index, z] of [-3.828, -3.178, -2.562].entries()) {
      const id = "spine.fan" + String(index);
      put(
        id,
        "duct",
        "spine",
        point(0, 0.914, z),
        "plate",
        (s) => {
          s.tube(point(0, 0.888, z), point(0, 0.947, z), 0.277, 0.24, s.n(20, 12, 6));
          s.ring(point(0, 0.949, z), across, mul(front, -1), 0.2, 0.107, s.n(20, 12, 6));
        },
        1,
      );
      put(
        id + ".rim",
        "rib",
        id,
        point(0, 0.953, z),
        "black",
        (s) => {
          s.ring(point(0, 0.953, z), across, mul(front, -1), 0.221, 0.126, 20);
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            s.tube(
              point(0, 0.96, z),
              point(0.17 * Math.cos(a), 0.96, z + 0.17 * Math.sin(a)),
              0.015,
              0.012,
              6,
            );
          }
        },
        0,
      );
    }
    for (const x of [-0.398, 0.398])
      put(
        x < 0 ? "spine.a" : "spine.b",
        "duct",
        "spine",
        point(x, 0.918, -3.15),
        "plate",
        (s) => {
          s.tube(point(x, 0.918, -4.08), point(x, 0.918, -2.26), 0.035, 0.035, 8);
        },
        1,
      );
  }
  // The socket is not a painted circle or a hidden mesh under the visitor.
  // Replace the entire roof span with four strips so an empty berth is open
  // even on the distant model. No droid geometry belongs to this provider.
  const { half, aft, fore, lip, floor } = f.bay;
  const roof = (x: number, z: number): Vec3 => [x, lip[1], z];
  const bed = (x: number, z: number): Vec3 => [x, floor[1], z];
  put("socket.lip", "hatch", "body", lip, "hull", (s) => {
    const a = station(1),
      b = station(2);
    const left = a[0][0],
      right = a[1][0];
    s.sheet(up, a[0], a[1], roof(right, aft), roof(left, aft));
    s.sheet(up, roof(left, fore), roof(right, fore), b[1], b[0]);
    for (const side of sides) {
      const inner = side * half,
        outer = side * right;
      s.sheet(up, roof(inner, aft), roof(outer, aft), roof(outer, fore), roof(inner, fore));
    }
  });
  put("socket", "socket", "body", floor, "iron", (s) => {
    s.sheet(up, bed(-half, aft), bed(half, aft), bed(half, fore), bed(-half, fore));
    for (const side of sides) {
      const x = side * half,
        z = side < 0 ? aft : fore;
      s.sheet(mul(across, -side), bed(x, aft), bed(x, fore), roof(x, fore), roof(x, aft));
      s.sheet(mul(front, -side), bed(-half, z), bed(half, z), roof(half, z), roof(-half, z));
    }
  });
  if (!p.collar) return;
  // Removable surround: the launch hatch narrows the real rectangular
  // service aperture to the resident head. Its underside clears the highest
  // standard shoulders (85 mm above lip) without cutting into the visitor.
  // Only plates and an open ring here, no surrogate dome.
  const raised = add(lip, [0, 0.091, 0]);
  put("socket.shroud", "hatch", "socket", raised, "plate", (s) => {
    const n = s.n(32, 20, 12);
    // Use counts divisible by four and samples at the 45° corners. Rays
    // through a unit square reach its sides at 1/max(|cos|, |sin|); scaling
    // that square gives the exact edge of the rectangular cut-out.
    const seam = (i: number) => {
      const a = Math.PI * (0.25 + (2 * i) / n);
      const x = Math.cos(a),
        z = Math.sin(a),
        m = Math.max(Math.abs(x), Math.abs(z));
      const dx = (x * half) / m,
        dz = (z * (fore - aft)) / (2 * m);
      return {
        outer: add(lip, [dx, 0, dz]),
        shoulder: add(raised, [dx * 0.94, 0, dz * 0.96]),
        inner: add(raised, [x * 0.267, 0, z * 0.267]),
        normal: [x, 0, z] as Vec3,
      };
    };
    for (let i = 0; i < n; i++) {
      const a = seam(i),
        b = seam(i + 1);
      s.sheet(a.normal, a.outer, b.outer, b.shoulder, a.shoulder);
      s.sheet(up, a.shoulder, b.shoulder, b.inner, a.inner);
    }
    s.ring(add(raised, [0, 0.007, 0]), across, mul(front, -1), 0.291, 0.266, n);
  });
}
