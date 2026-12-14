import { station } from "./surfaces";
import type { Vec3 } from "@scenurgy/contracts";
import {
  type Drawing,
  type Metal,
  up,
  front,
  add,
  mul,
  sub,
  lerp,
  hand,
  sides,
  sill,
  mid,
} from "./surfaces";

/** @param d - Owner. Join two different cross sections: the shallow red,
 * almost elliptical saucer and the deep tapered green spine. The centre of
 * the skirt is absent under the brow. A black stripe on a solid shell would
 * not provide a clear path from the bottom of the ramp to the hold. */
export function shell(d: Drawing) {
  const { p } = d;
  // Ring stations: z, fraction of beam, crown elevation. Broken tangents
  // near each shoulder retain the squashed, almost straight middle of the rim.
  const skirt = [
    [-9, 0.028, 0.78],
    [-8.91, 0.19, 0.9],
    [-8.57, 0.35, 1.21],
    [-7.8, 0.55, 1.97],
    [-6.8, 0.73, 2.62],
    [-5.6, 0.87, 3.04],
    [-4.2, 0.963, 3.39],
    [-2.9, 1, 3.64],
    [-0.2, 0.997, 3.68],
    [1.8, 0.962, 3.66],
    [3.5, 0.92, 3.47],
    [sill, 0.88, 3.17],
    [5.86, 0.79, 2.62],
    [7.1, 0.676, 2.05],
    [8.14, 0.54, 1.46],
    [9.02, 0.382, 0.94],
    [9.36, 0.316, 0.79],
  ] as const;
  const radius = p.beam / 2,
    rim = 0.42 + p.rimHeight,
    channel = p.width / 2 + 0.15;
  const half = (i: number) => radius * station(skirt, i)[1];
  // A quarter ellipse has a horizontal tangent at the crown and a vertical
  // outer wall. Change centre before the gate, where the flange disappears
  // under the side of the green shell, not on a visible rim seam.
  function arch(side: number, i: number, t: number): Vec3 {
    const [z, , high] = station(skirt, i),
      cut = z >= sill ? channel : z >= -5.6 ? 2.18 : z >= -6.8 ? 1.19 : 0;
    const a = t * Math.PI * 0.5;
    return [side * lerp(cut, half(i), Math.sin(a)), lerp(rim, high, Math.cos(a)), z];
  }
  const keel = (side: number, i: number): Vec3 => [side * half(i), 0.42, station(skirt, i)[0]];
  d.put("body", "hull", undefined, [0, 0, 0], "dark", (s) => {
    // Lower skin stops just before the ramp intersects the base. Keep
    // each side of the notch separate so the apron never emerges through it.
    for (let i = 0; i < skirt.length - 1; i++) {
      const z = station(skirt, i)[0],
        end = station(skirt, i + 1)[0];
      for (const side of sides) {
        const x = side * (z >= sill ? channel : 0);
        s.sheet([0, -1, 0], [x, 0.42, z], keel(side, i), keel(side, i + 1), [x, 0.42, end]);
        if (z >= sill)
          s.sheet([-side, 0, 0], [x, 0.42, z], arch(side, i, 0), arch(side, i + 1, 0), [
            x,
            0.42,
            end,
          ]);
      }
    }
    // Narrow cut-off at either end instead of a numerically singular pole.
    for (const i of [0, skirt.length - 1])
      for (const side of sides) {
        const x = i ? side * channel : 0,
          n = s.n(10, 6, 3);
        const centre: Vec3 = [x, 0.42, station(skirt, i)[0]],
          out = mul(front, i ? 1 : -1);
        for (let j = 0; j < n; j++)
          s.sheet(out, centre, arch(side, i, j / n), arch(side, i, (j + 1) / n));
        s.sheet(out, centre, arch(side, i, 1), keel(side, i));
      }
  });
  // Defend the belly while leaving a real recess between the returns. The
  // boarded deck is above these proxies; no full bounding-box collider.
  d.solid("body", [0, 0.67, -1.21], [5.8, 0.46, 10.95]);
  for (const side of sides) {
    const name = hand(side) + ".skirt";
    d.put(name, "skirt", "body", arch(side, 7, 0.34), "scarlet", (s) => {
      const n = s.n(13, 8, 4);
      for (let i = 0; i < skirt.length - 1; i++)
        for (let j = 0; j < n; j++) {
          const a = arch(side, i, j / n),
            b = arch(side, i, (j + 1) / n),
            c = arch(side, i + 1, (j + 1) / n),
            e = arch(side, i + 1, j / n);
          const slope = (station(skirt, i)[2] - station(skirt, i + 1)[2]) / (e[2] - a[2]);
          const normal = (t: number): Vec3 => [
            side * Math.sin((t * Math.PI) / 2),
            Math.cos((t * Math.PI) / 2),
            slope,
          ];
          s.sheet(normal((j + 0.5) / n), a, b, c, e, (v) =>
            normal((v === a || v === e ? j : j + 1) / n),
          );
        }
    });
    d.put(name + ".lip", "rim", name, keel(side, 7), "ivory", (s) => {
      for (let i = 0; i < skirt.length - 1; i++)
        s.sheet(
          [side, 0, 0],
          keel(side, i),
          keel(side, i + 1),
          arch(side, i + 1, 1),
          arch(side, i, 1),
        );
    });
    if (p.panels) {
      d.put(
        name + ".service",
        "vent",
        name,
        arch(side, 10, 0.685),
        "dark",
        (s) => {
          // Slatted access hatch on the exposed quarter panel, above the lip.
          for (let j = 0; j < 7; j++) {
            const h = 0.56 + j * 0.029;
            const at = (t: number, z: number) => {
              const a = arch(side, 10, t),
                b = arch(side, 11, t);
              return add(add(a, mul(sub(b, a), z)), [side * 0.019, 0.019, 0]);
            };
            s.sheet(
              [side, 1, 0],
              at(h, 0.14),
              at(h, 0.87),
              at(h + 0.018, 0.87),
              at(h + 0.018, 0.14),
            );
          }
        },
        1,
      );
    }
    // Numbered service joints follow the same ellipse instead of using a
    // flat decal plane which floats above the curved hull when beam changes.
    if (p.panels)
      for (const i of [3, 5, 7, 9, 10, 12, 14]) {
        d.put(
          name + ".join" + String(i),
          "seam",
          name,
          arch(side, i, 0.65),
          "dark",
          (s) => {
            const n = s.n(13, 8, 4),
              edge = (j: number, z: number) => add(arch(side, i, j / n), [side * 0.009, 0.009, z]);
            for (let j = 0; j < n; j++)
              s.sheet(
                [side, 1, 0],
                edge(j, -0.013),
                edge(j, 0.013),
                edge(j + 1, 0.013),
                edge(j + 1, -0.013),
              );
          },
          1,
        );
      }
    // Exposed primer chips cluster at the replaceable skirt lip. Use the
    // local chart instead of writing darkening or highlights into a texture.
    if (p.panels && p.wear > 0)
      d.put(
        name + ".primer",
        "skin",
        name,
        arch(side, 11, 0.91),
        "ivory",
        (s) => {
          // Deterministic station-local stream leaves old flakes unchanged as
          // the wear budget increases. At zero wear the owner itself is absent.
          let seed = side > 0 ? 13 : 937;
          const sample = () => {
            seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
            return seed / 4294967296;
          };
          for (let j = 0; j < Math.ceil(p.wear * 1.38); j++) {
            const i = 2 + Math.floor(sample() * 13),
              u = sample() * 0.904,
              h = 0.845 + sample() * 0.136,
              w = 0.012 + 0.078 * sample(),
              height = 0.008 + 0.021 * sample();
            const point = (t: number, k: number) => {
              const a = arch(side, i, t),
                b = arch(side, i + 1, t);
              return add(add(a, mul(sub(b, a), k)), [side * 0.015, 0.006, 0]);
            };
            s.sheet(
              [side, 0.32, 0],
              point(h, u),
              point(h + height, u + 0.006),
              point(h + height * 0.4, u + w),
              point(h - 0.004, u + w * 0.7),
            );
          }
        },
        0,
      );
    // Fill the taper ahead of the prow but never bridge the centre notch.
    d.solid(name, [side * 3.13, 1.19, -0.1], [1.58, 1.45, 9.5]);
  }
  spine(d);
}

/** @param d - Drawing. Cross sections are [z, half width, top, shoulder
 * centre, sill height, half glass angle]. Final three sections taper with
 * the selected prow. Radii change with station, never by scaling the glass
 * independently of its sill; shared samples define the sealing boundary. */
function spine(d: Drawing) {
  const { p, f } = d,
    tip = p.noseWidth / 2;
  const rows = [
    [-7.72, 0.51, 2.57, 2.18, 1.72, 0.12],
    [-7.4, 1.03, 3.54, 2.34, 1.79, 0.27],
    [-6.75, 1.66, 5.02, 2.98, 1.91, 0.43],
    [-6.13, 2.07, 6.11, 3.58, 2.05, 0.265],
    [-5.37, 2.36, 6.93, 4.02, 2.21, 0.577],
    [-4.4, 2.57, 7.43, 4.4, 2.32, 0.72],
    [-3.23, 2.66, 7.77, 4.51, 2.38, 0.75],
    [-1.8, 2.65, 7.9, 4.72, 2.49, 0.72],
    [-0.47, 2.58, 7.91, 4.76, 2.57, 0.662],
    [0.37, 2.52, 7.9, 4.84, 2.63, 0.478],
    [0.94, 2.49, 7.89, 4.85, 2.68, 0.53],
    [2.54, 2.37, 7.86, 4.97, 2.79, 0.51],
    [sill, 2.19, 7.81, 5.33, 4.15, 0.47],
    [sill + p.stem * 0.14, 1.99, 7.78, 5.68, 4.79, 0.46],
    [sill + p.stem * 0.57, lerp(1.91, tip, 0.55), 7.71, 6.12, 5.04, 0.43],
    [f.nose - 1.28, tip + 0.2, 7.69, 6.6, 5.35, 0.42],
    [f.nose, tip, 7.665, 6.84, 5.49, 0.4],
  ] as const;
  const angle = (i: number) => (station(rows, i)[5] * p.hoodWidth) / 100;
  const section = (side: number, i: number, t: number): Vec3 => {
    const [z, r, h, cy] = station(rows, i);
    return [side * r * Math.sin(t), cy + (h - cy) * Math.cos(t), z];
  };
  const bottom = (side: number, i: number): Vec3 => {
    const [z, r, , , y] = station(rows, i);
    return [side * r * 0.971, y, z];
  };
  const quarter = Math.PI / 2;
  for (const side of sides) {
    const name = hand(side) + ".spine";
    // Sample the central glass and side fairing separately; both contain
    // their terminal station. This is topology, not a dark patch over steel.
    const arch = (s: Metal, i: number, glassBand: boolean) => {
      const n = glassBand ? s.n(7, 5, 3) : s.n(9, 5, 3);
      const theta = (k: number, t: number) =>
        glassBand ? angle(k) * t : lerp(angle(k), quarter, t);
      const at = (k: number, j: number) => section(side, k, theta(k, j / n));
      for (let j = 0; j < n; j++) {
        const a = at(i, j),
          b = at(i, j + 1),
          c = at(i + 1, j + 1),
          e = at(i + 1, j);
        const norm = (k: number, h: number): Vec3 => {
          const t = theta(k, h / n),
            lo = Math.max(0, k - 1),
            hi = Math.min(rows.length - 1, k + 1);
          const v = sub(at(hi, h), at(lo, h));
          const nx =
              (side * Math.sin(t) * (station(rows, k)[2] - station(rows, k)[3])) /
              station(rows, k)[1],
            ny = Math.cos(t);
          // A longitudinal tangent v and transverse normal (nx,ny) imply
          // n.z=-(nx*vx+ny*vy)/vz by orthogonality.
          return [nx, ny, -(nx * v[0] + ny * v[1]) / v[2]];
        };
        s.sheet(norm(i, j + 0.5), a, b, c, e, (v) =>
          norm(v === a || v === b ? i : i + 1, v === a || v === e ? j : j + 1),
        );
      }
    };
    d.put(name, "cowl", "body", section(side, 9, 1), "sage", (s) => {
      for (let i = 0; i < rows.length - 1; i++) {
        if (i < 3 || i >= 9) arch(s, i, true);
        arch(s, i, false);
        s.sheet(
          [side, 0, 0],
          section(side, i, quarter),
          bottom(side, i),
          bottom(side, i + 1),
          section(side, i + 1, quarter),
        );
        if (i >= 12 || i < 2)
          s.sheet(
            [0, -1, 0],
            bottom(side, i),
            bottom(side, i + 1),
            [0, station(rows, i + 1)[4], station(rows, i + 1)[0]],
            [0, station(rows, i)[4], station(rows, i)[0]],
          );
      }
    });
    d.put(name + ".visor", "pane", name, section(side, 6, 0.42), "glass", (s) => {
      for (let i = 3; i < 9; i++) arch(s, i, true);
    });
    d.put(name + ".seal", "hood", name, section(side, 6, angle(6)), "ivory", (s) => {
      const edge = (i: number, t: number) =>
        add(section(side, i, angle(i) + t), [side * 0.014, 0.012, 0]);
      for (let i = 3; i < 9; i++)
        s.sheet([side, 1, 0], edge(i, 0), edge(i, 0.044), edge(i + 1, 0.044), edge(i + 1, 0));
      for (const i of [3, 9]) {
        const n = s.n(7, 5, 3);
        const at = (j: number, z: number) =>
          add(section(side, i, (angle(i) * j) / n), [0, 0.023, z]);
        for (let j = 0; j < n; j++)
          s.sheet(up, at(j, 0), at(j + 1, 0), at(j + 1, 0.083), at(j, 0.083));
      }
    });
    d.put(name + ".cap", "panel", name, bottom(side, 16), "sand", (s) => {
      for (const i of [0, 16]) {
        const centre: Vec3 = [0, station(rows, i)[4], station(rows, i)[0]];
        const n = s.n(14, 10, 6),
          out = mul(front, i === 0 ? -1 : 1);
        for (let j = 0; j < n; j++)
          s.sheet(
            out,
            centre,
            section(side, i, (quarter * j) / n),
            section(side, i, (quarter * (j + 1)) / n),
          );
        s.sheet(out, centre, section(side, i, quarter), bottom(side, i));
      }
    });
    if (p.panels) {
      for (const i of [10, 11, 12, 13, 14, 15]) {
        const a = section(side, i, 0),
          b = section(side, i + 1, 0),
          name1 = name + ".plate" + String(i);
        // Project alternate replacement panels onto the station chart so a
        // long custom nose receives the same narrow borders as a short one.
        d.put(
          name1,
          "skin",
          name,
          mid(a, b),
          i === 13 ? "sand" : i % 2 ? "sage" : "sand",
          (s) => {
            const n = s.n(7, 4, 3);
            const u = i === 13 ? 0.007 : 0.95,
              v = i === 13 ? 0.51 : 1.47;
            const point = (k: number, j: number) => {
              const t = lerp(u, v, j / n);
              return add(section(side, k, t), [side * 0.019 * Math.sin(t), 0.019 * Math.cos(t), 0]);
            };
            for (let j = 0; j < n; j++)
              s.sheet(
                [side, 1, 0],
                point(i, j),
                point(i + 1, j),
                point(i + 1, j + 1),
                point(i, j + 1),
              );
          },
          1,
        );
      }
      // Plate joints wrap around the actual tapered section. The small
      // stand-off keeps the fine trim on top of the nearest coarse facet.
      for (const k of [10, 11, 12, 13, 14, 15]) {
        d.put(
          name + ".joint" + String(k),
          "seam",
          name,
          section(side, k, 0.55),
          "dark",
          (s) => {
            const n = s.n(18, 12, 5);
            const at = (j: number, z: number): Vec3 => {
              const a = (quarter * j) / n;
              return add(section(side, k, a), [0.026 * side * Math.sin(a), 0.026 * Math.cos(a), z]);
            };
            for (let j = 0; j < n; j++)
              s.sheet(
                [side, 1, 0],
                at(j, -0.016),
                at(j, 0.016),
                at(j + 1, 0.016),
                at(j + 1, -0.016),
              );
          },
          1,
        );
      }
      // Access shutters fit the nose width rather than protruding from
      // an independently sized bounding box.
      const x = side * tip * 0.405;
      const cap = name + ".shutter";
      d.box(cap, "panel", name, [x, 6.335, f.nose + 0.012], [tip * 0.682, 1.35, 0.034], "dark", 1);
      d.box(
        cap + ".frame",
        "trim",
        cap,
        [x, 6.419, f.nose + 0.031],
        [tip * 0.59, 1.075, 0.035],
        "sage",
        1,
      );
      for (let i = 0; i < 6; i++)
        d.box(
          cap + ".slot" + String(i),
          "grille",
          cap,
          [x, 6.049 + 0.126 * i, f.nose + 0.055],
          [tip * 0.403, 0.051, 0.029],
          "shadow",
          0,
        );
      for (let j = 0; j < 5; j++) {
        const a = section(side, 11, 1.42),
          b = section(side, 12, 1.42),
          v = add(a, mul(sub(b, a), 0.13 + j * 0.123));
        d.box(
          name + ".slot" + String(j),
          "vent",
          name,
          add(v, [side * 0.018, -0.17, 0]),
          [0.1, 0.49, 0.063],
          "dark",
          0,
        );
      }
    }
    if (p.tips) {
      const x = side * (tip + 0.12),
        q: Vec3 = [x, 6.51, f.nose - 1.61],
        mount = name + ".tip";
      d.rod(
        mount,
        "hub",
        name,
        add(q, [-side * 0.37, 0, 0]),
        add(q, [side * 0.32, 0, 0]),
        0.54,
        "sand",
        2,
        0.41,
      );
      d.rod(
        mount + ".cap",
        "rim",
        mount,
        add(q, [side * 0.28, 0, 0]),
        add(q, [side * 0.4, 0, 0]),
        0.32,
        "dark",
        1,
      );
      for (const j of sides) {
        const a = add(q, [side * 0.29, 0.22, j * 0.145]);
        d.rod(
          mount + (j < 0 ? ".a" : ".b"),
          "strut",
          mount,
          a,
          add(a, [0, 1.62, 0]),
          0.089,
          "dark",
          1,
          0.064,
        );
      }
    }
  }
  d.solid("body", [0, 6.22, sill + p.stem / 2], [1.44, 1.53, p.stem], 0, "prow");
  d.solid("body", [0, 7.77, -1], [2.7, 0.13, 3.18], 0, "visor");
}
