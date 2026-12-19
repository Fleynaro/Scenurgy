import type { Vec3 } from "@scenurgy/contracts";
import {
  glassModule,
  grip,
  annunciator,
  station,
  type CabinSink,
} from "../../shared/rebel-cockpit-hardware";
import type { Detail, Register } from "./frames";

/** The short, single-seat V-19 has no Squadrons appearance. Retain the Clone
 * Wars canopy and knee well; the original Republic-facing instrumentation is
 * fitted to that existing volume, not translated from an X- or a Y-wing. */
export function torrentInstruments(put: Register, d: Detail) {
  const q = d.ultra ? "ultra" : d.fine ? "high" : "standard";
  const role = {
    panel: "console",
    screen: "screen",
    trim: "bezel",
    control: "stick",
    lamp: "screen",
  } as const;
  const stock = {
    shell: "cast",
    edge: "rim",
    trim: "gold",
    rubber: "seat",
    lens: "scopeGlass",
    lamp: "amber",
    etched: "plate",
  } as const;
  const emit: CabinSink = (id, host, k, m, c, draw, through = 1) =>
    put(
      id,
      role[k],
      host,
      c,
      m === "lamp" && id.endsWith("boost") ? "cyan" : stock[m],
      draw,
      k === "trim" ? 0 : through,
    );
  const c: Vec3 = [0, 0.28, 0.845];
  const face = station(c, 0.24);
  // A cast inverted-U saddle leaves foot clearance beneath the scope. Its
  // sweeping brow tapers at both ends rather than masking the windscreen.
  emit("republic.saddle", "bath", "panel", "shell", c, (m) => {
    const rim = (angle: number, inner: boolean, rear: boolean) =>
      face.at(
        Math.cos(angle) * (inner ? 0.151 : 0.196),
        Math.sin(angle) * (inner ? 0.151 : 0.19),
        rear ? -0.105 : -0.02,
      );
    for (let i = 0, N = m.n(d.fine ? 38 : 24, 14, 7); i < N; i++) {
      const a = (i * Math.PI) / N,
        b = ((i + 1) * Math.PI) / N;
      const n: Vec3 = [Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0];
      m.sheet(
        n,
        rim(a, false, true),
        rim(b, false, true),
        rim(b, false, false),
        rim(a, false, false),
      );
      m.sheet(
        face.n,
        rim(a, false, false),
        rim(b, false, false),
        rim(b, true, false),
        rim(a, true, false),
      );
      m.sheet(
        [-n[0], -n[1], 0],
        rim(a, true, false),
        rim(b, true, false),
        rim(b, true, true),
        rim(a, true, true),
      );
    }
    for (const s of [-1, 1]) {
      m.box([s * 0.168, 0.162, 0.918], [0.043, 0.246, 0.115], 0.07);
      m.tube([s * 0.168, 0.16, 0.925], [s * 0.38, 0.1, 0.847], 0.02, 0.016, m.n(14, 8, 5));
      m.tube([s * 0.372, -0.03, 0.86], [s * 0.411, 0.11, 0.52], 0.036, 0.022, m.n(18, 9, 5));
      m.box([s * 0.363, 0.052, 0.44], [0.12, 0.071, 0.42], 0.03);
    }
  });
  // Swept shell liners hide the slab faces of the exterior keel from the
  // seated pilot without changing its exterior, canopy opening or seat travel.
  for (const s of [-1, 1]) {
    const key = "sidewall." + (s < 0 ? "port" : "starboard");
    const wall = (y: number, z: number, inset = 0): Vec3 => [
      s * (0.46 + 0.039 * ((y + 0.35) / 0.67) - inset),
      y,
      z,
    ];
    put(
      key,
      "panel",
      "bath",
      wall(-0.012, 0.51),
      "liner",
      (m) => {
        for (let j = 0; j < 4; j++) {
          const a = 0.125 + j * 0.246,
            b = a + 0.238;
          m.sheet([-s, 0, 0], wall(-0.36, a), wall(-0.36, b), wall(0.315, b), wall(0.315, a));
          m.tube(wall(0.299, a, 0.001), wall(0.299, b, 0.001), 0.009, 0.009, m.n(12, 7, 5));
        }
      },
      1,
    );
    put(
      key + ".loom",
      "tube",
      key,
      wall(0.19, 0.62),
      "iron",
      (m) => {
        for (let i = 0; i < 3; i++) {
          const y = 0.183 + i * 0.014;
          m.tube(wall(y, 0.26, 0.012), wall(y, 0.877, 0.012), 0.005, 0.005, m.n(10, 6, 4));
          m.tube(wall(y, 0.877, 0.012), wall(y - 0.045, 1.016, 0.012), 0.005, 0.005, m.n(10, 6, 4));
        }
        for (let j = 0; j < 5; j++) {
          const z = 0.31 + j * 0.131;
          m.tube(wall(0.177, z, 0.015), wall(0.216, z, 0.015), 0.006, 0.006, m.n(8, 5, 4));
        }
      },
      0,
    );
    // Quarter-turn access covers and a louvred duct occupy the narrow
    // triangular spandrel behind each screen.
    const inset = station([s * 0.294, 0.304, 0.975], 0.13, s * 0.08);
    put(
      key + ".upper",
      "hatch",
      key,
      inset.c,
      "liner",
      (m) => {
        m.box(inset.at(0, 0, -0.018), [0.196, 0.115, 0.038], 0.07);
        for (let j = 0; j < 6; j++) {
          const x = -0.072 + j * 0.028;
          m.tube(
            inset.at(x, -0.034, 0.006),
            inset.at(x + 0.017, 0.035, 0.006),
            0.006,
            0.005,
            m.n(10, 5, 4),
          );
        }
      },
      1,
    );
  }
  put(
    "instrument.backplane",
    "panel",
    "bath",
    [0, 0.128, 0.999],
    "liner",
    (m) => {
      // Backplane below the coaming, open at both sides over the foot pedals.
      const p = station([0, 0.148, 0.997], 0.13);
      m.sheet(
        p.n,
        p.at(-0.435, 0.167),
        p.at(0.435, 0.167),
        p.at(0.397, -0.195),
        p.at(-0.397, -0.195),
      );
      for (const x of [-0.3, -0.13, 0.13, 0.3])
        m.tube(p.at(x, -0.128, 0.012), p.at(x, -0.162, 0.014), 0.018, 0.012, m.n(12, 6, 4));
    },
    1,
  );
  put(
    "republic.saddle.scale",
    "bezel",
    "republic.saddle",
    c,
    "buff",
    (m) => {
      // Debossed radial scale inlays and six captive fasteners follow the
      // actual casting instead of a colour gradient painted on the monitor.
      for (let i = 0, N = d.fine ? 26 : 14; i <= N; i++) {
        const a = (i * Math.PI) / N,
          x = Math.cos(a),
          y = Math.sin(a);
        const r1 = 0.159,
          r2 = i % 3 === 0 ? 0.178 : 0.168;
        const at = (r: number) => face.at(x * r, y * r, -0.016);
        m.tube(at(r1), at(r2), 0.0014, 0.0014, m.n(8, 4, 3));
      }
      for (let i = 0; i <= 6; i++) {
        const a = (i * Math.PI) / 6,
          x = 0.186 * Math.cos(a),
          y = 0.18 * Math.sin(a);
        m.tube(face.at(x, y, -0.021), face.at(x, y, -0.012), 0.0042, 0.0038, m.n(8, 5, 4));
      }
    },
    0,
  );
  put(
    "republic.safetyplate",
    "panel",
    "republic.saddle",
    [0, -0.003, 0.868],
    "liner",
    (m) => {
      const f = station([0, 0.003, 0.878], 0.25);
      m.box(f.at(0, 0, -0.012), [0.23, 0.05, 0.025], 0.2);
      for (let i = 0; i < 11; i++)
        m.tube(
          f.at(-0.094 + i * 0.018, -0.012, 0.01),
          f.at(-0.085 + i * 0.018, 0.012, 0.01),
          0.0025,
          0.0025,
          6,
        );
    },
    0,
  );

  // Unlike the X/Y, contacts share one round repeater, while a narrow left
  // bus meter and wider right-hand schematic occupy separate angled cheeks.
  glassModule(emit, "radar", "republic.saddle", face, 0.208, 0.208, q, true);
  const energy = station([0.279, 0.194, 0.776], 0.35, 0.2);
  const systems = station([-0.294, 0.21, 0.77], 0.31, -0.23);
  glassModule(emit, "energy", "republic.saddle", energy, 0.121, 0.133, q);
  glassModule(emit, "systems", "republic.saddle", systems, 0.16, 0.105, q);
  for (const [name, x, y] of [
    ["threat", -0.088, 0.088],
    ["damage", 0, 0.088],
    ["boost", 0.088, 0.088],
  ] as const)
    annunciator(emit, "republic.saddle", name, station([x, y, 0.8], 0.31), 0.015);
  // Near-only knurled selectors and individually sleeved tube runs under
  // the side cheek. No static contact blips or illuminated damage symbols.
  for (const [id, s] of [
    ["left", 1],
    ["right", -1],
  ] as const) {
    const bn = "republic." + id;
    const side = station([s * 0.382, 0.145, 0.551], 0.89, s * 0.15);
    emit(
      bn,
      "bath",
      "panel",
      "shell",
      side.c,
      (m) => {
        m.box(side.at(0, 0, -0.029), [0.094, 0.088, 0.21], 0.05);
        for (const z of [0.47, 0.52, 0.57, 0.62]) {
          const b: Vec3 = [s * 0.39, 0.19, z];
          m.tube([b[0], b[1] - 0.02, z], b, 0.015, 0.013, m.n(16, 8, 4));
          m.tube(b, [b[0] - s * 0.008, 0.214, z - 0.011], 0.004, 0.006, m.n(12, 6, 4));
        }
      },
      0,
    );
    emit(
      bn + ".conduit",
      bn,
      "trim",
      "edge",
      side.c,
      (m) => {
        for (let j = 0; j < 3; j++) {
          const x = s * (0.355 + j * 0.012);
          m.tube([x, 0.059, 0.537], [x, 0.061, 0.752], 0.004, 0.004, 8);
          m.tube([x, 0.061, 0.752], [x - s * 0.024, 0.114, 0.79], 0.004, 0.004, 8);
        }
      },
      0,
    );
  }
  grip(emit, "bath", [-0.345, 0.125, 0.26], [-0.335, 0.183, 0.275], [-0.312, 0.291, 0.258], 0.021, q);
  grip(
    emit,
    "bath",
    [0.345, 0.126, 0.28],
    [0.341, 0.166, 0.322],
    [0.309, 0.247, 0.348],
    0.019,
    q,
    true,
  );
  // A dim cockpit reading light survives as an exterior LOD cue. This is
  // independent of the three telemetry-owned status lenses.
  put(
    "illumination",
    "screen",
    "bath",
    [0, 0.028, 0.906],
    "amber",
    (m) => m.box([0, 0.028, 0.906], [0.101, 0.006, 0.008]),
    2,
  );
}
