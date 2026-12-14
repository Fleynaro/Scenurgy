import type { Vec3 } from "@scenurgy/contracts";
import { across, front, up, mul, add } from "../../shared/sheet-metal";
import { astromechBay } from "../../shared/astromech-well";
import { block, pipe, sides, mix, type Frame, type Put } from "./frame";
import type { Arc170Controls } from "./parameters";

/** Separate underside and side rails, not a solid loft through the cabins.
 * Only the beak ahead of the pilot is closed from shoulder to shoulder.
 * @param p - Beak and markings. @param f - Shared frame. @param put - Cut list. */
export function hull(p: Arc170Controls, f: Frame, put: Put) {
  const { at, beam } = f;
  put("keel", "keel", undefined, at(0, -0.76, -1.15), "shell", (m) => {
    // Constant eight-sided undertray supports both cockpits and the well.
    const rings = [
      [-5.69, 0.89, -0.53, -0.88],
      [-4.84, beam, -0.39, -1.06],
      [-2.05, beam, -0.46, -1.26],
      [0.58, beam, -0.48, -1.02],
      [3.16, 0.9, -0.5, -0.84],
    ] as const;
    for (let j = 0; j < rings.length - 1; j++) {
      const row = (i: number, d: number, t: number) => {
        const [z, b, y, base] = rings[i] ?? rings[0];
        return at(d * b * (1 - 0.49 * t), y + (base - y) * t, z);
      };
      for (const d of sides)
        m.sheet([d, -1, 0], row(j, d, 0), row(j, d, 1), row(j + 1, d, 1), row(j + 1, d, 0));
      m.sheet([0, -1, 0], row(j, -1, 1), row(j, 1, 1), row(j + 1, 1, 1), row(j + 1, -1, 1));
      m.sheet(up, row(j, -1, 0), row(j, 1, 0), row(j + 1, 1, 0), row(j + 1, -1, 0));
    }
    m.sheet(
      [0, 0, -1],
      at(-0.89, -0.53, -5.69),
      at(0.89, -0.53, -5.69),
      at(0.454, -0.88, -5.69),
      at(-0.454, -0.88, -5.69),
    );
  });
  for (const s of f.stations) {
    block(put, s.id + ".floor", "bath", "keel", "dark", at(0, s.y - 0.845, s.z), [
      1.54,
      0.086,
      2 * s.half,
    ]);
    // Recess the upper face 16 mm beneath the coaming: a coplanar bulkhead
    // top would cause depth shimmer when inspecting an open cockpit.
    for (const side of sides)
      block(
        put,
        s.id + ".bulkhead" + String(side + 1),
        "brace",
        s.id + ".floor",
        "graphite",
        at(0, (s.y - 0.516) / 2, s.z + side * (s.half - 0.035)),
        [1.57, s.y + 0.484, 0.07],
      );
  }
  block(put, "step", "brace", "keel", "ivory", at(0, 0.179, 0.5), [1.74, 1.34, 0.16]);
  // Flattened flanks are faceted where panels change, not subdivided by
  // artificial shadows. Red band size reshapes the individual panel edges.
  const stations = [
    [-5.69, 0.89, 0.49, -0.53],
    [-5.07, beam, 0.78, -0.42],
    [-3.09, beam, 0.78, -0.41],
    [-2.97, beam, 0.98, -0.42],
    [-2.22, beam, 0.98, -0.45],
    [-2.02, beam, 0.84, -0.46],
    [0.42, beam, 0.84, -0.48],
    [0.58, beam, 0.46, -0.48],
    [1.13, 1.21, 0.46, -0.495],
    [3.16, 0.9, 0.46, -0.5],
  ] as const;
  for (const d of sides) {
    const key = d < 0 ? "left" : "right";
    const row = (i: number, j: number) => {
      const [z, b, y, base] = stations[i] ?? stations[0],
        t = p.stripe / 100;
      return (
        [
          at(d * 0.73, base, z),
          at(d * 0.73, y - 0.009, z),
          at(d * 0.87, y, z),
          at(d * b, y - 0.225, z),
          at(d * b, y - 0.225 - 0.387 * t, z),
          at(d * b, base, z),
        ][j] ?? at(0, base, z)
      );
    };
    for (const stripe of [false, true]) {
      const id = key + (stripe ? ".paint" : ".side");
      put(
        id,
        stripe ? "stripe" : "cheek",
        "keel",
        at(d * beam, -0.103, 0),
        stripe && p.markings ? "accent" : "ivory",
        (m) => {
          for (let i = 0; i < stations.length - 1; i++)
            for (let j = 0; j < 5; j++) {
              if ((j === 3 && i >= 6) !== stripe) continue;
              m.sheet(
                j === 0 ? [-d, 0, 0] : j < 3 ? [0, 1, 0] : [d, 0, 0],
                row(i, j),
                row(i, j + 1),
                row(i + 1, j + 1),
                row(i + 1, j),
              );
            }
        },
      );
    }
    for (let i = 0; i < p.hatches; i++) {
      const z = -4.84 + (2.46 * i) / p.hatches;
      block(
        put,
        key + ".port" + String(i),
        "skin",
        key + ".side",
        i % 3 === 0 ? "accent" : "shell",
        at(d * (beam + 0.007), 0.12, z),
        [0.024, 0.354, 1.93 / p.hatches],
        1,
      );
      block(
        put,
        key + ".seam" + String(i),
        "seam",
        key + ".port" + String(i),
        "graphite",
        at(d * (beam + 0.021), 0.174, z),
        [0.01, 0.026, 1.09 / p.hatches],
        0,
      );
    }
    put(
      key + ".pennant",
      "stripe",
      key + ".side",
      at(d * 1.05, 0.45, -5.33),
      p.markings ? "accent" : "shell",
      (m) => {
        const c = (i: number, u: number, v: number) =>
          mix(mix(row(0, 2), row(0, 3), u), mix(row(i, 2), row(i, 3), u), v);
        m.sheet(
          up,
          add(c(1, 0.13, 0.22), [0, 0.015, 0]),
          add(c(1, 0.12, 0.92), [0, 0.015, 0]),
          add(c(1, 0.83, 0.92), [0, 0.015, 0]),
        );
      },
    );
  }
  block(put, "aft", "shell", "keel", "shell", at(0, 0.073, -5.374), [1.776, 0.925, 0.627]);
  block(put, "tail", "shell", "keel", "ivory", at(0, -0.218, -4.06), [1.62, 1.087, 1.99]);
  block(put, "tail.deck", "skin", "tail", "shell", at(0, 0.532, -4.069), [1.575, 0.441, 2.005]);
  // A stepped tail fairing bridges the blister sill to the lower tray.
  put("aft.shroud", "skin", "aft", at(0, 0.633, -5.383), "ivory", (m) => {
    m.sheet(
      up,
      at(-0.795, 0.775, -5.054),
      at(0.795, 0.775, -5.054),
      at(0.736, 0.531, -5.69),
      at(-0.736, 0.531, -5.69),
    );
    for (const d of sides)
      m.sheet(
        [d, 0, 0],
        at(d * 0.795, 0.775, -5.054),
        at(d * 0.736, 0.531, -5.69),
        at(d * 0.795, 0.532, -5.054),
      );
  });
  block(
    put,
    "aft.grille",
    "vent",
    "aft",
    "graphite",
    at(0, 0.052, -5.699),
    [1.55, 0.593, 0.029],
    1,
  );
  for (const d of sides) {
    block(
      put,
      "aft.cover" + String(d + 1),
      "skin",
      "aft",
      "shell",
      at(d * 0.564, 0.046, -5.721),
      [0.372, 0.508, 0.043],
      1,
    );
    block(
      put,
      "aft.marker" + String(d + 1),
      "lamp",
      "aft",
      "red",
      at(d * 0.555, 0.145, -5.752),
      [0.228, 0.042, 0.023],
      0,
    );
    for (let j = 0; j < 4; j++)
      block(
        put,
        "aft.slat" + String(d + 1) + "." + String(j),
        "vane",
        "aft.grille",
        "steel",
        at(d * 0.178, 0.236 - j * 0.121, -5.729),
        [0.316, 0.044, 0.073],
        1,
      );
  }
  // Paired slender antenna silhouettes are fixed decoration.
  for (const d of sides) {
    const id = d < 0 ? "lower" : "upper",
      y = d < 0 ? -0.588 : 0.54;
    pipe(
      put,
      id + ".socket",
      "mount",
      "aft",
      "graphite",
      at(0, y, -5.28),
      at(0, y, -5.91),
      0.19,
      2,
      0.109,
    );
    pipe(
      put,
      id + ".tip",
      "fixture",
      id + ".socket",
      "steel",
      at(0, y, -5.89),
      at(0, y + d * 0.16, -7.25),
      0.064,
      2,
      0.036,
    );
  }
  // Narrow rounded scarf band covers the change in section from the boxy
  // cockpit sill to the beak. A solid cap would clip through the pilot well.
  put("nose.joint", "frame", "keel", at(0, 0.46, 3.16), "cast", (m) => {
    for (const d of sides) {
      m.sheet(
        up,
        at(0, 0.47, 3.131),
        at(0.87 * d, 0.47, 3.131),
        at(0.741 * d, 0.344, 3.355),
        at(0, 0.455, 3.355),
      );
      m.sheet(
        [d, 0, 1],
        at(0.87 * d, 0.47, 3.131),
        at(0.903 * d, 0.232, 3.131),
        at(0.886 * d, 0.211, 3.355),
        at(0.741 * d, 0.344, 3.355),
      );
    }
  });
  nose(p, f, put);
  socket(p, f, put);
}

/** Rounded, drooping nose in measured Z stations; the centre recess and side
 * stripe share the profile so changes in drop never pull them off the skin.
 * @param p - Livery widths. @param f - Drawing frame. @param put - Occurrence writer. */
function nose(p: Arc170Controls, f: Frame, put: Put) {
  const { at } = f;
  // Width, crown, underside. Final tiny cap is finite to avoid a fan of zero-area quads.
  const profile = [
    [3.16, 0.895, 0.46, -0.842],
    [4.19, 0.808, 0.364, -0.84],
    [5.39, 0.704, 0.27, -0.99],
    [5.99, 0.685, 0.135, -1.11],
    [6.49, 0.614, -0.147, -1.224],
    [6.99, 0.477, -0.63, -1.273],
    [7.19, 0.315, -0.895, -1.237],
    [7.25, 0.165, -1.043, -1.196],
  ] as const;
  for (const d of sides) {
    const id = d < 0 ? "port.beak" : "starboard.beak";
    const point = (i: number, j: number) => {
      const [z, w, top, bottom] = profile[i] ?? profile[0],
        drop = ((p.beak - 1.03) * Math.max(0, z - 4.5)) / 2.75;
      const [u, v] = (
        [
          [0, 0],
          [0.41, 0.018],
          [0.78, 0.071],
          [0.991, 0.176],
          [1, 0.176 + p.stripe * 0.0031],
          [0.914, 0.774],
          [0.625, 0.927],
          [0, 1],
        ] as const
      )[j] ?? [0, 1];
      return at(w * d * u, top + (bottom - top) * v - drop, z);
    };
    for (const group of ["ivory", "accent", "shell"] as const)
      put(
        id + "." + group,
        "nose",
        "keel",
        at(d * 0.4, 0, 5),
        p.markings ? group : group === "accent" ? "ivory" : group,
        (m) => {
          for (let i = 0; i < profile.length - 1; i++)
            for (let j = 0; j < 7; j++) {
              const stock = j === 3 || (i >= 3 && j <= 2) ? "accent" : j === 0 ? "shell" : "ivory";
              if (stock !== group) continue;
              m.sheet(
                [d, j < 3 ? 1 : j > 4 ? -1 : 0, 0],
                point(i, j),
                point(i, j + 1),
                point(i + 1, j + 1),
                point(i + 1, j),
              );
            }
          if (group === "shell")
            for (let i = 0; i < 3; i++)
              m.sheet(front, point(7, i), point(7, i + 1), point(7, 6 - i), point(7, 7 - i));
        },
      );
    for (let i = 1; i < 5; i++)
      put(
        id + ".seam" + String(i),
        "seam",
        id + ".ivory",
        point(i, 3),
        "graphite",
        (m) => {
          for (let j = 0; j < 6; j++)
            m.tube(point(i, j), point(i, j + 1), 0.0085, 0.0085, 5, false);
        },
        0,
      );
  }
}

/** Apply the same measured deckMount and collar dimensions as the Y-wing.
 * This floor is above the undertray and clear of both glazed compartments.
 * @param p - Removable neck retainer. @param f - Frame. @param put - Cut list. */
function socket(p: Arc170Controls, f: Frame, put: Put) {
  const { at, lip, floor } = f,
    z = lip[2],
    y = 1.28,
    { halfLength: l, halfWidth: w } = astromechBay;
  block(put, "well", "socket", "keel", "dark", add(floor, [0, -0.036, 0]), [2 * w, 0.072, 2 * l]);
  block(put, "well.base", "spine", "keel", "graphite", at(0, 0.01, z), [1.54, 0.89, 1.22]);
  for (const d of sides) {
    const key = d < 0 ? "port.ledge" : "starboard.ledge";
    // Give the liner actual wall thickness. Coincident faces around the
    // lift opening would flicker against each other in the empty-bay view.
    const liner = 0.024;
    block(put, key, "ledge", "well", "ivory", at((d * (0.82 + w + liner)) / 2, 0.85, z), [
      0.82 - w - liner,
      0.86,
      2 * l,
    ]);
    block(
      put,
      key + ".end",
      "brace",
      "well",
      "shell",
      at(0, 0.85, z + d * (l + 0.075)),
      [1.64, 0.86, 0.15],
    );
    block(
      put,
      key + ".panel",
      "skin",
      key,
      "graphite",
      at(d * 0.818, 1.064, z),
      [0.041, 0.336, 0.493],
      1,
    );
    // Fittings remain outside the insertion envelope even when the droid
    // and both removable neck pieces have been pulled from the fuselage.
    for (const side of sides) {
      const x = d * (w + 0.137),
        a = at(x, y, z + side * 0.202);
      pipe(
        put,
        key + ".pin" + String(side + 1),
        "fixture",
        key,
        "steel",
        a,
        add(a, [0, 0.019, 0]),
        0.04,
        0,
      );
      block(
        put,
        key + ".catch" + String(side + 1),
        "fixture",
        key,
        "graphite",
        at(x, 1.289, z + side * 0.112),
        [0.059, 0.019, 0.073],
        0,
      );
    }
    block(put, key + ".strip", "seam", key, "cast", at(d * (w + liner / 2), 0.85, z), [
      liner,
      0.86,
      2 * l,
    ]);
    // Two removable shutters bridge the wide foot aperture to a close
    // circular neck clearance. The lower shoulders are wider than the neck:
    // hold the collar ABOVE the lip so it never cuts through the side arms.
    if (p.retainer) {
      const hub = at(0, y + 0.096, z);
      put(key + ".collar", "ledge", key, at(d * 0.375, y + 0.096, z), "cast", (m) => {
        // Split at rectangle corners rather than stretching a radial sample
        // across one. The actual tangent (not just the polygon's radius)
        // must clear every head at every LOD, including yawed lens covers.
        const theta = Math.atan2(l, w),
          segments = m.n(6, 4, 3);
        const point = (angle: number, height: number, radius?: number): Vec3 => {
          const c = d * Math.cos(angle),
            s = Math.sin(angle),
            r = radius ?? Math.min(w / Math.abs(c), l / Math.abs(s));
          return at(c * r, y + height, z + s * r);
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
        m.box(at(d * (w + 0.024), y + 0.059, z), [0.05, 0.074, 2 * l]);
        m.box(at((d * w) / 2, y + 0.048, z + d * (l + 0.028)), [w, 0.096, 0.056]);
        m.box(at((d * w) / 2, y + 0.048, z - d * (l + 0.028)), [w, 0.096, 0.056]);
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
    }
  }
}

/** Landing pads follow the actual Y of the lowest deployed radiator.
 * @param f - Flight pose. @param put - Delayed cuts. */
export function landingGear(f: Frame, put: Put) {
  for (const { id, top } of f.feet) {
    const base: Vec3 = [top[0], 0.106, top[2]];
    pipe(put, id + ".post", "leg", "keel", "steel", top, base, 0.103, 2, 0.087);
    pipe(
      put,
      id + ".cuff",
      "band",
      id + ".post",
      "graphite",
      top,
      mix(top, base, 0.5),
      0.158,
      1,
      0.126,
    );
    block(
      put,
      id + ".shoe",
      "shoe",
      id + ".post",
      "graphite",
      [top[0], 0.053, top[2]],
      [0.44, 0.106, 0.596],
    );
  }
}
