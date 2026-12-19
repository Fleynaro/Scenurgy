import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { goldLeaderStation } from "./live-cockpit";
import { rocker, fascia, shroud, buckle, handrest } from "./pilot-trim";
import { dial } from "../../shared/instrument-face";
import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mid, mul, up } from "../../shared/sheet-metal";
import { block, mix, pipe as shaft, sides, type Frame, type Put } from "./frame";
import type { YWingControls } from "./parameters";

/** @param p - Glazing, canopy position and roof ornament. @param f - Hinge
 * frame. @param put - Occurrence tree. The front, side lights, opaque roof
 * and rear bulkhead share six rim points. All rotate about a single axle.
 * Eye clearance is tightest at the aft end: 740 mm to the roof above the sill. */
export function canopy(p: YWingControls, f: Frame, put: Put) {
  const { at, pitch, move } = f;
  const lid = (x: number, y: number, z: number) => move(at(x, y, z)),
    gauge = (0.044 * p.frame) / 100;
  const roof = lid(0, 1.198, 3.814);
  put("canopy", "roof", "pod", roof, "cast", (m) => {
    m.box(roof, [1.035, 0.079, 1.488], pitch);
  });
  const low = (d: number, z: number) => lid(d * 0.64, 0.46, z);
  const high = (d: number, z: number) => lid(d * 0.505, 1.18, z);
  // One optical range per pane; no highlights or impostor scene in glass.
  put("windshield", "pane", "canopy", lid(0, 0.82, 5.1), "glass", (m) => {
    m.sheet(front, low(-1, 5.64), low(1, 5.64), high(1, 4.55), high(-1, 4.55));
  });
  put("bulkhead", "frame", "canopy", lid(0, 0.82, 3.07), "cast", (m) => {
    m.sheet(mul(front, -1), low(-1, 3.07), low(1, 3.07), high(1, 3.07), high(-1, 3.07));
  });
  for (const [name, y, z, w] of [
    ["lip", 0.46, 5.64, 0.64],
    ["top", 1.18, 4.55, 0.505],
    ["axle", 0.46, 3.07, 0.69],
  ] as const)
    shaft(
      put,
      "canopy." + name,
      name === "axle" ? "hinge" : "frame",
      "canopy",
      "cast",
      lid(-w, y, z),
      lid(w, y, z),
      gauge,
    );
  for (const d of sides) {
    const id = d < 0 ? "port.window" : "starboard.window";
    const a = high(d, 3.07),
      b = high(d, 4.55),
      c = low(d, 5.64),
      u = low(d, 3.07);
    const aa = mix(a, b, 0.68),
      bb = mix(u, c, 0.389);
    const normal = mul(across, d);
    put(id, "pane", "canopy", mid(a, bb), "glass", (m) => {
      m.sheet(normal, a, aa, bb, u);
    });
    put(id + ".quarter", "pane", "canopy", mid(aa, c), "glass", (m) => {
      m.sheet(normal, aa, b, c, bb);
    });
    for (const [name, start, end] of [
      ["rear", a, u],
      ["post", aa, bb],
      ["bow", b, c],
      ["seal", c, u],
      ["crown", a, b],
    ] as const)
      shaft(
        put,
        id + "." + name,
        name === "seal" ? "gasket" : "frame",
        "canopy",
        "cast",
        start,
        end,
        name === "post" ? gauge * 0.73 : gauge,
      );
    shaft(
      put,
      id + ".lock",
      "hinge",
      "pod",
      "cast",
      at(d * 0.613, 0.46, 3.07),
      at(d * 0.766, 0.46, 3.07),
      0.082,
      1,
    );
    block(
      put,
      id + ".sill",
      "gasket",
      "pod",
      "graphite",
      at(d * 0.599, 0.424, 4.36),
      [0.086, 0.077, 2.53],
    );
  }
  if (p.fragments) {
    const a = lid(0, 1.225, 3.721),
      b = lid(0, 1.382, 3.721);
    put("canopy.boss", "mount", "canopy", mid(a, b), "cast", (m) => {
      m.tube(a, b, 0.291, 0.228, m.n(22, 14, 8));
    });
    for (const d of sides) {
      const id = d < 0 ? "port.finial" : "starboard.finial";
      block(
        put,
        id,
        "fixture",
        "canopy.boss",
        "steel",
        lid(d * 0.128, 1.409, 3.893),
        [0.119, 0.129, 0.531],
        2,
        pitch,
      );
      shaft(
        put,
        id + ".fillet",
        "fixture",
        id,
        "graphite",
        lid(d * 0.128, 1.414, 4.145),
        lid(d * 0.128, 1.414, 4.796),
        0.026,
        1,
      );
    }
  }
}

/** @param p - Pilot fit. @param f - Shared station. @param put - Visible
 * parts. @param quality - Only consulted during near fabrication. The pilot projection looks along +Z. The instrument face lies
 * behind the windscreen sill and stays below the eye through the full seat
 * travel. The port/starboard consoles angle inward toward the occupant. */
export function interior(p: YWingControls, f: Frame, put: Put, quality: GalleryGeometryQuality) {
  const close = quality === "high" || quality === "ultra";
  const fine = quality === "ultra";
  const pipe: typeof shaft =
    quality !== "eco"
      ? shaft
      : (sink, id, role, parent, coat, a, b, r, through = 2, q = r) => {
          sink(
            id,
            role,
            parent,
            mid(a, b),
            coat,
            (m) => {
              m.tube(a, b, r, q, 6);
            },
            through,
          );
        };

  const { at, seat } = f;
  const z = seat[2];
  block(put, "pilot", "seat", "pod.floor", "cast", at(0, -0.195, z), [0.494, 0.147, 0.529], 1);
  block(put, "pilot.pad", "cushion", "pilot", "pad", at(0, -0.067, z), [0.568, 0.128, 0.548], 1);
  block(
    put,
    "pilot.back",
    "cushion",
    "pilot",
    "pad",
    at(0, 0.274, z - 0.315),
    [0.59, 0.766, 0.133],
    1,
    -0.158,
  );
  block(
    put,
    "pilot.rest",
    "cushion",
    "pilot",
    "pad",
    at(0, 0.773, z - 0.388),
    [0.366, 0.276, 0.143],
    1,
    -0.14,
  );
  for (const d of sides) {
    const id = d < 0 ? "port.console" : "starboard.console";
    if (close) {
      const belt = at(d * 0.155, 0.312, z - 0.248);
      put(
        id + ".belt",
        "restraint",
        "pilot",
        belt,
        "dark",
        (m) => {
          m.box(belt, [0.077, 0.698, 0.028], -0.158);
          buckle(m, at, d, z);
        },
        0,
      );
    } else
      block(
        put,
        id + ".belt",
        "restraint",
        "pilot",
        "dark",
        at(d * 0.155, 0.312, z - 0.248),
        [0.077, 0.698, 0.028],
        0,
        -0.158,
      );
    block(
      put,
      id,
      "panel",
      "pod.floor",
      "graphite",
      at(d * 0.498, -0.127, 4.461),
      [0.252, 0.267, 1.969],
      1,
    );
    block(
      put,
      id + ".rail",
      "frame",
      id,
      "cast",
      at(d * 0.501, 0.018, 4.475),
      [0.244, 0.03, 1.905],
      1,
    );
    // Flank consoles are an angled face, not a painted image of controls.
    const outer = at(d * 0.609, 0, 4.38),
      inner = at(d * 0.315, 0, 5.018);
    const face = (t: number, y: number, w = 0) =>
      add(mix(outer, inner, t), [-d * 0.909 * w, y, -0.417 * w]);
    const n: Vec3 = [-d * 0.909, 0, -0.417];
    const meters = close
      ? Array.from({ length: 4 }, (_, i) => {
          const t = 0.128 + 0.229 * i;
          return dial(
            face(t, 0.214),
            face(t, 0.214, 0.04),
            0.054,
            0.36 + 0.21 * d + 0.074 * i,
            fine ? 24 : 16,
            i % 2 === 0 ? "needle" : "levels",
          );
        })
      : [];
    put(
      id + ".bank",
      "panel",
      id,
      face(0.5, 0.215),
      "graphite",
      (m) => {
        if (p.detailedCockpit && d === 1) {
          // Leave a relief above the retained switchgear for the repeater's lower corner.
          m.sheet(n, face(0, -0.056), face(0.69, -0.056), face(0.69, 0.427), face(0, 0.427));
          m.sheet(n, face(0.69, -0.056), face(1, -0.056), face(1, 0.358), face(0.69, 0.427));
        } else {
          m.sheet(n, face(0, -0.056), face(1, -0.056), face(1, 0.427), face(0, 0.427));
        }
        // The dark backing is the same substrate as the bank, not luminous glass.
        for (const meter of meters) meter.plate(m);
      },
      1,
    );
    // Place switchgear on the actual inclined bank. Horizontal consoles
    // occlude those faces from the eye even if they look fine from above.
    for (let i = 0; i < p.switches; i++) {
      const t = 0.09 + (0.82 * (i + 0.5)) / p.switches,
        name = id + ".switch" + String(i);
      if (close) {
        const key = rocker(face, t, i % 3 === 0);
        put(name, "button", id + ".bank", face(t, 0.105, 0.02), "cast", key.body, 0);
        put(
          name + ".cap",
          "lamp",
          name,
          face(t, 0.105, 0.035),
          i % 3 === 0 ? "amber" : "red",
          key.lamp,
          0,
        );
        continue;
      }
      pipe(
        put,
        name,
        "button",
        id + ".bank",
        "cast",
        face(t, 0.105, 0.007),
        face(t, 0.105, 0.033),
        0.021,
        0,
      );
      pipe(
        put,
        name + ".cap",
        "lamp",
        name,
        i % 3 === 0 ? "amber" : "red",
        face(t, 0.105, 0.033),
        face(t, 0.105, 0.037),
        0.012,
        0,
      );
    }
    for (const [i, j] of [
      [0.02, 0.48],
      [0.52, 0.98],
    ] as const) {
      const name = id + (i < 0.5 ? ".left" : ".right");
      put(
        name,
        "seam",
        id + ".bank",
        face((i + j) * 0.5, 0.22),
        "copper",
        (m) => {
          for (const u of [i, j])
            m.sheet(
              n,
              face(u, 0.073, 0.004),
              face(u + 0.006, 0.073, 0.004),
              face(u + 0.006, 0.366, 0.004),
              face(u, 0.366, 0.004),
            );
          for (const h of [0.07, 0.366])
            m.sheet(
              n,
              face(i, h, 0.004),
              face(j + 0.006, h, 0.004),
              face(j + 0.006, h + 0.003, 0.004),
              face(i, h + 0.003, 0.004),
            );
        },
        0,
      );
    }
    for (let i = 0; i < 4; i++) {
      const u = 0.128 + 0.229 * i,
        lamp = id + ".face" + String(i);
      const meter = meters[i];
      if (meter) {
        put(
          lamp,
          "instrument",
          id + ".bank",
          face(u, 0.214, 0.017),
          "steel",
          (m) => {
            meter.casing(m);
            meter.scale(m);
            fascia(m, face, u, fine);
          },
          1,
        );
        put(
          lamp + ".light",
          "lamp",
          lamp,
          face(u, 0.214, 0.038),
          i % 2 === 0 ? "red" : "amber",
          meter.light,
          1,
        );
      } else {
        pipe(
          put,
          lamp,
          "instrument",
          id + ".bank",
          "steel",
          face(u, 0.214),
          face(u, 0.214, 0.034),
          0.054,
          1,
        );
        pipe(
          put,
          lamp + ".light",
          "lamp",
          lamp,
          i % 2 === 0 ? "red" : "amber",
          face(u, 0.214, 0.033),
          face(u, 0.214, 0.043),
          0.041,
          1,
        );
      }
      for (const row of [0, 1, 2])
        pipe(
          put,
          lamp + ".led" + String(row),
          "lamp",
          lamp,
          row === 1 ? "amber" : "red",
          face(u + 0.042 * (row - 1), 0.298),
          face(u + 0.042 * (row - 1), 0.298, 0.008),
          0.007,
          0,
        );
    }
    // Two gaskets, laid directly onto the console's top lip.
    pipe(
      put,
      id + ".guard",
      "frame",
      id,
      "steel",
      face(0.03, 0.414, 0.023),
      face(p.detailedCockpit && d === 1 ? 0.66 : 0.98, 0.414, 0.023),
      0.014,
      1,
    );
  }
  if (p.detailedCockpit) return goldLeaderStation(f, put, quality);
  block(put, "dash", "panel", "pod", "graphite", at(0, 0.074, 5.37), [0.711, 0.672, 0.339], 1);
  if (close)
    put(
      "dash.top",
      "panel",
      "dash",
      at(0, 0.419, 5.401),
      "dark",
      (m) => {
        shroud(m, at, fine);
      },
      1,
    );
  else
    block(put, "dash.top", "panel", "dash", "dark", at(0, 0.419, 5.401), [0.771, 0.051, 0.438], 1);
  block(
    put,
    "dash.board",
    "panel",
    "dash",
    "steel",
    at(0.04, 0.246, 5.16),
    [0.334, 0.21, 0.106],
    1,
  );
  const mainDials = (d: number) => {
    const x = 0.038 + d * 0.078;
    return dial(
      at(x, 0.24, 5.109),
      at(x, 0.24, 5.051),
      0.065,
      d < 0 ? 0.73 : 0.39,
      fine ? 32 : 20,
      d < 0 ? "needle" : "ladder",
    );
  };
  for (const d of sides) {
    const x = 0.038 + d * 0.078,
      id = d < 0 ? "dash.port" : "dash.starboard";
    if (close) {
      const meter = mainDials(d);
      put(
        id,
        "instrument",
        "dash.board",
        at(x, 0.24, 5.088),
        "graphite",
        (m) => {
          meter.casing(m);
          meter.plate(m);
        },
        1,
      );
      put(id + ".lamp", "lamp", id, at(x, 0.24, 5.055), d > 0 ? "red" : "amber", meter.light, 1);
    } else {
      pipe(
        put,
        id,
        "instrument",
        "dash.board",
        "graphite",
        at(x, 0.24, 5.115),
        at(x, 0.24, 5.061),
        0.065,
        1,
      );
      pipe(
        put,
        id + ".lamp",
        "lamp",
        id,
        d > 0 ? "red" : "amber",
        at(x, 0.24, 5.062),
        at(x, 0.24, 5.048),
        0.043,
        1,
      );
    }
    for (const side of sides)
      pipe(
        put,
        id + ".fastener" + String(side + 1),
        "button",
        id,
        "steel",
        at(x + side * 0.061, 0.325, 5.11),
        at(x + side * 0.061, 0.325, 5.097),
        0.008,
        0,
      );
  }
  // Silkscreen borders and screws sit on separate ranges on the board.
  // The dark telltales are transparent-looking lens bezels with narrow lamps.
  for (const d of sides) {
    const x = 0.04 + d * 0.08;
    put(
      d < 0 ? "dash.leftTrim" : "dash.rightTrim",
      "seam",
      "dash.board",
      at(x, 0.25, 5.107),
      "shell",
      (m) => {
        if (close) mainDials(d).scale(m);
        for (const s of sides) {
          m.box(at(x + s * 0.078, 0.246, 5.106), [0.003, 0.187, 0.004]);
          m.box(at(x, 0.246 + s * 0.094, 5.106), [0.16, 0.003, 0.004]);
        }
      },
      0,
    );
    for (let i = 0; i < 4; i++)
      block(
        put,
        "dash.tick" + String(d + 1) + String(i),
        "lamp",
        "dash.board",
        i === 3 ? "display" : "amber",
        at(x - 0.042 + i * 0.024, 0.165, 5.104),
        [0.015, 0.009, 0.009],
        0,
      );
  }
  // Two short triangular returns close the console under the coaming.
  // The ceiling of each return follows the hinge sill, not the moving glass.
  for (const d of sides) {
    const id = d < 0 ? "port.console" : "starboard.console";
    put(
      id + ".return",
      "frame",
      id,
      at(d * 0.46, 0.434, 4.916),
      "cast",
      (m) => {
        m.sheet(
          up,
          at(d * 0.609, 0.427, 4.38),
          at(d * 0.315, 0.427, 5.018),
          at(d * 0.315, 0.427, 5.63),
          at(d * 0.612, 0.427, 5.63),
        );
        m.sheet(
          mul(across, -d),
          at(d * 0.315, 0.427, 5.018),
          at(d * 0.315, 0.427, 5.63),
          at(d * 0.315, 0.0, 5.63),
          at(d * 0.315, 0.0, 5.018),
        );
      },
      1,
    );
    pipe(
      put,
      id + ".stay",
      "hinge",
      id,
      "steel",
      at(d * 0.583, 0.425, 4.456),
      at(d * 0.506, 0.447, 5.407),
      0.016,
      1,
    );
  }
  // The bell, lower switches and broad hose reflect the close cockpit
  // view. Scene lighting is separate from the small emissive components.
  const aperture = at(-0.212, 0.228, 5.074);
  put(
    "dash.bell",
    "instrument",
    "dash",
    aperture,
    "shell",
    (m) => {
      m.tube(
        at(-0.212, 0.228, 5.188),
        aperture,
        0.047,
        0.09,
        m.n(fine ? 40 : close ? 28 : 22, 12, 8),
        false,
      );
      m.ring(aperture, up, across, 0.09, 0.079, m.n(fine ? 40 : close ? 28 : 22, 12, 8));
    },
    1,
  );
  if (close) {
    const b = at(-0.212, 0.228, 5.163);
    put(
      "dash.bell.core",
      "lamp",
      "dash.bell",
      at(-0.212, 0.228, 5.1715),
      "steel",
      (m) => {
        m.ring(b, up, across, 0.055, 0, fine ? 32 : 20);
        // Inset ribs within the bell; a plain back plate closes its bore.
        for (let i = 0; i < (fine ? 12 : 6); i++) {
          const a = (i * Math.PI) / (fine ? 6 : 3);
          m.ring(add(b, [0, 0, -0.004]), up, across, 0.049, 0.008, 1, a, 0.15);
        }
        m.tube(b, add(b, [0, 0, -0.016]), 0.014, 0.011, 12);
        m.ring(add(aperture, [0, 0, -0.001]), up, across, 0.087, 0.084, fine ? 40 : 24);
      },
      1,
    );
  } else
    pipe(
      put,
      "dash.bell.core",
      "lamp",
      "dash.bell",
      "steel",
      at(-0.212, 0.228, 5.18),
      at(-0.212, 0.228, 5.163),
      0.053,
      1,
    );
  block(
    put,
    "dash.strip",
    "instrument",
    "dash",
    "cast",
    at(-0.016, 0.072, 5.141),
    [0.279, 0.088, 0.108],
    1,
  );
  for (let i = 0; i < 3; i++) {
    if (close) {
      const x = -0.106 + i * 0.083;
      put(
        "dash.knob" + String(i),
        "button",
        "dash.strip",
        at(x, 0.069, 5.069),
        "shell",
        (m) => {
          const start = at(x, 0.069, 5.087),
            end = at(x, 0.069, 5.042),
            segments = fine ? 24 : 16;
          m.tube(start, add(end, [0, 0, 0.007]), 0.026, 0.026, segments, false);
          m.tube(add(end, [0, 0, 0.007]), end, 0.026, 0.021, segments, false);
          m.ring(end, up, across, 0.021, 0, segments);
          if (fine)
            for (let j = 0; j < 8; j++) {
              const a = (j * Math.PI) / 4;
              m.ring(add(end, [0, 0, -0.002]), up, across, 0.021, 0.015, 1, a, 0.16);
            }
        },
        0,
      );
    } else
      pipe(
        put,
        "dash.knob" + String(i),
        "button",
        "dash.strip",
        "shell",
        at(-0.106 + i * 0.083, 0.069, 5.096),
        at(-0.106 + i * 0.083, 0.069, 5.042),
        0.026,
        0,
      );
  }
  const points = [
    at(-0.132, 0.052, 5.067),
    at(-0.247, 0.037, 5.042),
    at(-0.291, 0.08, 5.04),
    at(-0.291, 0.343, 5.04),
    at(-0.244, 0.386, 5.042),
    at(0.249, 0.386, 5.056),
    at(0.311, 0.332, 5.024),
    at(0.331, 0.118, 4.997),
    at(0.361, 0.073, 4.938),
  ];
  for (let j = 1; j < points.length; j++) {
    const a = points[j - 1],
      b = points[j];
    if (!a || !b) continue;
    const id = "dash.hose" + String(j);
    if (close)
      put(
        id,
        "lead",
        "dash",
        mid(a, b),
        "steel",
        (m) => {
          m.tube(a, b, 0.021, 0.021, fine ? 16 : 12);
          // Smooth broad compression collars cover the hand-off on either
          // side of each elbow. They stop before the first rib on a long run.
          if (fine && j !== 5) m.tube(a, mix(a, b, 0.1), 0.026, 0.025, 16, false);
        },
        1,
      );
    else pipe(put, id, "lead", "dash", "steel", a, b, 0.021, 1);
    const n = Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 0.023);
    // Corrugations share one ownership range per length of hose, not a new
    // mesh for every thread. Endpoint rings are kept inside the end planes.
    if (n > 0)
      put(
        id + ".ribs",
        "rib",
        id,
        mid(a, b),
        "shell",
        (m) => {
          for (let i = 0; i < n; i++)
            m.tube(
              mix(a, b, (i + 0.25) / n),
              mix(a, b, (i + 0.75) / n),
              0.024,
              0.024,
              quality === "eco" ? 5 : fine ? 12 : 8,
              false,
            );
        },
        0,
      );
  }
  pipe(
    put,
    "control",
    "control",
    "pod.floor",
    "steel",
    at(0, -0.258, 4.635),
    at(0, 0.233, 4.507),
    0.03,
    1,
  );
  if (close) {
    put(
      "grip",
      "control",
      "control",
      at(0, 0.233, 4.507),
      "pad",
      (m) => {
        const point = (x: number) => at(x, 0.233, 4.507);
        m.tube(point(-0.12), point(0.12), 0.029, 0.029, fine ? 24 : 16, false);
        // Raised hand stops on the crossbar. Sleeves terminate inside the
        // two rubber grips; no disconnected end discs are necessary.
        for (const d of sides) {
          m.tube(point(d * 0.057), point(d * 0.077), 0.03, 0.034, fine ? 18 : 12, false);
          if (fine)
            for (const t of [0.033, 0.045])
              m.tube(point(d * t), point(d * (t + 0.006)), 0.03, 0.031, 14, false);
        }
      },
      1,
    );
  } else
    pipe(
      put,
      "grip",
      "control",
      "control",
      "pad",
      at(-0.134, 0.233, 4.507),
      at(0.134, 0.233, 4.507),
      0.029,
      1,
    );
  for (const d of sides) {
    if (close) {
      const a = at(d * 0.122, 0.216, 4.507),
        b = at(d * 0.122, 0.333, 4.485);
      put(
        d < 0 ? "left.grip" : "right.grip",
        "control",
        "grip",
        mid(a, b),
        "dark",
        (m) => {
          handrest(m, a, b, fine);
        },
        1,
      );
    } else
      pipe(
        put,
        d < 0 ? "left.grip" : "right.grip",
        "control",
        "grip",
        "dark",
        at(d * 0.122, 0.216, 4.507),
        at(d * 0.122, 0.333, 4.485),
        0.038,
        1,
      );
  }
}
