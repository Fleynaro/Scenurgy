import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { dial, panelFrame } from "../../shared/instrument-face";
import type { Vec3 } from "@scenurgy/contracts";
import {
  up,
  across,
  front,
  mul,
  add,
  sub,
  radians,
  tau,
  mid,
  cross,
} from "../../shared/sheet-metal";
import type { Refit } from "./refit-controls";
import type { Frame, Place, Component } from "./refit-layout";
const sides = [-1, 1] as const,
  aft = mul(front, -1);

/** The lip is a hard boundary. Only the transparent arch and pinstripe
 * are hinged. In particular there is no buried solid ellipsoid whose
 * lower surface would pass through the occupant. */
function canopy(p: Refit, f: Frame, put: Place) {
  const { sill, move, bubble, rear, hinge } = f;
  const pivot: Vec3 = [0, sill, hinge],
    center: Vec3 = [0, sill, 0];
  const edge = (w: number, z: number): Vec3 => [w, sill, z];
  const top = (k: number) => {
    const row = bubble[k];
    if (!row) throw Error("Missing hood station");
    return row;
  };
  const arch = (k: number, a: number): Vec3 => {
    const { w, h, z } = top(k);
    return move([w * Math.cos(a), sill + h * Math.sin(a), z]);
  };
  put("canopy", "glazing", "hull", pivot, "visor", (s) => {
    const n = s.n(22, 12, 6);
    const grid = bubble.map(({ w, h }, k) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (Math.PI * i) / n,
          ordinate: Vec3 = [-w * Math.sin(a), h * Math.cos(a), 0];
        const tangent = sub(move(add(pivot, ordinate)), pivot);
        const along = sub(arch(Math.min(k + 1, bubble.length - 1), a), arch(Math.max(k - 1, 0), a));
        return { at: arch(k, a), normal: cross(tangent, along) };
      }),
    );
    for (const [k, row] of grid.entries()) {
      const next = grid[k + 1];
      for (const [i, a] of row.entries()) {
        const b = row[i + 1];
        if (!b) continue;
        const c = next?.[i + 1],
          d = next?.[i];
        if (c && d)
          s.sheet(a.normal, a.at, b.at, c.at, d.at, (v) =>
            v === a.at ? a.normal : v === b.at ? b.normal : v === c.at ? c.normal : d.normal,
          );
        if (k === 0 || !next) {
          const tip = move(edge(0, k === 0 ? rear : hinge));
          s.sheet(sub(move(add(pivot, k === 0 ? aft : front)), pivot), tip, a.at, b.at);
        }
      }
    }
  });
  // Rails stay rooted to the body. The split at the front hinge keeps
  // both the rearmost entry path and the sight line free of frame bars.
  put("canopy.rim", "frame", "hull", center, "silver", (s) => {
    for (const [k, a] of bubble.entries()) {
      const b = bubble[k + 1];
      if (b)
        for (const side of sides)
          s.tube(edge(side * a.w, a.z), edge(side * b.w, b.z), 0.019, 0.019, s.n(9, 6, 4), false);
      else s.tube(edge(-a.w, a.z), edge(a.w, a.z), 0.019, 0.019, s.n(9, 6, 4));
    }
    s.tube(edge(-top(0).w, rear), edge(top(0).w, rear), 0.019, 0.019, s.n(9, 6, 4));
  });
  put(
    "canopy.gasket",
    "seal",
    "canopy",
    pivot,
    "inset",
    (s) => {
      const n = s.n(16, 10, 6);
      for (const k of [0, bubble.length - 1])
        for (let i = 0; i < n; i++)
          s.tube(
            arch(k, (Math.PI * i) / n),
            arch(k, (Math.PI * (i + 1)) / n),
            0.012,
            0.012,
            s.n(8, 5, 4),
            false,
          );
    },
    1,
  );
  if (p.pinstripes)
    put(
      "canopy.arch",
      "trim",
      "canopy",
      move([0, sill, top(2).z]),
      "band",
      (s) => {
        const n = s.n(22, 12, 6);
        for (let i = 0; i < n; i++)
          s.tube(
            arch(2, (Math.PI * i) / n),
            arch(2, (Math.PI * (i + 1)) / n),
            0.014,
            0.014,
            s.n(9, 6, 4),
            false,
          );
      },
      1,
    );
  put("tub", "bath", "hull", [0, 0.926, 0], "inset", (s) => {
    const bed = (w: number, z: number): Vec3 => [w, 0.926, z];
    for (const [i, a] of bubble.entries()) {
      const b = bubble[i + 1];
      if (b) {
        s.sheet(up, bed(-a.w, a.z), bed(a.w, a.z), bed(b.w, b.z), bed(-b.w, b.z));
        for (const side of sides) {
          const x = side * a.w,
            x2 = side * b.w;
          s.sheet(mul(across, -side), bed(x, a.z), edge(x, a.z), edge(x2, b.z), bed(x2, b.z));
        }
      }
      if (i === 0 || !b)
        s.sheet(
          i === 0 ? front : aft,
          bed(-a.w, a.z),
          bed(a.w, a.z),
          edge(a.w, a.z),
          edge(-a.w, a.z),
        );
    }
  });
}
// A shallow upholstered octagon with a rolled front edge. Build the
// two rims in the reclined seat frame, not in world axes, so changing
// the pitch does not expose a square corner through the canopy.
function pad(
  s: Parameters<Component["draw"]>[0],
  at: Vec3,
  w: number,
  h: number,
  d: number,
  pitch: number,
) {
  const c = Math.cos(pitch),
    t = Math.sin(pitch),
    radius = Math.min(w, h) * 0.27;
  const point = (x: number, y: number, z: number): Vec3 =>
    add(at, [x, y * c - z * t, y * t + z * c]);
  const normal: Vec3 = [0, -t, c],
    centre = point(0, 0, d);
  const outline = [
    [w - radius, h],
    [-w + radius, h],
    [-w, h - radius],
    [-w, -h + radius],
    [-w + radius, -h],
    [w - radius, -h],
    [w, -h + radius],
    [w, h - radius],
  ] as const;
  for (const [i, [x, y]] of outline.entries()) {
    const next = outline[(i + 1) % outline.length];
    if (!next) continue;
    const [u, v] = next;
    const a = point(x, y, -d * 0.64),
      b = point(u, v, -d * 0.64),
      e = point(x, y, d * 0.64),
      f = point(u, v, d * 0.64);
    const g = point(x * 0.91, y * 0.94, d),
      j = point(u * 0.91, v * 0.94, d);
    const out = sub(a, at);
    s.sheet(out, a, b, f, e);
    s.sheet(normal, e, f, j, g);
    s.sheet(normal, centre, g, j);
    const l = point(x * 0.91, y * 0.94, -d),
      m = point(u * 0.91, v * 0.94, -d);
    s.sheet(mul(normal, -1), a, b, m, l);
    s.sheet(mul(normal, -1), point(0, 0, -d), l, m);
  }
}
function seat(p: Refit, f: Frame, put: Place) {
  const q = f.seat,
    pitch = -radians(p.recline),
    z = q[2];
  const back: Vec3 = [0, 1.374, z - 0.221 + 0.298 * Math.sin(pitch)],
    head: Vec3 = [0, 1.734, z - 0.223 + 0.62 * Math.sin(pitch)];
  put("pilot", "seat", "tub", q, "seat", (s) => {
    s.box(add(q, [0, -0.066, 0]), [0.419, 0.132, 0.427]);
    for (const side of sides) s.box(add(q, [0.207 * side, -0.035, 0.011]), [0.048, 0.126, 0.381]);
  });
  put(
    "pilot.base",
    "frame",
    "pilot",
    [0, 0.965, z],
    "steel",
    (s) => {
      s.box([0, 0.955, z], [0.388, 0.065, 0.46]);
      for (const side of sides) s.box([side * 0.172, 0.983, z], [0.032, 0.112, 0.415]);
    },
    1,
  );
  put("pilot.back", "back", "pilot", back, "seat", (s) => {
    pad(s, back, 0.1965, 0.3245, 0.0465, pitch);
    for (const side of sides)
      pad(s, add(back, [side * 0.187, 0, 0.039]), 0.029, 0.2625, 0.039, pitch);
  });
  put("pilot.head", "head", "pilot.back", head, "seat", (s) => {
    pad(s, head, 0.132, 0.0835, 0.051, pitch);
  });
  put(
    "pilot.piping",
    "trim",
    "pilot.back",
    back,
    "inset",
    (s) => {
      for (const side of sides) {
        const at = add(back, [side * 0.145, 0, 0.047]),
          line: Vec3 = [0, Math.cos(pitch) * 0.277, Math.sin(pitch) * 0.277];
        s.tube(sub(at, line), add(at, line), 0.006, 0.006, 6, false);
      }
      for (let i = -2; i < 2; i++)
        s.box([0, q[1] + 0.001, z + (i + 0.5) * 0.066], [0.316, 0.003, 0.004]);
    },
    0,
  );
}
/** Mechanical bezels around inset cobalt dials. Text is intentionally not
 * baked into a tiny atlas: the scale is drawn with physical index marks
 * that disappear below their useful screen size. */
function dials(p: Refit, f: Frame, put: Place, quality: GalleryGeometryQuality) {
  const fine = quality === "ultra",
    sculpt = fine || quality === "high",
    reduced = quality === "eco";
  const bank: Vec3 = [0, 1.342, 0.648],
    k = f.width / 0.485;
  put("panel", "console", "tub", bank, "steel", (s) => {
    s.box(bank, [0.815 * k, 0.309, 0.116]);
    s.box([0, 1.527, 0.642], [0.25 * k, 0.112, 0.11]);
    if (sculpt) {
      // Bright turned shoulders and a recessed lower rail around the
      // blue dial bank. All dimensions follow the canopy's clear width.
      for (const sign of sides) {
        s.box([sign * 0.392 * k, 1.35, 0.58], [0.012 * k, 0.262, 0.029]);
        s.box([sign * 0.258 * k, 1.48, 0.58], [0.29 * k, 0.009, 0.03]);
      }
      s.box([0, 1.213, 0.58], [0.796 * k, 0.011, 0.03]);
      if (fine)
        for (const sign of sides)
          for (const y of [1.23, 1.466]) {
            const bolt: Vec3 = [sign * 0.378 * k, y, 0.579];
            s.tube(bolt, add(bolt, [0, 0, -0.008]), 0.006, 0.005, 10);
          }
    }
  });
  put("panel.fascia", "console", "panel", [0, 1.35, 0.589], "inset", (s) => {
    s.box([0, 1.35, 0.583], [0.786 * k, 0.262, 0.012]);
    s.box([0, 1.501, 0.58], [0.225 * k, 0.14, 0.012]);
  });
  const shaft: Vec3 = [0, 0, -0.018];
  for (const side of [-1, 0, 1]) {
    const tag = side === 0 ? "upper" : side === -1 ? "port" : "starboard",
      id = "panel." + tag,
      r = ((side ? (p.detailedCockpit ? 0.117 : 0.129) : 0.093) * k * p.readout) / 100,
      hub: Vec3 = [side * 0.236 * k, side ? (p.detailedCockpit ? 1.41 : 1.358) : 1.5, 0.572];
    // Keep the four original picks. The metal lip sits in front of
    // the cobalt wafer, with a separate non-emitting black mask and
    // enamel marks. The raised crown embeds 3 mm into the fascia.
    const start = add(hub, [0, 0, 0.008]),
      end = add(start, [0, 0, -0.038]),
      face = sculpt
        ? dial(
            start,
            end,
            r,
            side < 0 ? 0.68 : side > 0 ? 0.32 : 0.47,
            fine ? 48 : 40,
            side < 0 ? "needle" : side > 0 ? "levels" : "ladder",
          )
        : undefined;
    put(id, "bezel", "panel", hub, "silver", (s) => {
      if (face) {
        face.casing(s);
        if (fine) {
          const collar = add(start, [0, 0, -0.014]);
          s.tube(collar, add(collar, [0, 0, -0.003]), r * 1.016, r * 1.016, 48, false);
          for (const dz of [0, -0.003])
            s.ring(
              add(collar, [0, 0, dz]),
              across,
              dz === 0 ? up : mul(up, -1),
              r * 1.016,
              r * 0.996,
              48,
            );
        }
        return;
      }
      const n = s.n(reduced ? 16 : 40, 20, 10);
      s.tube(hub, add(hub, shaft), r, r * 0.98, n, false);
      s.ring(add(hub, shaft), across, mul(up, -1), r * 0.98, r * 0.857, n);
    });
    if (p.detailedCockpit) {
      // The palace-standard panel keeps its three individual turned bezels. A
      // circular cobalt phosphor falls away to a dark rectangular active area:
      // status, contact plot, power. Nothing is painted onto the canopy.
      const channel = side === 0 ? "radar" : side === 1 ? "energy" : "systems";
      const pane = add(hub, [0, 0, sculpt ? -0.035 : -0.024]);
      const u = r * 0.585;
      const v = r * 0.466;
      put(
        id + ".wafer",
        "screen",
        id,
        pane,
        "cobalt",
        (s) => {
          s.ring(
            add(pane, [0, 0, 0.0025]),
            across,
            mul(up, -1),
            r * 0.871,
            0,
            s.n(fine ? 56 : 40, 26, 10),
          );
        },
        1,
      );
      put(
        "live.screen." + channel,
        "screen",
        id,
        pane,
        "inset",
        (s) => {
          const offset = (x: number, y: number) => add(pane, [x, y, 0]);
          s.sheet(aft, offset(-u, -v), offset(-u, v), offset(u, v), offset(u, -v));
        },
        1,
      );
      put(
        id + ".graticule",
        "scale",
        id,
        pane,
        "ticks",
        (s) => {
          const origin = add(pane, [0, 0, -0.0007]);
          // Keep the permanent calibration on the outer annulus only. A
          // synthetic needle here would disagree with actual power or contacts.
          const n = reduced ? 12 : fine ? 40 : 24;
          for (let j = 0; j < n; j++)
            s.ring(
              origin,
              across,
              mul(up, -1),
              r * 0.85,
              r * (j % 3 ? 0.812 : 0.762),
              2,
              (j * tau) / n,
              0.031,
            );
        },
        1,
      );
      continue;
    }
    put(id + ".glass", "screen", id, add(hub, shaft), "display", (s) => {
      if (face) {
        face.plate(s);
        return;
      }
      s.ring(
        add(hub, [0, 0, -0.019]),
        across,
        mul(up, -1),
        r * 0.844,
        0,
        s.n(reduced ? 16 : 40, 20, 10),
      );
    });
    put(
      id + ".dial",
      "scale",
      id,
      add(hub, shaft),
      "inset",
      (s) => {
        if (face) {
          face.scale(s);
          // A dark centre improves contrast without painting a shadow.
          // It sits between the lamp plate and the indices in local depth.
          const { at, u, v } = panelFrame(start, end);
          s.ring(at(0, 0, 0.038 * 0.842), u, v, r * 0.509, 0, fine ? 40 : 20);
          return;
        }
        const n = s.n(reduced ? 16 : 40, 20, 10);
        s.ring(add(hub, [0, 0, -0.02]), across, mul(up, -1), r * 0.842, r * 0.717, n);
        s.ring(
          add(hub, [0, 0, -0.021]),
          across,
          mul(up, -1),
          r * 0.557,
          r * 0.535,
          n,
          side * 0.43,
          4.21,
        );
      },
      1,
    );
    put(
      id + ".marks",
      "scale",
      id,
      add(hub, shaft),
      "ticks",
      (s) => {
        if (face) {
          face.light(s);
          if (fine) {
            const { u, v, at } = panelFrame(start, end);
            // Paired luminous gaps in the inner track remain as cobalt
            // negative space, not a reflection painted into the silver.
            for (const sign of sides)
              s.ring(
                at(0, 0, 0.038 * 0.877),
                u,
                v,
                r * 0.739,
                r * 0.716,
                9,
                sign * 1.571 - 0.53,
                1.06,
              );
          }
          return;
        }
        const at = add(hub, [0, 0, -0.022]);
        if (reduced) {
          for (let j = 0; j < 8; j++)
            s.ring(at, across, mul(up, -1), r * 0.815, r * 0.688, 1, (j * tau) / 8, 0.081);
          s.ring(at, across, mul(up, -1), r * 0.14, 0, 8);
          return;
        }
        for (let j = 0; j < 24; j++) {
          const angle = (tau * j) / 24;
          s.ring(at, across, mul(up, -1), r * 0.818, (j % 3 ? 0.762 : 0.693) * r, 1, angle, 0.047);
        }
        if (side === 0) s.ring(at, across, mul(up, -1), r * 0.32, r * 0.3, 22);
        else if (side > 0)
          for (let i = -2; i <= 2; i++)
            s.box(add(at, [r * 0.285, r * i * 0.13, 0]), [r * (0.12 + 0.04 * i), 0.002, 0.001]);
        else s.ring(at, across, mul(up, -1), r * 0.45, r * 0.41, 20, 0.62, 3.13);
        s.ring(at, across, mul(up, -1), r * 0.073, 0, 8);
        for (const d of sides) {
          s.box(add(at, [r * 0.385 * d, 0, 0]), [r * 0.35, 0.003, 0.001]);
          s.box(add(at, [0, r * 0.385 * d, 0]), [0.003, r * 0.35, 0.001]);
        }
      },
      0,
    );
  }
  for (const side of sides) {
    const id = side < 0 ? "left" : "right";
    const gripId = p.detailedCockpit ? (side < 0 ? "live.stick" : "live.throttle") : id + ".stick";
    const low: Vec3 = [side * 0.185 * k, 1.16, 0.421],
      high: Vec3 = [side * 0.164 * k, 1.338, 0.323];
    if (p.detailedCockpit)
      put(
        id + ".base",
        "bezel",
        "tub",
        low,
        "steel",
        (s) => {
          s.box([low[0], 1.043, low[2]], [0.088, 0.23, 0.115]);
          // Recess the collar into the pedestal. A proud upper ring
          // cuts the swept volume of the main grip at combined full pitch/roll.
          for (let j = 0; j < 4; j++)
            s.tube(
              add(low, [0, 0.004 * j - 0.012, 0]),
              add(low, [0, 0.004 * j - 0.009, 0]),
              0.046 - j * 0.004,
              0.044 - j * 0.004,
              s.n(24, 12, 6),
            );
        },
        1,
      );
    put(
      gripId,
      "stick",
      "tub",
      p.detailedCockpit ? low : mid(low, high),
      "inset",
      (s) => {
        if (!p.detailedCockpit) s.box([low[0], 1.043, low[2]], [0.088, 0.23, 0.115]);
        s.tube(low, high, 0.028, 0.035, s.n(12, 8, 6));
        s.tube(high, add(high, [0, 0.032, 0.002]), 0.041, 0.041, s.n(12, 8, 6));
      },
      1,
    );
    put(
      p.detailedCockpit ? gripId + ".cap" : id + ".cap",
      "switch",
      gripId,
      high,
      "red",
      (s) => {
        s.tube(add(high, [0, 0.031, 0.002]), add(high, [0, 0.043, 0.002]), 0.019, 0.017, 12);
      },
      1,
    );
    put(
      p.detailedCockpit ? gripId + ".grip" : id + ".grip",
      "rim",
      gripId,
      low,
      "steel",
      (s) => {
        const axis = sub(high, low);
        for (let i = 1; i < 6; i += reduced ? 2 : 1)
          s.tube(
            add(low, mul(axis, i * 0.144)),
            add(low, mul(axis, i * 0.144 + 0.026)),
            0.031 + i * 0.0012,
            0.031 + i * 0.0012,
            fine ? 22 : sculpt ? 14 : 9,
            false,
          );
      },
      0,
    );
    const arm: Vec3 = [side * 0.404 * k, 1.307, 0.155];
    put(
      id + ".switchRims",
      "bezel",
      id + ".arm",
      arm,
      "silver",
      (s) => {
        for (let j = 0; j < 5; j++) {
          const dial: Vec3 = [arm[0], 1.443, 0.073 + j * 0.079];
          s.ring(dial, across, aft, 0.032 * k, 0.025 * k, 16);
          s.ring(add(dial, [0, 0.019, 0]), across, aft, 0.022 * k, 0.019 * k, 14);
        }
      },
      0,
    );
    put(
      id + ".guide",
      "trim",
      "tub",
      arm,
      "paint",
      (s) => {
        for (const [i, a] of f.bubble.entries()) {
          const b = f.bubble[i + 1];
          if (!b) continue;
          const lip = (w: number, z: number): Vec3 => [side * (w - 0.011), f.sill - 0.037, z];
          s.tube(lip(a.w, a.z), lip(b.w, b.z), 0.014, 0.014, 8, false);
        }
      },
      1,
    );
    put(
      id + ".index",
      "switch",
      id + ".arm",
      arm,
      "ticks",
      (s) => {
        for (let j = 0; j < 5; j++) {
          const a: Vec3 = [arm[0], 1.463, 0.073 + j * 0.079];
          s.box(add(a, [0, 0, 0.01 * k]), [0.004, 0.002, 0.014 * k]);
        }
        for (let j = 0; j < 4; j++) {
          s.box([side * 0.342 * k, 1.304, 0.085 + j * 0.07], [0.008, 0.037, 0.018]);
        }
      },
      0,
    );
    put(
      id + ".arm",
      "console",
      "tub",
      arm,
      "steel",
      (s) => {
        s.box(arm, [0.116 * k, 0.246, 0.796]);
        s.box([arm[0], 1.171, 0.263], [0.092 * k, 0.148, 0.59]);
      },
      1,
    );
    put(
      id + ".switches",
      "switch",
      id + ".arm",
      arm,
      "inset",
      (s) => {
        s.box([arm[0], 1.434, 0.141], [0.094 * k, 0.009, 0.72]);
        for (let i = 0; i < 5; i++) {
          const a: Vec3 = [arm[0], 1.437, 0.073 + i * 0.079];
          s.tube(a, add(a, [0, 0.024, 0]), 0.026 * k, 0.024 * k, 12);
        }
      },
      0,
    );
    for (const [i, coat] of (["red", "display", "ticks"] as const).entries()) {
      if (p.detailedCockpit && side > 0) {
        const lens: Vec3 = [side * (0.032 + i * 0.044) * k, 1.284, 0.565];
        put(
          "live.lamp." + ["damage", "boost", "threat"][i],
          "light",
          "panel",
          lens,
          coat,
          (s) => {
            s.tube(
              add(lens, [0, 0, 0.004]),
              add(lens, [0, 0, -0.007]),
              0.014 * k,
              0.011 * k,
              s.n(24, 14, 7),
            );
          },
          1,
        );
      }
      put(
        id + ".keys" + String(i),
        "light",
        id + ".arm",
        arm,
        coat,
        (s) => {
          for (let j = 0; j < 3; j++)
            s.box(
              [arm[0] + k * (j - 1) * 0.027, 1.446, -0.161 + i * 0.064],
              [0.018 * k, 0.015, 0.034],
            );
          if (!p.detailedCockpit || side < 0)
            s.box([side * (0.032 + i * 0.044) * k, 1.284, 0.565], [0.026 * k, 0.023, 0.026]);
        },
        0,
      );
    }
    put(
      id + ".pedal",
      "pedal",
      "tub",
      [side * 0.115, 1.012, 0.672],
      "steel",
      (s) => {
        s.box([side * 0.115, 1.012, 0.672], [0.12, 0.165, 0.038], 0.32);
      },
      1,
    );
  }
}
/** @param p - Pilot and instrument controls. @param f - Shared lip and hood.
 * @param quality - Near instrument materialization tier.
 * @param put - Register semantic parts before geometry allocation. */
export function cabin(
  p: Refit,
  f: Frame,
  put: Place,
  quality: GalleryGeometryQuality = "standard",
) {
  canopy(p, f, put);
  if (p.interior) {
    seat(p, f, put);
    dials(p, f, put, quality);
  }
}
