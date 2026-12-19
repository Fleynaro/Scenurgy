import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { TieControls } from "../../shared/tie/parameters";
import type { Layout, Put } from "../../shared/tie/drawing";
import { station } from "../../shared/tie/instruments";
/** Individually fitted panel heads, metres from the ship equator; angled side
 * receivers leave the central canopy open. These offsets are inside the hull,
 * not positions in HUD pixels. The foreground yoke and throttle move separately. */
export function fighterInstruments(p: TieControls, l: Layout, put: Put, q: GalleryGeometryQuality) {
  const s = station(p, l, put, q);
  // Give the pilot at the lowest seat stop a clean view past the red grip cap.
  const lowSeat = Math.max(0, 0.44 - p.seatHeight) * 0.79;
  s.crt("radar", -0.337, -0.045 + lowSeat, 0.65, 0.247, 0.245, -0.17, 0.145, "fighter");
  s.crt("target", 0, -0.116, 0.652, 0.335, 0.325, 0, 0.066);
  s.crt("systems", 0.341, -0.049 + lowSeat, 0.65, 0.248, 0.232, 0.17, 0.138, "fighter");
  s.crt("energy", -0.464, -0.231, 0.573, 0.091, 0.132, -0.13, 0.052);
  s.lamp("threat", 0.158, 0.11, 0.68);
  s.lamp("damage", 0.468, -0.187, 0.592);
  s.lamp("boost", -0.541, -0.177, 0.53);
  s.yoke("patrol");
  s.throttle(-0.414, 0.066, false);
  s.rack(-1, 3, true);
  s.rack(1, 5, false);

  // The patrol receiver has an externally cooled line amplifier above the main
  // CRT. Its machined fins leave air gaps; two shielded status cables hang below.
  const rail: Vec3 = [0, l.cy + 0.076, 0.669];
  put(
    "patrol.cooler",
    "vent",
    "crt.target",
    rail,
    "joint",
    (m) => {
      m.box(rail, [0.248, 0.021, 0.081]);
      for (let i = 0; i < 13; i++)
        m.box([-0.112 + i * 0.0187, rail[1] + 0.017, 0.676], [0.006, 0.032, 0.069]);
    },
    1,
  );
  for (const side of [-1, 1]) {
    const a: Vec3 = [side * 0.24, l.cy - 0.135, 0.788],
      b: Vec3 = [side * 0.225, l.cy - 0.225, 0.796],
      c: Vec3 = [side * 0.172, l.cy - 0.278, 0.787];
    put(
      side < 0 ? "patrol.portCable" : "patrol.starboardCable",
      "trim",
      "well",
      a,
      "joint",
      (m) => {
        m.tube(a, b, 0.012, 0.013, 12);
        m.tube(b, c, 0.013, 0.012, 12);
        for (let j = 0; j < 4; j++)
          m.tube(
            [a[0], a[1] - 0.008 * j, a[2]],
            [a[0], a[1] - 0.008 * j - 0.003, a[2]],
            0.015,
            0.015,
            12,
          );
      },
      0,
    );
  }

  // The return louvers sit on the circumference, not in the window cone.
  // Their six blades are ventilation metal, not non-functional push buttons.
  for (const side of [-1, 1]) {
    const id = side < 0 ? "patrol.portReturn" : "patrol.starboardReturn";
    const a: Vec3 = [side * 0.57, l.cy + 0.29, 0.53],
      b: Vec3 = [side * 0.82, l.cy + 0.13, 0.59],
      c: Vec3 = [side * 0.71, l.cy - 0.075, 0.55],
      d: Vec3 = [side * 0.59, l.cy + 0.015, 0.53];
    put(
      id,
      "vent",
      "liner",
      a,
      "bezel",
      (m) => {
        m.sheet([0, 0, -1], a, b, c, d);
        for (const [v, w] of [
          [a, b],
          [b, c],
          [c, d],
          [d, a],
        ] as [Vec3, Vec3][])
          m.bar(v, w, [0, 0, -1], 0.012, 0.011);
        for (let j = 0; j < 5; j++) {
          const x = side * (0.615 + 0.024 * j),
            yy = l.cy + 0.16 - 0.011 * j;
          m.bar(
            [x, yy, 0.524 + j * 0.005],
            [x + side * 0.047, yy - 0.097, 0.528 + j * 0.005],
            [0, 0, -1],
            0.008,
            0.014,
          );
        }
      },
      0,
    );
  }
}
