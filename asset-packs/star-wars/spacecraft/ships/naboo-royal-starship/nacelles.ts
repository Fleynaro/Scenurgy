import type { Vec3 } from "@scenurgy/contracts";
import type { RoyalControls } from "./parameters";
import type { Add, Skin } from "./skin";
import { mix } from "./skin";

/** @param p - Nacelle placement. @returns Distance from keel to a pod axis
 * and radius. Even at the outermost setting the pod intersects its own foil. */
export function podDimensions(p: RoyalControls) {
  return {
    offset: (((12.28 * p.spread) / 100) * p.beam) / 100,
    radius: (1.78 * p.diameter) / 100,
    axis: 5.74,
  };
}
/** @param p - Normalized assignments. @param add - Catalog or draw visitor.
 * @returns Nothing. The two sides use the same curve but distinct identities.
 * Chrome teardrops and trailing finials are ornamental external silhouettes. */
export function nacelles(p: RoyalControls, add: Add) {
  const { offset, radius, axis } = podDimensions(p);
  const beam = p.beam / 100;
  for (const sign of [-1, 1]) {
    const side = sign > 0 ? "starboard" : "port",
      x = sign * offset;
    const foil = side + ".foil",
      pod = side + ".pod",
      fore = 0.2;
    // Full chord at the wing root blends through the engine, then contracts
    // to a rounded, slightly turned-up tip beyond it. At v=1 the tangent
    // turns rapidly, so sample v=sin(t) to cluster rings there.
    const wing = (u: number, v: number): Vec3 => {
      const s = Math.sin(v * Math.PI * 0.495),
        a = -sign * 2 * Math.PI * u;
      const taper = Math.sqrt(1 - s ** 3);
      return [
        // Stop just short of a collapsed profile but retain exactly 16 m
        // of nominal half-beam, including the narrow closing disc.
        sign * beam * mix(s / Math.sin(Math.PI * 0.495), 5, 16),
        axis - 0.28 + 0.35 * s * s + 0.62 * taper * Math.sin(a),
        -10.5 + (p.sweep - 2.5) * s + 8.2 * taper * Math.cos(a),
      ];
    };
    add({
      name: foil,
      parent: "shell",
      role: "foil",
      finish: "silver",
      centre: [x, axis, -12],
      draw: (m) => {
        const n = m.steps(36, 20, 12);
        m.grid(n, m.steps(16, 10, 5), wing, true);
        for (const v of [0, 1]) {
          const [cx, cy] = wing(0, v),
            z = wing(0.25, v)[2];
          m.disc(n, [cx, cy, z], (u) => wing(v ? u : -u, v));
        }
      },
    });
    // Every longitudinal patch shares a rim sampler with its neighbour.
    // The fixed z limits preserve the overall nose/finial footprint when the
    // director changes pod spacing, diameter or the taper of the finial.
    const ring = (u: number, z: number, r: number): Vec3 => {
      const a = 2 * Math.PI * u;
      return [x + Math.cos(a) * r * radius, axis + Math.sin(a) * r * radius, z];
    };
    const spin = (m: Skin, a: number, b: number, profile: (t: number) => number, steps: number) => {
      m.grid(m.steps(40, 24, 12), steps, (u, v) => ring(u, mix(v, a, b), profile(v)), true);
    };
    add({
      name: pod,
      role: "nacelle",
      parent: foil,
      finish: "silver",
      centre: [x, axis, -10],
      draw: (m) => {
        // Elliptical shoulder, maximum breadth slightly forward of midships.
        spin(
          m,
          -21.5,
          fore,
          (t) => 0.76 + 0.105 * t + 0.22 * Math.sin(Math.PI * t),
          m.steps(19, 10, 5),
        );
      },
    });
    // Slightly bevelled paired bands replace hard unconnected intersections.
    for (const front of [false, true]) {
      const z = front ? fore : -21.5,
        r = front ? 0.865 : 0.76;
      const direction = front ? 1 : -1;
      add({
        name: pod + (front ? ".foreBand" : ".aftBand"),
        role: "collar",
        parent: pod,
        finish: "trim",
        centre: [x, axis, z],
        draw: (m) => {
          const width = 0.37;
          const start = front ? z : z - width;
          spin(
            m,
            start,
            start + width,
            (t) => {
              const f = front ? t : 1 - t;
              return mix(f, r, r - 0.07) + 0.044 * Math.sin(Math.PI * f);
            },
            m.steps(5, 3, 1),
          );
        },
      });
      const base = z + direction * 0.37;
      if (front) {
        add({
          name: pod + ".nose",
          role: "cap",
          parent: pod,
          finish: "silver",
          centre: [x, axis, base + 1],
          draw: (m) => {
            // A shallow ogee cap with a small flat face, not a needle nose.
            spin(
              m,
              base,
              base + 2.32,
              (t) => 0.125 + 0.67 * (1 - t ** 1.6) ** 0.68,
              m.steps(16, 9, 5),
            );
            m.disc(m.steps(40, 24, 12), [x, axis, base + 2.32], (u) => ring(u, base + 2.32, 0.125));
          },
        });
        if (p.runningLights)
          add({
            name: pod + ".light",
            role: "lamp",
            parent: pod + ".nose",
            finish: "light",
            centre: [x, axis, base + 2.33],
            draw: (m) => {
              m.disc(m.steps(20, 12, 8), [x, axis, base + 2.33], (u) =>
                ring(u, base + 2.33, 0.095),
              );
            },
          });
      } else {
        // Reuse the thin annular space between the rear collar and root
        // of the quill. No detached geometry or replacement finial.
        const glowZ = base - 0.012;
        add({
          name: pod + ".drive",
          role: "lamp",
          parent: pod + ".aftBand",
          finish: "light",
          centre: [x, axis, glowZ],
          draw: (m) => {
            m.grid(m.steps(36, 24, 12), 1, (u, v) => ring(u, glowZ, mix(v, 0.698, 0.75)), true);
          },
        });
        add({
          name: pod + ".finial",
          role: "finial",
          parent: pod,
          finish: "silver",
          centre: [x, axis, -30],
          draw: (m) => {
            // A fast initial taper gives way to a long quill. The exponent
            // affects only the middle of the curve; both circular joins stay fixed.
            spin(
              m,
              -38,
              base,
              (t) => 0.018 + 0.24 * t + 0.432 * t ** (6.4 / (p.finial / 100)),
              m.steps(20, 12, 6),
            );
            m.disc(m.steps(40, 24, 12), [x, axis, -38], (u) => ring(-u, -38, 0.018));
          },
        });
      }
    }
  }
}
