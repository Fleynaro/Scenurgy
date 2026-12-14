import { block, mapProfile, turned } from "../../../shared/profiles";
import { workshop } from "../workshop";

/** Curved static red-light spine in the ceiling. Draws can be repeated above
 * a row, placed independently or omitted. It has no animated path or payload. */
export const festoon = workshop(
  "festoon",
  "Broadside · illuminated festoon",
  "Curved two-rail ceiling ornament with individually marked red lenses.",
  {
    run: [3.12, 1.95, 6, 0.01, "Horizontal reach (m)"],
    rise: [6.02, 3.1, 9.2, 0.01, "Rise to soffit (m)"],
    width: [1.32, 0.97, 1.55, 0.01, "Arc breadth (m)"],
    depth: [0.61, 0.47, 0.84, 0.01, "Web depth (m)"],
    modules: [18, 6, 32, 1, "Marker stations"],
    apertures: [3, 1, 6, 1, "Bright slits per station"],
    fillRatio: [0.72, 0.36, 0.89, 0.01, "Marker / angular pitch"],
    bands: [3, 2, 5, 1, "Parallel outer strips"],
    brace: [true, "Lateral guard wires"],
    lipScale: [0.12, 0.07, 0.18, 0.01, "Edge / breadth"],
  },
  {
    steel: 0x504e51,
    lip: 0x858180,
    dull: 0x302f37,
    shadow: 0x13141a,
    enamel: 0x39282c,
    crimson: 0xe20d28,
  },
  [
    ["Carmine run", "Charcoal side rails framing a dense red light rhythm.", {}],
    [
      "Short arcade",
      "Compact brass-edged arc with widely spaced light bars.",
      {
        run: 2.22,
        rise: 3.55,
        modules: 9,
        apertures: 2,
        bands: 4,
        lip: 0xcba25b,
        crimson: 0xff972c,
      },
    ],
    [
      "Cool chain",
      "Long slender arc with cyan marks.",
      {
        run: 5.57,
        rise: 7.32,
        width: 1.08,
        depth: 0.49,
        modules: 24,
        apertures: 5,
        brace: false,
        crimson: 0x14cfe9,
        steel: 0x536983,
      },
    ],
  ],
  (d, p) => {
    const b = p.width / 2,
      t = p.depth / 2,
      span = p.run,
      rise = p.rise;
    const bendSteps = d.samples(24, 40, 64);
    const hoop = (u: number, v: number, lo: number, hi: number) => ({
      bend: true,
      rows: Array.from({ length: bendSteps + 1 }, (_, k) => {
        const a = (Math.PI * k) / (2 * bendSteps);
        // Parallel elliptical rails all touch the lower X=0 and upper Y=rise
        // planes. No rail sticks out through either mounting surface.
        const point = (offset: number, z: number): readonly [number, number, number] => [
          (span + offset) * Math.sin(a),
          rise - (rise + offset) * Math.cos(a),
          z,
        ];
        return [point(u, lo), point(v, lo), point(v, hi), point(u, hi)];
      }),
    });
    d.group("frame", "arch");
    d.add("frame.start", "foot", "steel", block(0.092, 0, 0, 0.184, 0.88, p.width, 0.12), {
      solid: true,
    });
    d.add("frame.top", "hanger", "steel", block(span, rise - 0.085, 0, 0.94, 0.17, p.width, 0.14), {
      solid: true,
    });
    d.seat([span, rise, 0]);
    d.add("frame.web", "web", "shadow", hoop(-0.4 * t, 0.68 * t, -0.77 * b, 0.77 * b), {
      solid: true,
    });
    for (const side of [-1, 1]) {
      const a = side * b;
      d.add(
        "frame.edge" + String(side),
        "rail",
        "steel",
        hoop(0.64 * t, t, a * (1 - 2 * p.lipScale), a),
        { solid: true },
      );
      d.add("frame.lip" + String(side), "edge", "lip", hoop(0.81 * t, 0.93 * t, a, a * 1.04), {
        last: 1,
      });
      if (p.brace) {
        for (const i of [0, 1]) {
          const q = i === 0 ? -0.76 : 0.34;
          d.add(
            "frame.wire" + String(side) + "x" + String(i),
            "rail",
            "dull",
            hoop(t * q, t * (q + 0.104), a * 0.92, a * 0.984),
            { last: 1 },
          );
        }
      }
    }
    for (let j = 0; j < p.bands; j++) {
      const z = b * (-0.65 + (1.3 * j) / (p.bands - 1));
      d.add(
        "frame.runner" + String(j),
        "rail",
        "enamel",
        hoop(0.68 * t, 0.89 * t, z - 0.03, z + 0.03),
      );
    }
    // A pair of short empty shoulders reserves the two flanges. Markers are
    // placed in normalized angle, with width proportional to the local chord.
    const step = (Math.PI / 2 - 0.19) / p.modules;
    for (let i = 0; i < p.modules; i++) {
      const a = 0.095 + (i + 0.5) * step,
        cos = Math.cos(a),
        sin = Math.sin(a);
      const x = span * sin,
        y = rise * (1 - cos),
        name = "pod" + String(i);
      const pitch =
        Math.min(p.depth * 1.42, 2 * Math.sin(step / 2) * Math.hypot(span * cos, rise * sin)) *
        p.fillRatio;
      const along = (u: number, v: number, z: number): readonly [number, number, number] => [
        x + u * cos + v * sin,
        y + u * sin - v * cos,
        z,
      ];
      // The outside ends of each pod carry the tiny red insets. Their meaning
      // is purely optical, so neither additional collision nor point lights.
      d.group(name, "carrier", [x, y, 0]);
      d.add(
        name + ".body",
        "case",
        "dull",
        mapProfile(
          turned(
            [
              [-0.88 * b, pitch * 0.47, t * 0.77],
              [0.88 * b, pitch * 0.47, t * 0.77],
            ],
            d.samples(12, 24, 40),
          ),
          ([u, z, v]) => along(u, v, z),
        ),
      );
      for (const s of [-1, 1]) {
        const id = String(s),
          z = s * 0.82 * b;
        const plate = (u: number, v: number, zz: number, w: number, h: number, th: number) =>
          mapProfile(block(u, v, zz, w, h, th), ([U, V, Z]) => along(U, V, Z));
        d.add(name + ".tab" + id, "tab", "shadow", plate(0, -0.26 * t, z, pitch, 1.21 * t, 0.079));
        for (let k = 0; k < p.apertures; k++) {
          const w = (pitch * 0.86) / p.apertures;
          d.add(
            name + ".lamp" + id + "x" + String(k),
            "light",
            "crimson",
            plate(
              (k - (p.apertures - 1) / 2) * w,
              -0.42 * t,
              z + s * 0.058,
              0.64 * w,
              0.68 * t,
              0.045,
            ),
            { last: 1 },
          );
        }
        d.add(
          name + ".marker" + id,
          "marker",
          "crimson",
          plate(0, 0.55 * t, z + s * 0.094, pitch * 0.72, 0.219 * t, 0.035),
        );
      }
      d.add(
        name + ".line",
        "stripe",
        "crimson",
        mapProfile(block(0, -0.934 * t, 0, pitch * 0.27, 0.06, b * 1.56), ([u, v, z]) =>
          along(u, v, z),
        ),
        { last: 1 },
      );
    }
  },
);
