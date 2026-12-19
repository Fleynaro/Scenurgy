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
  grip(emit, "bath", [-0.345, 0.1, 0.26], [-0.335, 0.158, 0.275], [-0.312, 0.266, 0.258], 0.021, q);
  grip(
    emit,
    "bath",
    [0.345, 0.1, 0.28],
    [0.341, 0.14, 0.322],
    [0.309, 0.221, 0.348],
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
