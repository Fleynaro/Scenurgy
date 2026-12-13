import type { Vec3 } from "@scenurgy/contracts";
import { across, front, mul, up, tau } from "../../shared/sheet-metal";
import {
  bow,
  loft,
  mix,
  sides,
  stern,
  tile,
  type Chart,
  type Frame,
  type Put,
  type Station,
} from "./drawing";
import type { AcclamatorControls as P } from "./parameters";

/** @param p - Drawing controls. @param f - Armour surface.
 * @param put - Independent part emitter. The lower chine and the trunk
 * do NOT mirror each other: the stern fin continues behind the two
 * large circular drives, and the red upper trunk stops at the island. */
export function hull(p: P, f: Frame, put: Put) {
  const tail: Station[] = [
    [-376, 10, 9, -50, 0],
    [-297, 19, 16, -60, 15],
    [stern, 31, 27, -61, 33],
    [-125, 44, 36, -40, 28],
  ];
  put("tail", "tail", "body", [0, -14, -295], "plate", (s) => {
    loft(s, tail);
  });
  for (const side of sides) {
    const prefix = side < 0 ? "port" : "starboard";
    // Follow the transom's two slopes independently. Staggered armour
    // breaks up the long aft fin without an extra texture or per-plate draw.
    const out = mul(across, side);
    for (let segment = 0; segment < 2; segment++) {
      const a = tail[segment],
        b = tail[segment + 1];
      if (!a || !b) throw Error("Missing Acclamator tail station");
      const chart: Chart = (u, v, h) => {
        const w = mix(mix(a[1], a[2], v), mix(b[1], b[2], v), u);
        return [side * (w + h), mix(mix(a[3], a[4], v), mix(b[3], b[4], v), u), mix(a[0], b[0], u)];
      };
      const name = prefix + ".fin" + String(segment);
      put(
        name,
        "panel",
        "tail",
        chart(0.5, 0.5, 1),
        "shell",
        (s) => {
          for (let j = 0; j < 3; j++) {
            const boundaries = [0.012, 0.24 + 0.13 * j, 0.81 - 0.06 * j, 0.99];
            for (let i = 0; i < 3; i++) {
              const start = boundaries[i] ?? 0,
                stop = boundaries[i + 1] ?? 1;
              tile(
                s,
                chart,
                out,
                [start, stop - 0.012],
                [(j + 0.035) / 3, (j + 0.98) / 3],
                1.05 + 0.48 * ((i + j) % 3),
                -0.5,
              );
            }
          }
        },
        1,
      );
      put(
        name + ".repair",
        "patch",
        name,
        chart(0.4, 0.6, 2.15),
        "plate",
        (s) => {
          for (let j = 0; j < 3; j++) {
            const start = 0.16 + 0.22 * ((j + segment) % 3);
            tile(s, chart, out, [start, start + 0.12], [(j + 0.48) / 3, (j + 0.85) / 3], 2.45, 1);
          }
        },
        1,
      );
      put(
        name + ".slots",
        "seam",
        name,
        chart(0.6, 0.32, 2.55),
        "joint",
        (s) => {
          for (let j = 0; j < 4; j++) {
            const start = 0.089 + 0.23 * j;
            tile(s, chart, out, [start, start + 0.078], [0.26, 0.28], 2.56);
            tile(s, chart, out, [start + 0.067, start + 0.08], [0.53, 0.59], 2.56);
          }
        },
        0,
      );
    }
  }
  // A hard step at -58, then a flat-topped lower wedge tapering
  // towards the stem. The innermost chine stays entirely inside the
  // wing in plan, even at minimum shoulder and maximum keel breadth.
  const k = p.keelDepth / 100,
    w = p.keelWidth / 100;
  const bottom = (z: number) => -mix(65 * k, 7, (z + 58) / (bow + 58));
  const floor = (z: number) => mix(46 * w, p.bow * 0.47, (z + 58) / (bow + 58));
  const keel: Station[] = [
    [stern, 30, 122, -57 * k, -4],
    [-108, 42 * w, 121, -64 * k, -4],
    [-58, 46 * w, 119, -65 * k, -4],
    [bow, floor(bow), p.bow * 0.88, -7, -3],
  ];
  put("keel", "keel", "body", [0, -34, -24], "plate", (s) => {
    loft(s, keel);
  });
  const under: Chart = (u, z, h) => [u * floor(z), bottom(z) - h, z];
  put("keel.belt", "skin", "keel", under(0, 124, 0), "keel", (s) => {
    tile(s, under, [0, -1, 0], [-0.74, 0.74], [-58, bow], 0.35, 0);
  });
  for (let i = 0; i < 9; i++) {
    const z = -48 + 44 * i;
    put(
      "keel.joint" + String(i),
      "seam",
      "keel.belt",
      under(0, z, 0),
      "rim",
      (s) => {
        tile(s, under, [0, -1, 0], [-0.95, 0.95], [z, z + 1.15], 0.61);
      },
      1,
    );
    for (const side of sides) {
      const u = side * (i % 2 === 0 ? 0.41 : 0.24);
      put(
        "keel.hatch" + String(i) + (side < 0 ? ".a" : ".b"),
        "panel",
        "keel.belt",
        under(u, z + 18, 0),
        "shell",
        (s) => {
          tile(s, under, [0, -1, 0], [u - 0.09, u + 0.09], [z + 7, z + 24], 0.75, 0.35);
        },
        1,
      );
    }
  }
  // A closed raised spine (not a carrier opening). Its top follows
  // exactly one forward deck plane and projects progressively less at the nose.
  const half = (z: number) => mix(30, p.bow * 0.47, (z + 48) / (bow + 48));
  const top = (z: number) => f.skin(0, z, 1) + mix(14, 1, (z + 48) / (bow + 48));
  const cover: Chart = (u, z, h) => [u * half(z), top(z) + h, z];
  put("spine", "spine", "body", cover(0, 131, 0), "spine", (s) => {
    const section = (z: number): Station => [z, half(z) * 1.23, half(z), 0, top(z)];
    loft(s, [section(-48), section(bow)]);
  });
  for (const side of sides) {
    const prefix = side < 0 ? "port" : "starboard";
    const edge: Chart = (u, z, h) => cover(side * u, z, h);
    put(prefix + ".rim", "rail", "spine", edge(0.91, 116, 0), "rim", (s) => {
      tile(s, edge, up, [0.91, 1], [58, bow - 2], 1.8, 0);
    });
    put(
      prefix + ".line",
      "seam",
      "spine",
      edge(0.83, 114, 0),
      "joint",
      (s) => {
        tile(s, edge, up, [0.8, 0.91], [63, bow - 7], 0.17);
      },
      1,
    );
  }
  put("spine.casing", "panel", "spine", cover(0, 24, 0), "spine", (s) => {
    tile(s, cover, up, [-1.1, 1.1], [-25, 98], 5.9, -0.5);
  });
  for (let j = 0; j < 5; j++) {
    const z = -7 + 20 * j;
    put(
      "spine.sill" + String(j),
      "frame",
      "spine.casing",
      cover(0, z, 6),
      "joint",
      (s) => {
        tile(s, cover, up, [-0.84, 0.84], [z, z + 13], 6.08);
      },
      1,
    );
    put(
      "spine.lid" + String(j),
      "panel",
      "spine.casing",
      cover(0, z, 6),
      "spine",
      (s) => {
        tile(s, cover, up, [-0.79, 0.79], [z + 1, z + 11], 6.49, 6.08);
      },
      1,
    );
  }
}

/** @param p - Neck height and rake. @returns Bridge-axis elevation and
 * end stations. The aft shoulder, round nose and terminal tip scale from
 * the same datum, keeping the command pod on its pylon. */
export function bridgeFrame(p: P) {
  return { y: 66 + p.neckHeight, z: -166, r: p.capsuleWidth * 0.5, length: p.capsuleLength };
}
/** @param p - Cockpit and tower dimensions. @param put - Structural and
 * optical owner sink. The foundation is an asymmetric pitched trapezoid,
 * not the paired bridge towers and landing deck of the larger Venator. */
export function island(p: P, put: Put) {
  const { y, z, r, length } = bridgeFrame(p);
  const width = p.islandWidth / 100;
  put("island", "island", "body", [0, 38, -107], "shell", (s) => {
    loft(s, [
      [-239, 45 * width, 38 * width, -5, 26],
      [-191, 89 * width, 55 * width, 8, 61],
      [-88, 84 * width, 54 * width, 15, 59],
      [-57, 66 * width, 47 * width, 14, 49],
      [-9, 52 * width, 37 * width, 12, 31],
    ]);
  });
  put("island.roof", "panel", "island", [0, 61, -143], "plate", (s) => {
    loft(s, [
      [-197, 47 * width, 43 * width, 52, 64],
      [-93, 45 * width, 42 * width, 52, 64],
      [-61, 41 * width, 38 * width, 46, 55],
    ]);
  });
  put("mast", "pylon", "island", [0, (58 + y) / 2, -159], "rim", (s) => {
    loft(s, [
      [-189, 15, 11, 58, y],
      [-152, 14, 11, 58, y],
      [-152 + p.neckRake, 15, 12, 55, 64],
    ]);
  });
  for (const side of sides) {
    const prefix = side < 0 ? "port" : "starboard";
    const out = mul(across, side);
    const neck: Chart = (z, y, h) => [side * (14 + h), y, z];
    put(prefix + ".neck", "panel", "mast", neck(-173, 75, 1), "plate", (s) => {
      tile(s, neck, out, [-187, -161], [64, y - 3], 1.1, -4);
    });
    put(
      prefix + ".neckline",
      "seam",
      "mast",
      neck(-173, 75, 1.3),
      "joint",
      (s) => {
        for (const b of [-184, -165]) tile(s, neck, out, [b, b + 1.25], [65, y - 4], 1.3);
      },
      1,
    );
    put(prefix + ".brace", "frame", "mast", neck(-127, 78, 1.7), "shell", (s) => {
      const a = neck(-154, y - 3, 1.5),
        b = neck(-154 + p.neckRake, 62, 1.5),
        c = neck(-154, 63, 1.5);
      s.sheet(out, a, b, c);
      s.tube(a, b, 1.64, 2.1, s.n(7, 5, 4));
    });
    // Narrow plates sit proud of the upright and repeat on the capsule.
    put(
      prefix + ".neckPads",
      "patch",
      "mast",
      neck(-173, 72, 1.5),
      "shell",
      (s) => {
        tile(s, neck, out, [-182, -178], [68, y - 7], 2.65, 1.1);
        tile(s, neck, out, [-174, -167], [y - 16, y - 8], 2.35, 1.1);
        tile(s, neck, out, [-153, -140], [70, 73], 2.89, -2.1);
        tile(s, neck, out, [-139, -134], [75, 78], 2.9, -2.1);
      },
      0,
    );
    // Stepped cheek plates and bevels read as a set of compartments
    // instead of repeating the triangular outline of the main hull.
    const flank: Chart = (a, b, h) => [side * ((87 - 0.72 * (b - 15)) * width + h), b, a];
    for (let i = 0; i < 5; i++) {
      const a = -186 + 19 * i;
      const name = prefix + ".cheek" + String(i);
      put(
        name,
        "panel",
        "island",
        flank(a + 9, 40, 2),
        i % 2 ? "light" : "plate",
        (s) => {
          tile(s, flank, out, [a, a + 18], [25, 55], 3.2, -3);
        },
        1,
      );
      put(
        name + ".grille",
        "grille",
        name,
        flank(a + 9, 41, 3.66),
        "graphite",
        (s) => {
          for (let j = 0; j < 7; j++)
            tile(s, flank, out, [a + 4, a + 15], [35 + 2 * j, 36 + 2 * j], 3.7);
        },
        0,
      );
    }
    for (let i = 0; i < 4; i++) {
      const x = side * (20 + 4 * i) * width;
      put(
        prefix + ".roof" + String(i),
        "panel",
        "island.roof",
        [x, 65, -142],
        i === 0 ? "joint" : "rim",
        (s) => {
          s.box([x, 64.6, -142], [3.4 * width, 1.45, 83 - i * 8]);
        },
        1,
      );
    }
  }
  // The command pod is lofted around +Z. Its vertical axis is fixed
  // so changing beam does not shift the sill height or tower contacts.
  const station = (t: number) => z + t * length;
  const ring = (t: number, x: number, h: number, a: number): Vec3 => [
    x * r * Math.sin(a),
    y + h * 11 * Math.cos(a),
    station(t),
  ];
  // Stop the nose shell before the panoramic glazing chord, not
  // the curved glazing apex. With only three panes the chord is the
  // limiting case; an overly long nose would poke through the glass.
  const lines = [
    [-0.5, 0.36, 0.33],
    [-0.35, 0.69, 0.64],
    [0.13, 1, 1],
    [0.31, 1, 1],
    [0.405, 0.8, 0.87],
    [0.476, 0.42, 0.55],
  ] as const;
  put("bridge", "cap", "mast", [0, y, z], "shell", (s) => {
    const n = s.n(24, 16, 10);
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n;
      for (const [j, row] of lines.entries()) {
        const left = ring(row[0], row[1], row[2], a),
          right = ring(row[0], row[1], row[2], b);
        const next = lines[j + 1];
        if (next)
          s.sheet(
            [Math.sin(a), Math.cos(a), 0],
            left,
            right,
            ring(next[0], next[1], next[2], b),
            ring(next[0], next[1], next[2], a),
          );
        if (j === 0 || !next)
          s.sheet(mul(front, j === 0 ? -1 : 1), [0, y, station(row[0])], left, right);
      }
    }
  });
  put("bridge.ridge", "cornice", "bridge", [0, y + 8, z - 25], "plate", (s) => {
    s.box([0, y + 7.1, station(-0.17)], [r * 0.54, 3.4, length * 0.63]);
    for (const side of sides)
      s.box([side * r * 0.68, y, station(-0.15)], [r * 0.21, 5, length * 0.59]);
  });
  // Rails sit on the straight aft half, not over the viewing arc.
  put(
    "bridge.spurs",
    "frame",
    "bridge",
    [0, y + 4, station(-0.35)],
    "plate",
    (s) => {
      s.box([0, y + 3.8, station(-0.49)], [0.67 * r, 3.4, length * 0.21]);
      for (const side of sides) {
        for (let i = 0; i < 3; i++) {
          const end = 0.04 - i * 0.04;
          s.tube(
            [side * 0.685 * r, y + (i - 1) * 2.5, station(-0.36)],
            [side * 0.97 * r, y + (i - 1) * 2.5, station(end)],
            0.92,
            1.1,
            s.n(6, 5, 4),
          );
        }
      }
    },
    1,
  );
  // Exterior instrument glass with opaque backing. The windows wrap
  // around the nose in azimuth; each lens owns an independent hit range.
  const pane: Chart = (a, v, h) => [
    (r * 0.9 + h) * Math.sin(a),
    y + v,
    station(0.375) + (0.142 * length + h) * Math.cos(a),
  ];
  put("bridge.brow", "brow", "bridge", pane(0, 0, 0), "graphite", (s) => {
    for (let i = 0; i < p.panes; i++) {
      const a = i / p.panes,
        b = (i + 1) / p.panes;
      tile(s, pane, front, [(a - 0.5) * 2.2, (b - 0.5) * 2.2], [-4.9, 2.96], 1.46, -3);
    }
  });
  for (let i = 0; i < p.panes; i++) {
    const a = ((i + 0.055) / p.panes - 0.5) * 2.2,
      b = ((i + 0.945) / p.panes - 0.5) * 2.2;
    put(
      "bridge.window" + String(i),
      "pane",
      "bridge.brow",
      pane((a + b) / 2, -0.7, 2.06),
      "glass",
      (s) => {
        tile(s, pane, front, [a, b], [-3.65, 1.88], 1.86);
      },
    );
  }
}
