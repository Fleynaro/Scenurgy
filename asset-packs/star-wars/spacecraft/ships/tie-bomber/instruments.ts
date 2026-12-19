import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { TieControls } from "../../shared/tie/parameters";
import type { Layout, Put } from "../../shared/tie/drawing";
import { station } from "../../shared/tie/instruments";
/** Individually fitted panel heads, metres from the ship equator; angled side
 * receivers leave the central canopy open. These offsets are inside the hull,
 * not positions in HUD pixels. The foreground yoke and throttle move separately. */
export function bomberInstruments(p: TieControls, l: Layout, put: Put, q: GalleryGeometryQuality) {
  const s = station(p, l, put, q);
  s.crt("target", 0, -0.156, 0.681, 0.335, 0.321, 0, 0.065);
  s.crt("radar", -0.326, -0.102, 0.657, 0.214, 0.19, -0.25, 0.182);
  s.crt("systems", 0.346, -0.109, 0.626, 0.275, 0.232, 0.26, 0.17);
  s.crt("energy", -0.228, -0.293, 0.579, 0.112, 0.155, -0.19, 0.06);
  s.lamp("threat", 0.02, 0.049, 0.7);
  s.lamp("damage", 0.34, -0.258, 0.62);
  s.lamp("boost", -0.267, -0.201, 0.59);
  s.yoke("carrier");
  s.throttle(-0.423, 0.092, true);
  s.rack(-1, 5, true);
  s.rack(1, 6, true);

  // A deep folded glare bonnet and round cooling trunnions carry the bomber's
  // low sight head. A secondary starboard relay rack has plug-out cards and
  // individual bail handles rather than the interceptor's angled armor cheeks.
  const top: Vec3 = [0, l.cy + 0.018, 0.688];
  put(
    "carrier.sightCowl",
    "frame",
    "crt.target",
    top,
    "lining",
    (m) => {
      m.box(top, [0.356, 0.017, 0.127], -0.045);
      for (const side of [-1, 1]) {
        const a: Vec3 = [side * 0.165, l.cy - 0.092, 0.684],
          b: Vec3 = [side * 0.185, l.cy - 0.092, 0.684];
        m.tube(a, b, 0.049, 0.043, m.n(24, 12, 8));
        m.box([side * 0.168, l.cy - 0.012, 0.692], [0.014, 0.055, 0.123]);
      }
    },
    1,
  );
  for (let i = 0; i < 3; i++) {
    const x = 0.385 + i * 0.052,
      y = l.cy - 0.26,
      z = 0.398,
      id = "carrier.relay" + i;
    put(
      id,
      "panel",
      "starboardBank",
      [x, y, z],
      "bezel",
      (m) => {
        m.box([x, y, z], [0.046, 0.077, 0.115], 0.13);
        m.tube([x - 0.015, y + 0.01, z - 0.06], [x + 0.015, y + 0.01, z - 0.06], 0.005, 0.005, 10);
        for (const s of [-1, 1])
          m.tube(
            [x + s * 0.015, y + 0.01, z - 0.06],
            [x + s * 0.015, y - 0.013, z - 0.055],
            0.004,
            0.004,
            10,
          );
      },
      0,
    );
  }
}
