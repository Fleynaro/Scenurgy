import { interceptorDeck } from "./interceptor-deck";
import { add, front, mul, sub } from "../../shared/sheet-metal";
import { dial, panelFrame } from "../../shared/instrument-face";
import { box, name, rod, sides, type Frame, type Put } from "./drawing";
import type { ArrowControls as P } from "./parameters";

/** @param n - Near arc budget. The straight sill runs alongside the
 * seat and instrument rail, then narrows to a small rounded toe. Its
 * cross-sections are ellipses of changing width and height, not a painted
 * black shell. The arch, cap and hinge share the moving glass frame. */
function canopy(p: P, f: Frame, put: Put, n: number) {
  const a = -0.504,
    b = 1.285,
    rim = (0.016 * p.frame) / 100;
  const height = (z: number) => p.rise - (p.rise - 0.029) * ((z - a) / (b - a)) ** 2;
  const width = (z: number) => 0.48 - 0.41 * Math.max(0, (z - 0.674) / (b - 0.674)) ** 1.25;
  const point = (z: number, t: number) =>
    f.open(f.at(width(z) * Math.sin(t), 0.434 + height(z) * Math.cos(t), z));
  // For x=w*sin(t), y=h*cos(t), the local tangent cross-product
  // scaled by 1/(wh) has components [sin/w, cos/h, -w'/w sin²-h'/h cos²].
  // The derivative below is evaluated in drawing units, before hinge roll.
  const normal = (z: number, t: number) => {
    const c = Math.cos(t),
      s = Math.sin(t),
      diff = (fn: typeof height) => (fn(z + 0.0001) - fn(z - 0.0001)) / 0.0002;
    return f.roll([
      s / width(z),
      c / height(z),
      (-diff(width) * s * s) / width(z) - (diff(height) * c * c) / height(z),
    ]);
  };
  put("canopy", "pane", "keel", point(-0.051, 0), "glass", (m) => {
    const arc = m.n(n, 12, 8),
      k = m.n(n, 12, 7);
    for (let i = 0; i < k; i++) {
      const z = a + ((b - a) * i) / k,
        w = a + ((b - a) * (i + 1)) / k;
      for (let j = 0; j < arc; j++) {
        const t = Math.PI * (j / arc - 0.5),
          v = Math.PI * ((j + 1) / arc - 0.5);
        const h = point(z, t),
          q = point(z, v),
          r = point(w, v),
          s = point(w, t);
        m.sheet(normal((w + z) / 2, (t + v) / 2), h, q, r, s, (corner) =>
          normal(corner === h || corner === q ? z : w, corner === h || corner === s ? t : v),
        );
      }
    }
  });
  for (const [id, z] of [
    ["aft", a],
    ["brow", 0.174],
    ["nose", b],
  ] as const) {
    put(id + ".arch", "frame", "canopy", point(z, 0), "steel", (m) => {
      const k = m.n(n, 12, 8);
      const edge = (j: number) => point(z, Math.PI * (j / k - 0.5));
      for (let i = 0; i < k; i++) m.tube(edge(i), edge(i + 1), rim, rim, m.n(8, 5, 4), false);
    });
    if (id !== "brow")
      put(id + ".pane", "pane", "canopy", point(z, 0.15), "glass", (m) => {
        const k = m.n(n, 12, 8);
        for (let i = 0; i < k; i++)
          m.sheet(
            mul(front, id === "aft" ? -1 : 1),
            f.open(f.at(0, 0.434, z)),
            point(z, Math.PI * (i / k - 0.5)),
            point(z, Math.PI * ((i + 1) / k - 0.5)),
          );
      });
  }
  for (const d of sides) {
    const id = name(d);
    put(id + ".rail", "sill", "canopy", point(0, (d * Math.PI) / 2), "dark", (m) => {
      const k = m.n(14, 8, 5),
        edge = (i: number) => point(a + ((b - a) * i) / k, (d * Math.PI) / 2);
      for (let i = 0; i < k; i++)
        m.tube(edge(i), edge(i + 1), rim * 1.22, rim * 1.22, m.n(8, 5, 4), false);
    });
    // The pin stays on the airframe, not on the opening glass.
    rod(
      put,
      id + ".joint",
      "hinge",
      "starboard.cheek",
      "trim",
      f.at(0.48, 0.434, 0.061 + d * 0.361),
      f.at(0.48, 0.434, 0.206 + d * 0.361),
      0.037,
    );
  }
}

/** @param p - Cabin and material controls. @param f - Shared construction
 * frame. @param put - Indexed parts. The top of the cushion is the seat
 * port, not the centre of its box. Do not let the knee deck clip the
 * pilot's legs: the dashboard underside is open down to the pedals. */
export function cockpit(p: P, f: Frame, put: Put, n: number) {
  const { at, seat } = f;
  box(put, "tub", "tub", "keel", "black", at(0, -0.324, 0.096), [0.961, 0.059, 1.318]);
  box(put, "bulkhead", "wall", "tub", "dark", at(0, 0.151, -0.483), [0.96, 0.899, 0.056]);
  box(put, "plinth", "rail", "tub", "panel", add(seat, [0, -0.184, 0]), [0.504, 0.156, 0.52]);
  box(
    put,
    "pilot.pad",
    "seat",
    "plinth",
    "fabric",
    add(seat, [0, -0.056, 0]),
    [0.512, 0.112, 0.465],
  );
  box(
    put,
    "pilot.back",
    "back",
    "pilot.pad",
    "fabric",
    add(seat, [0, 0.294, -0.245]),
    [0.491, 0.68, 0.094],
    2,
    -0.117,
  );
  box(
    put,
    "pilot.head",
    "rest",
    "pilot.back",
    "fabric",
    add(seat, [0, 0.69, -0.287]),
    [0.306, 0.196, 0.127],
    2,
    -0.117,
  );
  for (let i = 0; i < p.ribs; i++) {
    const y = 0.061 + (i * 0.474) / (p.ribs - 1);
    const c = add(seat, [0, y, -0.193 - (y - 0.294) * 0.117]);
    rod(
      put,
      "pilot.rib" + String(i),
      "seam",
      "pilot.back",
      "fabric",
      add(c, [-0.204, 0, 0]),
      add(c, [0.204, 0, 0]),
      0.025,
      0,
    );
  }
  for (const d of sides) {
    const id = name(d);
    box(
      put,
      id + ".wall",
      "wall",
      "tub",
      "panel",
      at(d * 0.464, 0.07, 0.151),
      [0.025, 0.727, 1.245],
    );
    box(
      put,
      id + ".pad",
      "belt",
      "pilot.back",
      "dark",
      add(seat, [d * 0.225, 0.338, -0.175]),
      [0.055, 0.51, 0.081],
      1,
      -0.117,
    );
    box(
      put,
      id + ".pedal",
      "pedal",
      "tub",
      "steel",
      at(d * 0.154, -0.209, 0.684),
      [0.131, 0.165, 0.043],
      2,
      0.39,
    );
    const rail = id + ".console";
    box(put, rail, "rail", "tub", "dark", at(d * 0.377, -0.043, 0.095), [0.174, 0.49, 1.083]);
    box(
      put,
      rail + ".cap",
      "panelBox",
      rail,
      "steel",
      at(d * 0.374, 0.21, 0.085),
      [0.174, 0.022, 1.05],
      1,
    );
    if (!p.detailedCockpit) {
      const tilt = (d * p.grips) / 2000;
      const root = at(d * 0.334, 0.218, 0.283),
        neck = at(tilt, 0.261, 0.204),
        handle = at(tilt, 0.383, 0.181);
      rod(put, id + ".lever", "lever", rail, "steel", root, neck, 0.022);
      rod(put, id + ".grip", "grip", id + ".lever", "black", neck, handle, 0.031, 2, 0.027);
      rod(
        put,
        id + ".thumb",
        "switch",
        id + ".grip",
        "band",
        handle,
        add(handle, [0, 0.017, 0.004]),
        0.019,
        1,
      );
    }
    if (p.detailedCockpit) continue;
    for (let i = 0; i < 6; i++) {
      const key = rail + ".switch" + String(i),
        z = -0.168 + i * 0.062;
      box(
        put,
        key,
        "switch",
        rail,
        "black",
        at(d * 0.351, 0.236, z),
        [0.049, 0.034, 0.041],
        0,
        (p.detailSeed + i) % 3 === 0 ? -0.22 : 0.17,
      );
      box(
        put,
        key + ".tag",
        "gauge",
        key,
        "trim",
        at(d * 0.403, 0.222, z),
        [0.027, 0.004, 0.01],
        0,
      );
    }
    for (let i = 0; i < 4; i++) {
      box(
        put,
        rail + ".slot" + String(i),
        "vent",
        rail,
        "black",
        at(d * 0.374, 0.227, 0.36 + i * 0.032),
        [0.095, 0.015, 0.014],
        0,
      );
    }
  }
  if (p.detailedCockpit) {
    interceptorDeck(p, f, put, n);
    canopy(p, f, put, n);
    return;
  }
  // The short bridge leaves open sky above the indicators. Face plates
  // and witness strokes are independent meshes in the coating batches.
  box(put, "console", "panelBox", "tub", "dark", at(0, 0.256, 0.624), [0.907, 0.305, 0.264]);
  box(put, "visor", "panelBox", "console", "black", at(0, 0.423, 0.586), [0.913, 0.04, 0.24], 1);
  for (const [i, x] of [-0.305, -0.097, 0.097, 0.305].entries()) {
    const base = at(x, 0.304, 0.487),
      end = add(base, [0, 0.008, -0.029]);
    const id = "instrument" + String(i);
    const gauge = dial(
      base,
      end,
      0.078,
      (((p.detailSeed + 29 * i) % 89) + 5) / 100,
      n,
      i === 1 ? "ladder" : i === 2 ? "levels" : "needle",
    );
    put(
      id,
      "bezel",
      "console",
      base,
      "steel",
      (m) => {
        (m.level ? dial(base, end, 0.078, 0.57, 12, "needle") : gauge).casing(m);
      },
      1,
    );
    put(
      id + ".face",
      "dial",
      id,
      end,
      "black",
      (m) => {
        gauge.plate(m);
      },
      1,
    );
    put(
      id + ".ticks",
      "gauge",
      id,
      end,
      "trim",
      (m) => {
        gauge.scale(m);
      },
      0,
    );
    put(
      id + ".readout",
      "led",
      id,
      end,
      i % 2 ? "amber" : "cyan",
      (m) => {
        gauge.light(m);
      },
      1,
    );
  }
  if (p.displays)
    for (const d of sides) {
      const id = name(d) + ".display",
        origin = at(0.179 * d, 0.164, 0.488);
      const plane = panelFrame(origin, sub(origin, front));
      box(put, id, "screen", "console", "black", origin, [0.254, 0.084, 0.022], 1);
      for (let i = 0; i < 8; i++) {
        const span = 0.009 + (0.048 * ((p.detailSeed + i * 7 + d * 3 + 17) % 11)) / 10;
        put(
          id + ".bar" + String(i),
          "led",
          id,
          plane.at(0.028 * (i - 3.5), 0, 0.013),
          "cyan",
          (m) => {
            plane.strip(m, 0.028 * (i - 3.5), -0.03 + span / 2, 0.013, 0.016, span);
          },
          0,
        );
      }
    }
  canopy(p, f, put, n);
}
