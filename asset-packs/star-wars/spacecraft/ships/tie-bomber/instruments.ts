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
  // The extra height on the reversible side mounts protects the low-eye
  // sightline without moving the heavy central receiver or its cowl.
  const lowSeat = Math.max(0, 0.44 - p.seatHeight) * 0.72;
  s.crt("radar", -0.326, -0.102 + lowSeat, 0.657, 0.214, 0.19, -0.25, 0.182, "bomber");
  s.crt("systems", 0.346, -0.109 + lowSeat, 0.626, 0.275, 0.232, 0.26, 0.17, "bomber");
  s.crt("energy", -0.502, -0.215, 0.566, 0.105, 0.124, -0.19, 0.06);
  s.lamp("threat", 0.02, 0.076, 0.7);
  s.lamp("damage", 0.481, -0.232, 0.601);
  s.lamp("boost", -0.412, -0.27, 0.565);
  s.yoke("carrier");
  s.throttle(-0.423, 0.092, true);
  s.rack(-1, 5, true);
  s.rack(1, 6, true);

  // A deep folded glare bonnet and round cooling trunnions carry the bomber's
  // low sight head. A secondary starboard relay rack has plug-out cards and
  // individual bail handles rather than the interceptor's angled armor cheeks.
  const top: Vec3 = [0, l.cy + 0.031, 0.688];
  put(
    "carrier.sightCowl",
    "frame",
    "crt.target",
    top,
    "lining",
    (m) => {
      m.box(top, [0.356, 0.017, 0.127], -0.045);
      for (const side of [-1, 1]) {
        const a: Vec3 = [side * 0.174, l.cy - 0.092, 0.684],
          b: Vec3 = [side * 0.191, l.cy - 0.092, 0.684];
        m.tube(a, b, 0.049, 0.043, m.n(24, 12, 8));
        m.box([side * 0.173, l.cy - 0.002, 0.692], [0.014, 0.055, 0.123]);
      }
    },
    1,
  );
  for (let i = 0; i < 3; i++) {
    const x = p.seatWidth / 2 + 0.099 + i * 0.052,
      z = 0.309,
      y =
        l.floor +
        p.console +
        0.007 +
        0.0495 / Math.cos(0.095) +
        Math.tan(0.095) * (z - 0.14) +
        0.001,
      id = "carrier.relay" + i;
    put(
      id,
      "panel",
      "starboardBank",
      [x, y, z],
      "bezel",
      (m) => {
        m.box([x, y, z], [0.046, 0.077, 0.115], -0.095);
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

  // Carrier trim is deliberately asymmetric: port has a corrugated avionics
  // duct; the starboard maintenance access is an embossed removable plate.
  // Both are set outside the four receiver apertures at the pilot station.
  const a: Vec3 = [-0.61, l.cy + 0.33, 0.52],
    b: Vec3 = [-0.77, l.cy + 0.18, 0.56],
    c: Vec3 = [-0.674, l.cy - 0.11, 0.54],
    d: Vec3 = [-0.575, l.cy + 0.036, 0.519];
  put(
    "carrier.airReturn",
    "vent",
    "liner",
    a,
    "bezel",
    (m) => {
      m.sheet([0, 0, -1], a, b, c, d);
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, d],
        [d, a],
      ] as [Vec3, Vec3][])
        m.bar(u, v, [0, 0, -1], 0.014, 0.011);
      for (let i = 0; i < 6; i++)
        m.bar(
          [-0.62 - i * 0.003, l.cy + 0.205 - i * 0.026, 0.511],
          [-0.725 + i * 0.008, l.cy + 0.157 - i * 0.026, 0.523],
          [0, 0, -1],
          0.011,
          0.012,
        );
    },
    0,
  );
  const x: Vec3 = [0.61, l.cy + 0.245, 0.545],
    y: Vec3 = [0.808, l.cy + 0.18, 0.576],
    z: Vec3 = [0.766, l.cy - 0.047, 0.558],
    w: Vec3 = [0.606, l.cy + 0.006, 0.526];
  put(
    "carrier.checkHatch",
    "plate",
    "liner",
    x,
    "joint",
    (m) => {
      m.sheet([0, 0, -1], x, y, z, w);
      for (const [u, v] of [
        [x, y],
        [y, z],
        [z, w],
        [w, x],
      ] as [Vec3, Vec3][])
        m.bar(u, v, [0, 0, -1], 0.011, 0.009);
      for (let j = 0; j < 3; j++)
        m.bar(
          [0.627, l.cy + 0.14 - j * 0.031, 0.532],
          [0.748, l.cy + 0.105 - j * 0.031, 0.544],
          [0, 0, -1],
          0.007,
          0.009,
        );
    },
    0,
  );
}
