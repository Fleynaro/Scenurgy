import { mapProfile, block, medallion, arc, type Profile } from "../../shared/profiles";
import { panel } from "./forms";
import type { BridgeStock } from "./layout";
/** One independently pickable luminous display. Shared by overhead hangers
 * and the much smaller terminal lobes; only the owning mount differs. */
export interface Screen {
  /** Group ID, never an index into the finished stream. */ key: string;
  /** Normalized bracket pivot. */ pivot: readonly [number, number, number];
  /** Full panel spans, in fractions of the prop. */ size: readonly [number, number, number];
  /** Z shear per panel height; positive means top toward the reader. */ tilt: number;
  /** Independent outer-edge fan, in fractions of prop depth. */ sweep: number;
  /** Number of decorative telemetry tracks. */ lines: number;
  /** False removes the independent luminous dial rather than merely tinting it. */ dial: boolean;
  /** Corner clipping in normalized panel space. */ bevel: number;
}
/** @param d - Per-prop drawing stock. @param cfg - Local face frame.
 * Screen graphics are static geometric engravings with their own pick slots.
 * There are no external images, text textures or runtime update loops. */
export function display(d: BridgeStock, cfg: Screen) {
  const {
    key: k,
    pivot: [x, y, z],
    size: [w, h, depth],
  } = cfg;
  const project = (p: Profile) =>
    mapProfile(p, ([u, v, q]) => [
      x + u * w,
      y + v * h,
      z + q * depth + v * cfg.tilt + u * cfg.sweep,
    ]);
  d.group(k, "display", cfg.pivot);
  d.add(k + ".case", "housing", "frame", project(panel(1, 1, 1, cfg.bevel)), { solid: true });
  d.add(
    k + ".rim",
    "edge",
    "gap",
    project(mapProfile(panel(0.92, 0.904, 0.12, cfg.bevel), ([u, v, q]) => [u, v, q + 0.521])),
    { last: 1 },
  );
  d.add(
    k + ".display",
    "readout",
    "face",
    project(mapProfile(panel(0.84, 0.82, 0.165, cfg.bevel), ([u, v, q]) => [u, v, q + 0.567])),
  );
  // Stepped annuli remain separated from the face by a few millimetres,
  // preventing z-fighting without reversing the front and rear order.
  if (cfg.dial) {
    d.add(
      k + ".orbit",
      "ring",
      "signal",
      project(arc("front", [-0.119, 0.031], [0.217, 0.293], [-0.9, 4.71], 0.94, 0.646, 0.677, 24)),
      { last: 1 },
    );
    d.add(
      k + ".hub",
      "dial",
      "amber",
      project(medallion(-0.119, 0.031, 0.064, 0.09, 0.649, 0.679)),
      { last: 0 },
    );
    d.add(
      k + ".marker",
      "strip",
      "signal",
      project(block(-0.119, -0.094, 0.664, 0.015, 0.234, 0.035)),
      { last: 0 },
    );
  }
  for (let j = 0; j < cfg.lines; j++) {
    // Deliberately nonperiodic-looking, but entirely deterministic at each
    // address. More tracks never consume a separate material or texture.
    const width = (cfg.dial ? 0.141 : 0.57) * (0.64 + 0.31 * Math.sin((j + 1) * 1.93));
    const xx = cfg.dial ? 0.155 : -0.282;
    d.add(
      k + ".line" + String(j),
      "strip",
      j % 3 === 1 ? "amber" : "signal",
      project(
        block(
          xx + width / 2,
          ((j + 0.5) / cfg.lines - 0.5) * 0.562,
          0.661,
          width,
          0.187 / cfg.lines,
          0.037,
        ),
      ),
      { last: 0 },
    );
  }
  d.add(k + ".backshell", "plate", "skin", project(block(0, 0, -0.535, 0.594, 0.45, 0.112, 0.22)), {
    last: 1,
  });
}
