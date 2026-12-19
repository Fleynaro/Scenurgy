import { aetherspriteControls, aetherspriteDisplay } from "./live";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { panelFrame } from "../../shared/instrument-face";
import { pressRim } from "./fascia";
import type { Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, sub, front, across } from "../../shared/sheet-metal";
import { block, pipe, sides, type Frame, type Put } from "./frame";
import type { Delta7Controls } from "./parameters";

/** @param p - Optical thickness, rim and pose. @param f - Fixed drawing.
 * @param put - Cut list. One hollow, side-hinged canopy; the upper arc is
 * longer ahead of the pilot than behind the headrest. An elliptical arc
 * of changing height is easier to seal to straight rails than a sphere. */
function bubble(p: Delta7Controls, f: Frame, put: Put) {
  const { at, move, rotate } = f;
  const rim = (0.016 * p.frame) / 100;
  // The crown lies above the nominal seat. Blend to a 22 cm arch at
  // the tail and a 22 mm end cap at the front windscreen seal.
  const height = (z: number) =>
    z < -2.61
      ? p.rise - (p.rise - 0.22) * ((z + 2.61) / 0.55) ** 2
      : p.rise - (p.rise - 0.022) * ((z + 2.61) / 1.23) ** 2;
  const half = (z: number) => 0.463 - 0.038 * ((z + 2.61) / 1.23) ** 2;
  const point = (z: number, v: number) =>
    move(at(half(z) * Math.sin(v), 0.402 + height(z) * Math.cos(v), z));
  // Implicit y = h(z) sqrt(1 - (x / w(z))²). Scale the gradient
  // by cos(theta) to stay finite at both vertical side tangents.
  const normal = (z: number, v: number): Vec3 => {
    const dh = (height(z + 0.0001) - height(z - 0.0001)) / 0.0002,
      dw = (-0.076 * (z + 2.61)) / 1.23 ** 2;
    const s = Math.sin(v),
      c = Math.cos(v),
      r = height(z) / half(z);
    return rotate([r * s, c, -dh * c * c - r * dw * s * s]);
  };
  put("canopy", "pane", "keel", point(-2.61, 0), "glass", (m) => {
    const n = m.n(26, 14, 8),
      k = m.n(20, 11, 6);
    for (let i = 0; i < k; i++) {
      const a = -3.16 + (1.78 * i) / k,
        b = -3.16 + (1.78 * (i + 1)) / k;
      for (let j = 0; j < n; j++) {
        const u = Math.PI * (j / n - 0.5),
          v = Math.PI * ((j + 1) / n - 0.5);
        const q = point(a, u),
          r = point(a, v),
          s = point(b, v),
          t = point(b, u);
        m.sheet(normal((a + b) / 2, (u + v) / 2), q, r, s, t, (vertex) =>
          normal(vertex === q || vertex === r ? a : b, vertex === q || vertex === t ? u : v),
        );
      }
    }
  });
  for (const d of sides) {
    const z = d < 0 ? -3.16 : -1.38,
      id = d < 0 ? "aft" : "front";
    put(id + ".hoop", "frame", "canopy", point(z, 0), "cast", (m) => {
      const n = m.n(20, 11, 6);
      for (let i = 0; i < n; i++) {
        const a = point(z, Math.PI * (i / n - 0.5)),
          b = point(z, Math.PI * ((i + 1) / n - 0.5));
        m.tube(a, b, rim, rim, m.n(8, 5, 4), false);
      }
    });
    // Seal the fore or aft half ellipse as part of the moving shell.
    put(id + ".arch", "pane", "canopy", move(at(0, 0.41, z)), "glass", (m) => {
      const n = m.n(26, 14, 8);
      for (let i = 0; i < n; i++)
        m.sheet(
          mul(front, d),
          move(at(0, 0.402, z)),
          point(z, Math.PI * (i / n - 0.5)),
          point(z, Math.PI * ((i + 1) / n - 0.5)),
        );
    });
    put(id + ".seal", "gasket", "canopy", point(-2.609, (d * Math.PI) / 2), "graphite", (m) => {
      const n = m.n(12, 7, 3);
      for (let i = 0; i < n; i++)
        m.tube(
          point(-3.16 + (1.78 * i) / n, (d * Math.PI) / 2),
          point(-3.16 + (1.78 * (i + 1)) / n, (d * Math.PI) / 2),
          rim,
          rim,
          m.n(8, 6, 4),
          false,
        );
    });
    pipe(
      put,
      id + ".axis",
      "hinge",
      "keel",
      "steel",
      at(0.47, 0.402, z - d * 0.18),
      at(0.47, 0.402, z - d * 0.348),
      0.028,
    );
  }
}

/** @param p - Pitch-independent furnishings and panel illumination.
 * @param f - Seat, eye and sill datums. @param put - Deferred geometry.
 * @param quality - Optional fine presswork for the pilot station.
 * The central tub is never filled by another exterior loft. Its high side
 * return is also the external angular ivory cheek under the glazing. */
export function pilotTub(
  p: Delta7Controls,
  f: Frame,
  put: Put,
  quality: GalleryGeometryQuality = "standard",
) {
  const { at, seat } = f;
  const coat = p.inverse ? "accent" : "ivory",
    mark = p.inverse ? "ivory" : "accent";
  for (const d of sides) {
    const key = d < 0 ? "port" : "starboard";
    const a = (x: number, y: number, z: number) => at(x * d, y, z);
    put(key + ".sill", "shell", "keel", a(0.525, 0.083, -2.27), coat, (m) => {
      const cross = (z: number) => [
        a(0.412, -0.288, z),
        a(0.412, 0.396, z),
        a(0.49, 0.396, z),
        a(0.61, 0.021, z),
        a(0.61, -0.31, z),
      ];
      const fore = cross(-1.38),
        aft = cross(-3.16);
      for (const [i, v] of fore.entries()) {
        const j = (i + 1) % fore.length,
          b = fore[j],
          h = aft[j],
          k = aft[i];
        if (!b || !h || !k) throw Error("Mismatched cockpit profiles");
        m.sheet(sub(mid(v, b), a(0.51, 0.024, -1.38)), v, b, h, k);
        m.sheet(front, a(0.51, 0.024, -1.38), v, b);
        m.sheet([0, 0, -1], a(0.51, 0.024, -3.16), k, h);
      }
    });
    const cheek = (y: number, z: number) => a(0.492 + (0.12 * (0.396 - y)) / 0.375, y, z);
    if (p.markings) {
      put(key + ".bolt", "stripe", key + ".sill", cheek(0.156, -2.0), mark, (m) => {
        m.sheet(
          [d, 0, 0],
          cheek(0.29, -1.383),
          cheek(0.24, -1.383),
          cheek(0.089, -1.874),
          cheek(0.171, -1.818),
        );
        m.sheet([d, 0, 0], cheek(0.171, -1.818), cheek(0.089, -1.874), cheek(0.19, -2.859));
      });
      put(key + ".tail", "trim", key + ".sill", cheek(0.16, -3.08), "brass", (m) => {
        m.sheet(
          [d, 0, 0],
          cheek(0.026, -3.158),
          cheek(0.026, -3.003),
          cheek(0.381, -2.956),
          cheek(0.392, -3.158),
        );
      });
      put(
        key + ".crestRing",
        "seal",
        key + ".sill",
        cheek(0.281, -2.802),
        "cast",
        (m) => {
          const v: Vec3 = [-0.30478 * d, 0.952424, 0];
          m.ring(cheek(0.281, -2.802), v, mul(front, d), 0.073, 0.062, m.n(24, 16, 8));
          m.ring(cheek(0.281, -2.802), v, mul(front, d), 0.026, 0, 8);
          for (let i = 0; i < 8; i++)
            m.ring(
              cheek(0.281, -2.802),
              v,
              mul(front, d),
              0.056,
              0.028,
              1,
              (Math.PI * i) / 4,
              0.256,
            );
        },
        1,
      );
    }
  }
  block(put, "bulkhead", "brace", "keel", "graphite", at(0, 0.049, -1.4), [0.836, 0.68, 0.045]);
  block(put, "tub", "bath", "keel", "dark", at(0, -0.267, -2.27), [0.842, 0.036, 1.76]);
  block(put, "liner", "wall", "keel", "dark", at(0, 0.073, -3.125), [0.831, 0.696, 0.061]);
  // Transverse seals stay with the tub when the shell rolls away.
  block(
    put,
    "forward.gasket",
    "gasket",
    "bulkhead",
    "dark",
    at(0, 0.391, -1.388),
    [0.85, 0.022, 0.042],
  );
  block(put, "rear.gasket", "gasket", "liner", "dark", at(0, 0.397, -3.146), [0.901, 0.019, 0.038]);
  bubble(p, f, put);
  if (!p.interior) return;
  // A seated eye is 702 mm above the compressed pad. Slide moves the
  // upholstered station; the side consoles remain attached to the tub.
  const s = (x: number, y: number, z: number) => add(seat, [x, y, z]);
  block(put, "pilot", "seat", "tub", "graphite", s(0, -0.143, 0.033), [0.531, 0.227, 0.518], 1);
  block(put, "pilot.pad", "cushion", "pilot", "pad", s(0, -0.038, 0), [0.501, 0.076, 0.462], 1);
  block(
    put,
    "pilot.back",
    "pad",
    "pilot",
    "pad",
    s(0, 0.313, -0.237),
    [0.49, 0.663, 0.109],
    1,
    -0.108,
  );
  block(
    put,
    "pilot.rest",
    "pad",
    "pilot",
    "pad",
    s(0, 0.655, -0.204),
    [0.295, 0.132, 0.09],
    1,
    -0.123,
  );
  for (let i = 0; i < 8; i++)
    block(
      put,
      "pilot.piping" + String(i),
      "rib",
      "pilot.back",
      "cast",
      s(0, 0.035 + i * 0.065, -0.151 - i * 0.007),
      [0.345, 0.006, 0.013],
      0,
    );
  for (const d of sides) {
    const id = d < 0 ? "left" : "right",
      x = d * 0.334;
    block(
      put,
      id + ".strap",
      "restraint",
      "pilot.back",
      "graphite",
      s(d * 0.138, 0.301, -0.171),
      [0.049, 0.579, 0.051],
      1,
      -0.106,
    );
    block(
      put,
      id + ".clasp",
      "fixture",
      id + ".strap",
      "steel",
      s(d * 0.138, 0.207, -0.118),
      [0.071, 0.055, 0.024],
      0,
    );
    block(
      put,
      id + ".console",
      "panel",
      "tub",
      "graphite",
      at(x, -0.005, -2.193),
      [0.144, 0.461, 0.965],
      1,
    );
    block(
      put,
      id + ".bank",
      "panel",
      id + ".console",
      "dark",
      at(x, 0.227, -2.173),
      [0.131, 0.014, 0.827],
      1,
    );
    for (let j = 0; j < p.switches; j++) {
      const z = -2.452 + (0.59 * j) / (p.switches - 1);
      block(
        put,
        id + ".switch" + String(j),
        "button",
        id + ".bank",
        "steel",
        at(x - d * 0.026, 0.246, z),
        [0.044, 0.023, 0.034],
        0,
      );
      block(
        put,
        id + ".lamp" + String(j),
        "lamp",
        id + ".bank",
        j % 3 === 0 ? "red" : j % 2 === 0 ? "display" : "amber",
        at(x + d * 0.034, 0.241, z),
        [0.023, 0.018, 0.029],
        1,
      );
    }
    block(
      put,
      id + ".pedal",
      "step",
      "tub",
      "cast",
      at(d * 0.127, -0.142, -1.637),
      [0.152, 0.194, 0.03],
      1,
      0.352,
    );
  }
  // Sloped dashboard. Every lens, bezel and switch shares this local
  // basis so rotating the fascia does not bury the faceplates in metal.
  const precise = quality === "ultra",
    sculpt = precise || quality === "high",
    light = quality === "eco";
  // A taller rim on the original forward-raked slab occluded the
  // lower scales from the authored eye. The furnished replacement
  // tilts upward around the same centre; every switch follows it.
  const pitch = sculpt || p.detailedCockpit ? 0.38 : -0.553,
    c = Math.cos(pitch),
    v = Math.sin(pitch);
  const panel = (x: number, y: number, z: number) =>
    at(x, (p.detailedCockpit ? 0.332 : 0.276) + c * y - v * z, -1.694 + v * y + c * z);
  block(
    put,
    "console",
    "panel",
    "bulkhead",
    "graphite",
    panel(0, 0, 0),
    [0.782, 0.351, 0.128],
    2,
    pitch,
    sculpt
      ? (m) => {
          // One stamped rail per bank, never one draw for each screw.
          for (const x of [-0.235, 0, 0.235]) {
            pressRim(m, panel(x, 0.022, -0.078), panel(x, 0.022, -0.098), precise);
            m.box(panel(x, -0.111, -0.073), [0.209, 0.041, 0.019], pitch);
            m.box(panel(x, 0.14, -0.069), [0.204, 0.018, 0.012], pitch);
          }
        }
      : undefined,
  );
  block(
    put,
    "visor",
    "frame",
    "console",
    "dark",
    panel(0, 0.177, 0.005),
    [0.789, 0.024, 0.135],
    2,
    pitch,
  );
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.235,
      id = "console.display" + String(i);
    block(
      put,
      id,
      "instrument",
      "console",
      "dark",
      panel(x, 0.022, -0.071),
      [0.216, 0.189, 0.021],
      1,
      pitch,
      sculpt
        ? (m) => {
            const face = panelFrame(panel(x, 0.022, -0.0815), panel(x, 0.022, -0.086));
            // The dark outer seal contains the centre dial or adjacent bars.
            // The two inset faces sit behind the illuminated tracks.
            for (const side of sides) {
              face.strip(m, side * 0.1, 0, 0.001, 0.002, 0.144);
              for (const end of sides) {
                const from = face.at(side * 0.102, end * 0.08, 0.014);
                m.tube(
                  from,
                  face.at(side * 0.102, end * 0.08, 0.021),
                  0.0037,
                  0.003,
                  precise ? 10 : 6,
                );
              }
            }
          }
        : undefined,
    );
    if (p.detailedCockpit) aetherspriteDisplay(put,i,panel,pitch,quality);
    else if (i === 1) {
      // A raised concentric navigation dial. The crossbars and discrete
      // ticks are not bitmap pixels; the brass pointer remains opaque.
      const y: Vec3 = [0, c, v];
      put(
        "console.scope",
        "instrument",
        id,
        panel(0, 0.022, -0.085),
        "display",
        (m) => {
          for (const r of [0.024, 0.046, 0.074])
            m.ring(
              panel(0, 0.022, -0.085),
              y,
              across,
              r,
              r - 0.003,
              m.n(precise ? 64 : sculpt ? 48 : light ? 14 : 36, 22, 10),
            );
          if (sculpt) {
            const { strip } = panelFrame(panel(0, 0.022, -0.085), panel(0, 0.022, -0.09));
            // Keep the twelve separate addressable lamp heads clear.
            for (let j = 0; j < 12; j++) {
              const a = (Math.PI * j) / 6;
              for (const tick of precise ? [1, 2, 3] : [2]) {
                const angle = a + (tick * Math.PI) / 24;
                strip(
                  m,
                  0.064 * Math.cos(angle),
                  0.064 * Math.sin(angle),
                  0,
                  tick === 2 ? 0.01 : 0.005,
                  0.0015,
                  angle,
                );
              }
              m.ring(panel(0, 0.022, -0.085), y, across, 0.037, 0.035, precise ? 4 : 2, a, 0.365);
            }
          }
        },
        1,
      );
      for (let j = 0; j < 12; j++) {
        const a = (Math.PI * j) / 6;
        block(
          put,
          "console.tick" + String(j),
          "lamp",
          id,
          j % 3 === 0 ? "amber" : "display",
          panel(Math.cos(a) * 0.084, 0.022 + Math.sin(a) * 0.081, -0.086),
          [0.007, 0.006, 0.006],
          0,
          pitch,
        );
      }
      block(
        put,
        "console.pointer",
        "fixture",
        id,
        "brass",
        panel(0.006, 0.03, -0.087),
        [0.006, 0.107, 0.007],
        0,
        pitch,
        sculpt
          ? (m) => {
              // The plated pivot projects beyond the pointer before the
              // cap begins; no coplanar discs or painted specular highlights.
              m.tube(
                panel(0.006, 0.022, -0.089),
                panel(0.006, 0.022, -0.097),
                0.009,
                0.006,
                precise ? 18 : 10,
              );
              m.ring(panel(0, 0.022, -0.091), y, across, 0.083, 0.077, precise ? 56 : 28);
              m.ring(panel(0.006, 0.022, -0.0973), y, across, 0.003, 0, precise ? 14 : 8);
            }
          : undefined,
      );
    } else {
      for (let j = 0; j < 8; j++) {
        const t = (((j * 5 + i) % 9) + 1) / 10;
        block(
          put,
          id + ".bar" + String(j),
          "lamp",
          id,
          j === 6 ? "amber" : "display",
          panel(x + 0.071 - 0.02 * j, -0.038 + t * 0.061, -0.083),
          [0.012, t * 0.122, 0.005],
          1,
          pitch,
          sculpt
            ? (m) => {
                // Meter head and lower datum share the original lamp's stock.
                const centre = x + 0.071 - 0.02 * j;
                m.box(
                  panel(centre, -0.038 + t * 0.122 + 0.005, -0.084),
                  [0.012, 0.003, 0.004],
                  pitch,
                );
                m.box(panel(centre, -0.046, -0.084), [0.011, 0.003, 0.004], pitch);
                if (precise)
                  for (let i = 0; i < 4; i++)
                    m.box(
                      panel(centre + 0.009, -0.034 + i * 0.027, -0.083),
                      [0.002, 0.004, 0.004],
                      pitch,
                    );
              }
            : undefined,
        );
        block(
          put,
          id + ".dot" + String(j),
          "button",
          id,
          "steel",
          panel(x + 0.071 - 0.02 * j, 0.093, -0.083),
          [0.009, 0.011, 0.008],
          0,
          pitch,
          precise
            ? (m) => {
                const centre = x + 0.071 - 0.02 * j;
                m.box(panel(centre, 0.092, -0.089), [0.005, 0.007, 0.005], pitch);
                for (const k of [-1, 1])
                  m.box(panel(centre + k * 0.003, -0.138, -0.066), [0.002, 0.007, 0.005], pitch);
              }
            : undefined,
        );
      }
    }
    for (let j = 0; j < 5; j++) {
      const xj = x + 0.082 - j * 0.041;
      block(
        put,
        id + ".rocker" + String(j),
        "button",
        id,
        j % 3 === 0 ? "amber" : "cast",
        panel(xj, -0.111, -0.077),
        [0.032, 0.024, 0.032],
        1,
        pitch,
        sculpt
          ? (m) => {
              const y = -0.111;
              m.box(panel(xj, y, -0.093), [0.029, 0.02, 0.005], pitch);
              const count = precise ? 5 : 2;
              for (let k = 0; k < count; k++)
                m.box(
                  panel(xj + 0.005 * (k - (count - 1) / 2), y, -0.096),
                  [0.0017, 0.012, 0.002],
                  pitch,
                );
            }
          : undefined,
      );
    }
  }
  if(p.detailedCockpit){aetherspriteControls(f,put,quality);return;}
  pipe(
    put,
    "pilot.column",
    "control",
    "tub",
    "cast",
    at(0, -0.247, -2.012),
    at(0, 0.128, -2.173),
    0.028,
    1,
  );
  pipe(
    put,
    "pilot.yoke",
    "control",
    "pilot.column",
    "dark",
    at(-0.158, 0.129, -2.173),
    at(0.158, 0.129, -2.173),
    0.024,
    1,
  );
  for (const d of sides) {
    const id = d < 0 ? "left" : "right";
    pipe(
      put,
      id + ".grip",
      "control",
      "pilot.yoke",
      "pad",
      at(0.15 * d, 0.122, -2.173),
      at(0.176 * d, 0.235, -2.186),
      0.029,
      1,
      0.035,
    );
    block(
      put,
      id + ".button",
      "button",
      id + ".grip",
      "red",
      at(0.176 * d, 0.237, -2.186),
      [0.036, 0.019, 0.027],
      1,
    );
  }
}
