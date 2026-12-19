import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { lampFace, registerBed, registerLamp, sideGauge } from "./pilot-trim";
import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mid, mul, up, tau } from "../panel-writer";
import type { Layout, Put } from "./drawing";
import type { TieControls } from "./parameters";

/** A fitted interior shared by all three airframes. The entire cabin lies below the
 * roof aperture. The pilot approaches from +Y, sits facing +Z and looks
 * through real transparent glazing. A missing cabin emits no pilot sockets. */
export function cabin(
  p: TieControls,
  l: Layout,
  put: Put,
  quality: GalleryGeometryQuality,
  detailed = false,
) {
  if (!p.interior) return;
  const { floor, cy, seatY: y, seatZ: z } = l,
    w = p.seatWidth,
    d = p.seatDepth;
  const pad: Vec3 = [0, y - 0.055, z],
    rear = z - d / 2 - 0.055;
  put(
    "well",
    "floor",
    "liner",
    [0, floor, 0],
    "joint",
    (m) => {
      m.tube(
        [0, floor - 0.04, 0],
        [0, floor, 0],
        0.55,
        0.57,
        m.n(quality === "eco" ? 12 : 24, 16, 8),
      );
    },
    1,
  );
  put(
    "chair",
    "seat",
    "well",
    pad,
    "pad",
    (m) => {
      m.box(pad, [w, 0.11, d]);
    },
    1,
  );
  const base: Vec3 = [0, (y + floor - 0.11) / 2, z];
  put(
    "chair.stem",
    "trim",
    "chair",
    base,
    "metal",
    (m) => {
      m.box(base, [w * 0.52, y - floor - 0.11, d * 0.55]);
    },
    1,
  );
  const back: Vec3 = [0, y + 0.317, rear];
  put(
    "chair.back",
    "seat",
    "chair",
    back,
    "bezel",
    (m) => {
      // Shoulder shell narrows toward the head rather than obstructing entry.
      m.beam(
        [0, y - 0.08, rear],
        [0, y + 0.663, rear - 0.037],
        mul(across, w * 0.52),
        mul(front, 0.065),
        mul(across, w * 0.44),
        mul(front, 0.05),
      );
    },
    1,
  );
  for (let i = 0; i < p.padding; i++) {
    const t = (i + 0.5) / p.padding,
      at: Vec3 = [0, y + 0.56 * t, rear + 0.077 - 0.037 * t];
    put(
      "chair.pad" + String(i),
      "pad",
      "chair.back",
      at,
      "pad",
      (m) => {
        m.box(at, [w * (0.78 - 0.08 * t), 0.505 / p.padding, 0.058], -0.054);
      },
      0,
    );
  }
  const head: Vec3 = [0, y + 0.712, rear - 0.013];
  put(
    "chair.head",
    "head",
    "chair.back",
    head,
    "pad",
    (m) => {
      m.beam(
        [0, y + 0.61, rear - 0.013],
        [0, y + 0.801, rear - 0.035],
        mul(across, w * 0.384),
        mul(front, 0.084),
        mul(across, w * 0.29),
        mul(front, 0.062),
      );
    },
    1,
  );
  put(
    "chair.head.band",
    "trim",
    "chair.head",
    head,
    "metal",
    (m) => {
      m.box([0, y + 0.726, rear + 0.054], [w * 0.5, 0.019, 0.014], -0.06);
      for (const s of [-1, 1])
        m.tube(
          [s * w * 0.269, y + 0.643, rear + 0.079],
          [s * w * 0.22, y + 0.772, rear + 0.053],
          0.012,
          0.012,
          8,
        );
    },
    0,
  );
  for (const s of [-1, 1]) {
    const strap = "chair.strap" + String(s + 1);
    put(
      strap,
      "trim",
      "chair.back",
      [s * w * 0.294, y + 0.41, rear + 0.098],
      "joint",
      (m) => {
        m.box([s * w * 0.294, y + 0.41, rear + 0.105], [0.042, 0.37, 0.033], -0.06);
      },
      0,
    );
    put(
      strap + ".clip",
      "latch",
      strap,
      [s * w * 0.294, y + 0.37, rear + 0.13],
      "edge",
      (m) => {
        m.box([s * w * 0.294, y + 0.37, rear + 0.13], [0.059, 0.067, 0.019], -0.06);
      },
      0,
    );
    const flank: Vec3 = [s * w * 0.425, y + 0.247, rear + 0.062];
    put(
      "chair.side" + String(s + 1),
      "pad",
      "chair.back",
      flank,
      "pad",
      (m) => {
        m.box(flank, [w * 0.15, 0.538, 0.16], -0.067);
      },
      1,
    );
    const rail: Vec3 = [s * w * 0.49, y + 0.04, z];
    put(
      "chair.rail" + String(s + 1),
      "trim",
      "chair",
      rail,
      "metal",
      (m) => {
        m.box(rail, [0.049, 0.12, d]);
      },
      0,
    );
  }
  // Retain original hand ports and contact proxies. In the fitted edition the moving
  // yoke is rendered as children of those same datums, not a second static column.
  if (!detailed) yoke(p, l, put, quality);
  else {
    const hub: Vec3 = [0, l.cy - 0.235, p.yokeReach];
    put(
      "column",
      "yoke",
      "well",
      hub,
      "metal",
      (m) => {
        m.tube([0, l.floor, p.yokeReach + 0.073], hub, 0.065, 0.045, m.n(20, 10, 6));
      },
      1,
    );
  }
  consoles(
    p,
    l,
    detailed
      ? (id, role, parent, at, coat, draw, through) => {
          // Replace the shelf's dummy keys and bargraphs with real aircraft-specific hardware.
          if (!/\.(?:key|display|readout)/.test(id)) put(id, role, parent, at, coat, draw, through);
        }
      : put,
    quality,
    detailed,
  );
  bulkheads(p, l, put, quality, detailed);
  // A raised octagonal equipment rail and eight inset steel vanes are
  // deliberately opaque. The aft enclosure is not a second windshield.
  const centre: Vec3 = [0, cy + 0.012, -0.753];
  put(
    "aftWall",
    "plate",
    "liner",
    centre,
    "lining",
    (m) => {
      m.ring(centre, across, up, 0.712, 0, 8, Math.PI / 8);
      m.ring([0, cy + 0.012, -0.75], across, up, 0.693, 0.637, 8, Math.PI / 8);
    },
    1,
  );
  for (let i = 0; i < 8; i++) {
    const vertex = (i: number, r: number): Vec3 => [
      r * Math.cos((tau * (i + 0.5)) / 8),
      cy + 0.012 + r * Math.sin((tau * (i + 0.5)) / 8),
      -0.72,
    ];
    put(
      "aftWall.rail" + String(i),
      "rib",
      "aftWall",
      vertex(i, 0.63),
      "metal",
      (m) => {
        m.bar(vertex(i, 0.63), vertex(i + 1, 0.63), front, 0.045, 0.065);
      },
      1,
    );
    put(
      "aftWall.rib" + String(i),
      "rib",
      "aftWall",
      vertex(i, 0.54),
      "bezel",
      (m) => {
        m.bar(vertex(i, 0.32), vertex(i, 0.61), front, 0.022, 0.044);
      },
      0,
    );
  }
}
/** Two gripped uprights on a stepped spindle, rather than an ornamental
 * texture on the glazing. Grip centres are the public hand-target datums. */
function yoke(p: TieControls, l: Layout, put: Put, quality: GalleryGeometryQuality) {
  const eco = quality === "eco",
    detail = quality === "high" || quality === "ultra" ? quality : undefined,
    precise = quality === "ultra";
  const z = p.yokeReach,
    y = l.cy - 0.235,
    o: Vec3 = [0, y, z],
    a: Vec3 = [0, l.floor, z + 0.073];
  put(
    "column",
    "yoke",
    "well",
    o,
    "metal",
    (m) => {
      m.tube(a, o, 0.064, 0.05, eco ? 8 : m.n(14, 9, 6), !detail);
      m.box(o, [0.224, 0.163, 0.134]);
      m.tube(
        [0, y, z - 0.116],
        [0, y, z - 0.065],
        0.071,
        0.076,
        m.n(eco ? 8 : precise ? 32 : detail ? 20 : 16, 10, 8),
      );
    },
    1,
  );
  for (const s of [-1, 1]) {
    const h: Vec3 = [s * 0.088, y, z - 0.072];
    put(
      "column.lock" + String(s + 1),
      "trim",
      "column",
      h,
      "edge",
      (m) => {
        m.box(h, [0.023, 0.138, 0.015]);
        for (const t of [-1, 1])
          m.tube(
            [h[0], y + t * 0.048, z - 0.094],
            [h[0], y + t * 0.048, z - 0.08],
            0.014,
            0.014,
            detail ? 10 : 6,
          );
      },
      0,
    );
  }
  put(
    "column.hub",
    "plate",
    "column",
    o,
    "edge",
    (m) => {
      if (detail) {
        // Both radii meet the shoulder of the column. The back end is hidden;
        // an exposed rolled shoulder and visible cap cost less than two closed solids.
        const base: Vec3 = [0, y, z - 0.116],
          face: Vec3 = [0, y, z - 0.13],
          n = precise ? 32 : 16;
        m.tube(base, face, 0.057, 0.05, n, false);
        m.ring(face, up, across, 0.05, 0, n);
      } else m.tube([0, y, z - 0.13], [0, y, z - 0.116], 0.05, 0.057, eco ? 6 : 10);
    },
    1,
  );
  for (let j = 0; j < 4; j++) {
    const angle = (tau * j) / 4,
      b: Vec3 = [0.033 * Math.cos(angle), y + 0.033 * Math.sin(angle), z - 0.131];
    put(
      "column.hub.pin" + String(j),
      "bolt",
      "column.hub",
      b,
      "joint",
      (m) => {
        m.ring(b, up, across, 0.008, 0, precise ? 12 : eco ? 6 : 8);
      },
      0,
    );
  }
  const head: Vec3 = [0, y + 0.112, z + 0.026];
  const strip = detail ? lampFace(head) : undefined;
  put(
    "column.display",
    "panel",
    "column",
    head,
    "bezel",
    (m) => {
      m.box(head, [0.186, 0.076, 0.108], -0.16);
      strip?.hood(m);
    },
    1,
  );
  for (let i = 0; i < 6; i++) {
    const at: Vec3 = [-0.068 + i * 0.027, y + 0.118, z - 0.033];
    put(
      "column.led" + String(i),
      "display",
      "column.display",
      at,
      i % 3 === 0 ? "light" : "signal",
      (m) => {
        if (detail && strip) strip.lamp(m, i, detail);
        else m.box(at, [0.014, 0.012 + (i % 3) * 0.009, 0.009]);
      },
      0,
    );
  }
  for (const side of [-1, 1]) {
    const grip = l.grip(side),
      id = side < 0 ? "leftGrip" : "rightGrip",
      lo = add(grip, mul(up, -0.112)),
      hi = add(grip, mul(up, 0.093));
    put(
      id,
      "grip",
      "column",
      grip,
      "pad",
      (m) => {
        m.tube(lo, hi, 0.025, 0.022, m.n(eco ? 6 : precise ? 20 : detail ? 16 : 12, 7, 6), !detail);
        if (detail) {
          // The spindle meets the handle at its lower end. Close the exposed
          // underside and cover that join with a rounded heel stop.
          m.tube(add(lo, [0, -0.009, 0]), add(lo, [0, 0.012, 0]), 0.027, 0.033, 12);
        }
        m.tube(lo, [side * 0.08, y - 0.036, z], 0.026, 0.031, eco ? 6 : detail ? 12 : 8);
      },
      1,
    );
    put(
      id + ".cap",
      "key",
      id,
      hi,
      "metal",
      (m) => {
        if (detail) {
          // Cast shoulder narrows onto the handle shaft and flares only
          // beneath the thumbwheel. The button still uses its authored mount.
          m.beam(
            add(hi, [0, -0.036, 0.006]),
            add(hi, [0, 0.036, -0.006]),
            mul(across, 0.027),
            mul(front, 0.029),
            mul(across, 0.035),
            mul(front, 0.032),
          );
        } else m.box(hi, [0.068, 0.072, 0.062], -0.19);
      },
      1,
    );
    const button = add(hi, mul(front, -0.032));
    put(
      id + ".wheel",
      "key",
      id,
      hi,
      "edge",
      (m) => {
        m.tube(
          [hi[0] - 0.017, hi[1] + 0.033, hi[2] - 0.042],
          [hi[0] + 0.017, hi[1] + 0.033, hi[2] - 0.042],
          0.012,
          0.012,
          precise ? 16 : detail ? 12 : eco ? 6 : 8,
        );
      },
      0,
    );
    put(
      id + ".lamp",
      "display",
      id + ".cap",
      button,
      "signal",
      (m) => {
        m.box(button, [0.042, 0.025, 0.012], -0.19);
      },
      0,
    );
    for (let i = 0; i < 8; i++) {
      const at = add(lo, mul(up, 0.028 + 0.015 * i));
      put(
        id + ".ring" + String(i),
        "trim",
        id,
        at,
        "joint",
        (m) => {
          m.tube(at, add(at, mul(up, 0.005)), 0.026, 0.026, precise ? 12 : eco ? 6 : 8, false);
        },
        0,
      );
    }
  }
}
/** The shelf positions depend on cushion width, never on camera placement.
 * A shallow backwards rake makes keys visible beneath the pilot's sightline. */
function consoles(
  p: TieControls,
  l: Layout,
  put: Put,
  quality: GalleryGeometryQuality,
  fitted: boolean,
) {
  const eco = quality === "eco",
    detail = quality === "high" || quality === "ultra" ? quality : undefined;
  for (const side of [-1, 1]) {
    const id = side < 0 ? "portBank" : "starboardBank",
      x = side * (p.seatWidth / 2 + 0.197),
      y = l.floor + p.console;
    const o: Vec3 = [x, y - 0.065, 0.14];
    const display: Vec3 = [x, y + 0.105, 0.492];
    const gauge = detail && !fitted ? sideGauge(display, side, detail) : undefined;
    put(
      id,
      "panel",
      "well",
      o,
      "metal",
      (m) => {
        m.box(o, [0.267, 0.14, 0.85], -0.095);
        gauge?.stock(m);
      },
      1,
    );
    put(
      id + ".bed",
      "panel",
      id,
      o,
      "bezel",
      (m) => {
        m.box([x, y + 0.007, 0.14], [0.224, 0.022, 0.812], -0.095);
      },
      1,
    );
    for (let i = 0; i < p.keys; i++) {
      const z = -0.2 + (0.59 * i) / (p.keys - 1),
        h = y + 0.028 + 0.095 * (z - 0.14);
      const key = id + ".key" + String(i),
        base: Vec3 = [x, h, z];
      put(
        key,
        "key",
        id,
        base,
        i % 3 === 0 ? "edge" : "metal",
        (m) => {
          if (detail) {
            // Asymmetric key top raked toward the pilot. Retain 9 mm
            // between adjacent rocker envelopes even with every slot filled.
            m.beam(
              add(base, [0, -0.014, 0]),
              add(base, [0, 0.018, 0.002]),
              mul(across, 0.053),
              [0, 0.0017, 0.0175],
              mul(across, 0.043),
              [0, 0.003, 0.012],
            );
          } else m.box(base, [0.106, 0.028, 0.035], -0.095);
        },
        0,
      );
      const dot: Vec3 = [x + side * 0.079, h, z];
      put(
        key + ".indicator",
        "display",
        key,
        dot,
        i % 4 ? "signal" : "light",
        (m) => {
          if (detail || eco) {
            // Flush lens on the sloping deck, no buried sides or underside.
            const canted = 0.011 / Math.cos(0.095);
            const point = (a: number, b: number): Vec3 => [
              dot[0] + a * 0.006,
              y + 0.007 + canted + 0.0005 + Math.tan(0.095) * (dot[2] + b * 0.013 - 0.14),
              dot[2] + b * 0.013,
            ];
            m.sheet(up, point(-1, -1), point(1, -1), point(1, 1), point(-1, 1));
          } else m.box(dot, [0.012, 0.014, 0.026], -0.095);
        },
        0,
      );
    }
    put(
      id + ".display",
      "panel",
      id,
      display,
      "joint",
      (m) => {
        m.box(display, [0.204, 0.177, 0.11], 0.23);
        gauge?.plate(m);
      },
      1,
    );
    for (let j = 0; j < 5; j++) {
      const b: Vec3 = [x - 0.01, y + 0.05 + j * 0.026, 0.42 + j * 0.006];
      put(
        id + ".readout" + String(j),
        "display",
        id + ".display",
        b,
        j === 0 ? "light" : "signal",
        (m) => {
          if (gauge) gauge.readout(m, j);
          else m.box(b, [0.123 - (j % 3) * 0.028, 0.008, 0.014], 0.23);
        },
        0,
      );
    }
    // A continuous rail carries both stirrups. Brackets replace long bars
    // projecting through the outer skin at high installation positions.
    if (p.steps)
      put(
        id + ".stringer",
        "trim",
        "liner",
        [side * 0.823, l.cy + 0.216, -0.17],
        "bezel",
        (m) => {
          m.box([side * 0.823, l.cy + 0.216, -0.17], [0.06, 0.374, 0.31]);
        },
        1,
      );
    if (p.steps)
      for (let i = 0; i < 2; i++) {
        const a: Vec3 = [side * 0.621, l.cy + 0.1 + 0.235 * i, -0.17];
        put(
          id + ".stirrup" + String(i),
          "step",
          "liner",
          a,
          "edge",
          (m) => {
            m.bar(add(a, mul(front, -0.135)), add(a, mul(front, 0.135)), up, 0.039, 0.033);
            for (const z of [-0.125, 0.125]) {
              const r = add(a, mul(front, z));
              m.tube(r, add(r, mul(across, side * 0.217)), 0.017, 0.021, 7);
            }
          },
          1,
        );
      }
  }
}
/** Recessed triangular instrument cassettes encircle both ends of the seat.
 * Mirror positions only: the stock and lamp channels remain independently
 * adjustable. The top stays clear for the boarding cylinder. */
function bulkheads(
  p: TieControls,
  l: Layout,
  put: Put,
  quality: GalleryGeometryQuality,
  detailed: boolean,
) {
  const eco = quality === "eco",
    detail = quality === "high" || quality === "ultra" ? quality : undefined;
  for (const s of [-1, 1]) {
    const lamp = l.lights(s),
      name = s < 0 ? "wallL" : "wallR";
    put(
      name,
      "panel",
      "liner",
      lamp,
      "metal",
      (m) => {
        m.box(lamp, [0.089, 0.122, 0.76]);
      },
      1,
    );
    for (let i = 0; i < 3; i++) {
      const line: Vec3 = [lamp[0] - s * 0.056, lamp[1] - 0.039 + i * 0.039, lamp[2]];
      put(
        name + ".lamp" + String(i),
        "lamp",
        name,
        line,
        "light",
        (m) => {
          m.tube(
            add(line, mul(front, -0.289)),
            add(line, mul(front, 0.289)),
            0.011,
            0.011,
            eco ? 5 : 8,
          );
        },
        1,
      );
    }
    // The new consoles occupy the old forward indicator carriers. Keeping both hides the side CRTs from the actual pilot eye. Rear lining is unchanged.
    for (const q of detailed ? [-1] : [-1, 1]) {
      const face = name + (q < 0 ? ".rear" : ".front"),
        z = q * 0.558;
      const a: Vec3 = [s * 0.34, l.cy + 0.6, z],
        b: Vec3 = [s * 0.79, l.cy + 0.23, z],
        c: Vec3 = [s * 0.746, l.cy - 0.33, z],
        d: Vec3 = [s * 0.34, l.cy - 0.6, z];
      const out = mul(front, -q);
      const pressed = q === 1 ? detail : undefined;
      put(
        face,
        "panel",
        "liner",
        mid(a, c),
        "bezel",
        (m) => {
          m.sheet(out, a, b, c);
          m.sheet(out, a, c, d);
          if (pressed) {
            // Move the two diagonal ties to the perimeter; they must
            // not pass through the new raised cabinets.
            for (const [u, v] of [
              [a, b],
              [b, c],
              [c, d],
              [d, a],
            ] as const)
              m.bar(u, v, out, 0.027, 0.036);
            registerBed(m, s, l.cy, z, pressed);
            return;
          }
          for (const [u, v] of [
            [a, b],
            [a, c],
            [b, d],
            [c, d],
            [b, c],
          ] as const)
            m.bar(u, v, out, 0.042, 0.048);
        },
        1,
      );
      for (const sy of [-1, 1])
        for (let i = 0; i < 5; i++) {
          const o: Vec3 = [s * (0.58 + 0.033 * i), l.cy + sy * (0.242 - 0.021 * i), z - q * 0.032];
          put(
            face + (sy > 0 ? ".high" : ".low") + String(i),
            "display",
            face,
            o,
            i === 3 ? "light" : "signal",
            (m) => {
              if (pressed) registerLamp(m, s, sy, l.cy, z, i, pressed);
              else if (eco) {
                // Thin single-sided apertures are sufficient on the Eco strip.
                const len = (0.098 - (i % 3) * 0.021) / 2;
                const corner = (a: number, b: number): Vec3 =>
                  add(o, [a * 0.0075, b * len, q * 0.0313]);
                m.sheet(out, corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
              } else m.box(o, [0.015, 0.098 - (i % 3) * 0.021, 0.011]);
            },
            0,
          );
        }
    }
  }
}
