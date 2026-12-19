import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { TieControls } from "../../shared/tie/parameters";
import type { Layout, Put } from "../../shared/tie/drawing";
import { station } from "../../shared/tie/instruments";
/** Individually fitted panel heads, metres from the ship equator; angled side
 * receivers leave the central canopy open. These offsets are inside the hull,
 * not positions in HUD pixels. The foreground yoke and throttle move separately. */
export function interceptorInstruments(
  p: TieControls,
  l: Layout,
  put: Put,
  q: GalleryGeometryQuality,
) {
  const s = station(p, l, put, q);
  s.crt("target", 0.06, -0.096, 0.678, 0.317, 0.231, 0.03, 0.095);
  // A low seat looks past the leading horn when it reaches full aft travel.
  // Lift only the side receiver; the centre reticle keeps its neutral datum.
  const lowSeat = Math.max(0, 0.44 - p.seatHeight) * 0.74;
  s.crt("radar", -0.372, -0.126 + lowSeat, 0.589, 0.215, 0.171, -0.32, 0.19, "interceptor");
  s.crt("systems", 0.434, -0.048, 0.624, 0.219, 0.184, 0.29, 0.194, "interceptor");
  s.crt("energy", -0.541, -0.216, 0.475, 0.073, 0.113, -0.29, 0.06);
  s.lamp("threat", -0.075, 0.047, 0.68);
  s.lamp("boost", 0.525, -0.168, 0.588);
  s.lamp("damage", -0.39 - lowSeat * 2.92, -0.018, 0.616);
  s.yoke("pursuit");
  s.throttle(-0.39, 0.11, false);
  s.rack(-1, 4, false);
  s.rack(1, 3, true);

  // Split triangular cheek armor with recessed longitudinal red navigation
  // lamps, inspired by the cheek cassettes visible behind Grey in Hunted.
  for (const side of [-1, 1]) {
    const id = side < 0 ? "pursuit.portCheek" : "pursuit.starboardCheek",
      x = 0.57 * side;
    const a: Vec3 = [x - 0.084 * side, l.cy + 0.3, 0.508],
      b: Vec3 = [x + 0.14 * side, l.cy + 0.14, 0.516],
      c: Vec3 = [x + 0.035 * side, l.cy - 0.07, 0.496];
    put(
      id,
      "panel",
      "liner",
      b,
      "joint",
      (m) => {
        m.sheet([0, 0, -1], a, b, c);
        m.bar(a, b, [0, 0, -1], 0.015, 0.019);
        m.bar(b, c, [0, 0, -1], 0.015, 0.019);
        m.bar(c, a, [0, 0, -1], 0.015, 0.019);
      },
      1,
    );
    put(
      id + ".backlight",
      "lamp",
      id,
      b,
      "hot",
      (m) => {
        for (let j = 0; j < 3; j++) {
          const top: Vec3 = [x + (0.019 + j * 0.021) * side, l.cy + 0.182, 0.49],
            low: Vec3 = [top[0] + 0.021 * side, top[1] - 0.094 + j * 0.018, 0.486];
          m.bar(top, low, [0, 0, -1], 0.011, 0.01);
        }
      },
      1,
    );
  }
}
