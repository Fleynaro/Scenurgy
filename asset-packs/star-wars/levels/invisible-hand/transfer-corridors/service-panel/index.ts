import type { Paint } from "../identity";
import { seat, type Bay } from "../chart";
import { Plate, type Skin, type Chart } from "../surface";
/** @param p - Bay side. @param id - Unique mechanical cassette. @param x -
 * Normalized centre. @param radius - In-plane relative half-width.
 * @param metal - Main body coat. @returns A real cylindrical relief, not
 * a painted rectangle. It is sunk half-way in the black service recess. */
function piston(p: Plate, id: string, x: number, radius: number, metal: Paint) {
  const { w, chart: q, out } = p,
    count = ([12, 7, 4] as const)[w.lod];
  // Avoid an oversized cylinder on short, narrow or tightly curved runs:
  // longitudinal pitch and physical depth have independent limits.
  const shell = (name: string, coat: Paint, y: number, Y: number, scale: number) => {
    const at = (i: number, v: number) => {
      const a = (Math.PI * i) / count;
      return q(x + radius * scale * Math.cos(a), v, 0.056 + scale * 0.098 * Math.sin(a));
    };
    for (let i = 0; i < count; i++) {
      w.skin(
        name,
        name === id ? "canister" : "collar",
        coat,
        out,
        at(i, y),
        at(i + 1, y),
        at(i + 1, Y),
        at(i, Y),
      );
    }
  };
  shell(id, metal, 0.185, 0.565, 1);
  if (w.lod === 2) return;
  // Dark turned seats bracket the replaceable bright collar.
  for (const [i, v] of [0.203, 0.371, 0.514].entries()) {
    const s = id + ".collar." + String(i);
    shell(s, "frame", v, v + 0.034, 1.08);
    if (w.lod === 0) shell(s, "piston", v + 0.006, v + 0.014, 1.14);
  }
  if (!w.lod) {
    p.box(
      id + ".key",
      "hinge",
      "shadow",
      x - radius * 0.26,
      0.287,
      x + radius * 0.26,
      0.354,
      0.157,
    );
    p.box(id + ".pin", "pin", "gold", x - radius * 0.065, 0.294, x + radius * 0.065, 0.345, 0.16);
    // Four longitudinal flutes below the plated band. Their radial position
    // follows the same section as the housing, not an arbitrary chord plane.
    for (const [j, t] of [-0.62, -0.47, 0.48, 0.61].entries()) {
      const d = 0.059 + 0.098 * Math.sqrt(1 - t * t);
      p.box(
        id + ".flute." + String(j),
        "trim",
        "frame",
        x + radius * (t - 0.025),
        0.246,
        x + radius * (t + 0.025),
        0.364,
        d,
      );
    }
    p.box(
      id + ".catch",
      "socket",
      "frame",
      x - radius * 0.85,
      0.404,
      x + radius * 0.85,
      0.422,
      0.159,
    );
    for (let j = 0; j < 2; j++)
      p.oval(
        id + ".catch.pin." + String(j),
        "pin",
        "piston",
        x + (j - 0.5) * radius,
        0.413,
        radius * 0.061,
        0.004,
        0.161,
      );
  }
}
/** @param w - Shared optical writer. @param id - Stable side key.
 * @param bay - Bay and its exact receiving wall. @param side - −1 or +1.
 * @param loose - Publish the required back instead of an occupied pair.
 * Both the gold single-piston transfer well and the four-cylinder service
 * rack use these same independent count, aperture and relief operations. */
export function servicePanel(w: Skin, id: string, bay: Bay, side: number, loose = false) {
  const c = w.c,
    raw = bay.wall(side),
    out = bay.inward(side);
  const margin = c.ribSize + 0.02;
  const chart: Chart = (u, v, d = 0) =>
    raw(
      margin + (1 - 2 * margin) * (c.reflect ? 1 - u : u),
      v,
      d + c.plateTilt * Math.max(0, (0.58 - v) / 0.58),
    );
  const cuts = bay.spans.map((u) => (u - margin) / (1 - 2 * margin));
  const p = new Plate(w, chart, out, bay.cuts, cuts);
  w.mount(id, "panel", seat(raw, 0.39, out), [...bay.witness, margin], loose);
  // Tilt the skirt away from the head, leaving the real floor datum clear.
  // The contact proxy follows this liner, not the decorative pilot lights.
  const base = new Plate(w, raw, out, bay.cuts, bay.spans);
  base.box(id, "panel", "lining", margin, 0.04, 1 - margin, 0.762, 0.011, 0, loose);
  p.box(id + ".skirt", "plate", "lining", 0.003, 0.038, 0.997, 0.172, 0.038, 0.01, true);
  p.box(id + ".sill", "rail", "frame", 0, 0.16, 1, 0.186, 0.063, 0.011);
  p.box(id + ".rail", "rail", "frame", 0, 0.554, 1, 0.602, 0.055, 0.009);
  const l = 0.5 - c.recess / 2,
    r = 1 - l;
  // Straight guide strips and chamfered edges reveal the central cassette.
  for (const [j, x] of [l, r].entries()) {
    const sign = j === 0 ? -1 : 1;
    p.box(
      id + ".jamb." + String(j),
      "trim",
      "frame",
      x - 0.009,
      0.185,
      x + 0.009,
      0.56,
      0.058,
      0.011,
    );
    if (!w.lod)
      for (let k = 0; k < 2; k++) {
        const z = x + sign * (0.014 + k * 0.007);
        p.box(
          id + ".rail." + String(j) + "." + String(k),
          "rail",
          "piston",
          z - 0.002,
          0.2,
          z + 0.002,
          0.307,
          0.035,
          0.012,
        );
      }
  }
  p.box(id + ".well", "recess", "shadow", l, 0.18, r, 0.56, 0.05, 0.008, true);
  if (c.canisters) {
    const group = c.canisters > 1 ? Math.ceil(c.canisters / 2) : 1;
    for (let i = 0; i < c.canisters; i++) {
      const side = i < group ? -1 : 1;
      const count = side === -1 ? group : c.canisters - group;
      const j = (i < group ? i : i - group) + 0.5;
      const x = c.canisters === 1 ? 0.5 : 0.5 + side * c.recess * (0.113 + (0.35 * j) / count);
      piston(
        p,
        id + ".canister." + String(i),
        x,
        c.recess * (c.canisters === 1 ? 0.25 : 0.14 / count),
        "gold",
      );
    }
  }
  if (c.canisters !== 1) {
    const rid = id + ".airway";
    p.box(
      rid,
      "airway",
      "shadow",
      0.5 - c.recess * 0.109,
      0.217,
      0.5 + c.recess * 0.109,
      0.502,
      0.095,
      0.055,
    );
    if (w.lod !== 2) {
      const n = w.lod ? Math.ceil(c.vents / 2) : c.vents;
      for (let i = 0; i < n; i++) {
        const y = 0.22 + (i * 0.267) / n;
        p.box(
          rid + ".blade." + String(i),
          "blade",
          "edge",
          0.5 - c.recess * 0.092,
          y,
          0.5 + c.recess * 0.092,
          y + 0.09 / n,
          0.102,
          w.lod ? undefined : 0.095,
        );
      }
      p.box(rid + ".pilot", "pilot", "red", 0.492, 0.519, 0.508, 0.536, 0.104);
    }
  }
  // Distinct round inspection hatches sit outside, never over, the well.
  for (const [s, a] of [0, r].entries())
    for (let i = 0; i < c.ports; i++) {
      const slot = l / c.ports,
        x = a + (i + 0.5) * slot,
        k = id + ".cover." + String(s) + "." + String(i);
      p.box(k, "cover", "frame", x - slot * 0.44, 0.272, x + slot * 0.44, 0.5, 0.045, 0.013);
      if (w.lod < 2) {
        p.box(
          k + ".plate",
          "plate",
          "edge",
          x - slot * 0.409,
          0.293,
          x + slot * 0.409,
          0.484,
          0.049,
        );
        for (const s of [-1, 1]) {
          const X = x + s * 0.405 * slot,
            T = x + s * 0.304 * slot;
          // Two haunched corners and a break through the mid rail.
          const m = p.chart;
          w.skin(
            k + ".plate",
            "plate",
            "frame",
            out,
            m(X, 0.293, 0.052),
            m(T, 0.293, 0.052),
            m(X, 0.34, 0.052),
          );
          w.skin(
            k + ".plate",
            "plate",
            "frame",
            out,
            m(X, 0.484, 0.052),
            m(T, 0.484, 0.052),
            m(X, 0.437, 0.052),
          );
        }
        p.box(k + ".key", "hinge", "frame", x - 0.072 * slot, 0.19, x + 0.072 * slot, 0.278, 0.047);
        if (!w.lod)
          p.box(
            k + ".lock.crest",
            "trim",
            "piston",
            x - 0.16 * slot,
            0.485,
            x + 0.16 * slot,
            0.495,
            0.051,
          );
        p.box(
          k + ".lock",
          "rail",
          "frame",
          x - slot * 0.401,
          0.369,
          x + slot * 0.401,
          0.394,
          0.054,
        );
        p.oval(k + ".rim", "trim", "piston", x, 0.38, 0.132 * slot, 0.048, 0.058, 0.74);
        p.oval(k + ".dial", "socket", "shadow", x, 0.38, 0.098 * slot, 0.036, 0.059);
        if (!w.lod)
          for (let j = -2; j <= 2; j++) {
            const u = x + j * 0.025 * slot;
            p.box(
              k + ".dial.slot." + String(j),
              "blade",
              "frame",
              u - 0.004 * slot,
              0.355,
              u + 0.004 * slot,
              0.405,
              0.062,
            );
          }
      }
    }
  for (let j = 0; j < c.markers; j++) {
    const x = (j + 0.5) / c.markers,
      label = id + ".marker." + String(j),
      rad = Math.min(0.037, 0.11 / c.markers);
    p.box(label, "pilot", "frame", x - rad, 0.075, x + rad, 0.156, 0.062, 0.034);
    p.oval(label + ".hole", "socket", "shadow", x, 0.125, rad * 0.72, 0.025, 0.065);
    p.oval(label + ".lens", "lens", "amber", x, 0.125, rad * 0.28, 0.01, 0.069);
    if (!w.lod) p.box(label + ".pin", "pin", "piston", x - 0.01, 0.088, x + 0.01, 0.092, 0.067);
  }
  // The top shadow line contains a trapezoid of passive louvers. Its
  // contrast should come from the metal edges, not hidden emissive paint.
  for (let j = 0; j < 2; j++) {
    const x = 0.25 + j * 0.5,
      k = id + ".top." + String(j);
    p.box(k, "plate", "lining", x - 0.245, 0.606, x + 0.245, 0.76, 0.033, 0.011);
    p.box(k + ".vent", "airway", "shadow", x - 0.16, 0.654, x + 0.16, 0.76, 0.045, 0.033);
    if (w.lod === 2) continue;
    const n = Math.max(2, Math.round(c.vents / (w.lod ? 3 : 1.4)));
    for (let i = 0; i < n; i++) {
      const half = 0.115 + (0.039 * i) / n,
        y = 0.666 + (0.086 * i) / n;
      p.box(
        k + ".blade." + String(i),
        "blade",
        "frame",
        x - half,
        y,
        x + half,
        y + 0.036 / n,
        0.051,
      );
    }
  }
}
