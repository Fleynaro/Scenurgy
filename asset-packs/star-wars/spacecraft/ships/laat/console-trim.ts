import type { Vec3 } from "@scenurgy/contracts";
import { dial } from "../../shared/instrument-face";
import { PanelWriter, add, mul, sub, cross } from "../../shared/panel-writer";
import type { CabinSkin } from "./cabin-fittings";
import type { Paint } from "./materials";
import type { InspectionControls } from "./stations";

type Arc = (u: number, v: number, depth: number) => Vec3;
const aft: Vec3 = [0, 0.45, -1];

/** Adapt the shared cockpit press to LAAT's multi-coat plating writer.
 * Only sheet emission is redirected. No second build, copy, draw or scale;
 * the station retains its own semantic binding and independent power bus. */
class GaugePress extends PanelWriter<InspectionControls, Paint> {
  /** @param owner - Binnacle writer with the readout already selected.
   * @param coat - Existing station finish. The host applies the metric scale. */
  constructor(
    private readonly ownerSkin: CabinSkin,
    protected coat: Paint,
  ) {
    super("readout", ownerSkin.controls, ownerSkin.level, 1);
  }
  /** @param face - Unscaled geometry and optional analytical normal. */
  override sheet(...face: Parameters<PanelWriter<InspectionControls, Paint>["sheet"]>) {
    this.ownerSkin.face(this.coat, ...face);
  }
}

/** @param m - Physical owner already set to this station's display.
 * @param at - Shared curved mounting surface: full span −1…1, height 0…1,
 * positive depth toward the crew in drawing metres.
 * @param fine - Higher sampling and fine labels in first-person Ultra.
 * Unlike a flat texture the switches and dial have sidewalls and a visible
 * return at oblique angles. The three wells sit on the existing shelf. */
export function panelTrim(m: CabinSkin, at: Arc, fine: boolean) {
  // The main phosphor and metallic inner frame follow the arc. The largest
  // chord spans 0.064 of the half shelf; its bow (R(1−cos(Δθ/2))) is below
  // 0.25 mm even at 48°, smaller than our 1.5 mm layer separation.
  const strip = (coat: Paint, x0: number, x1: number, y0: number, y1: number, d: number) => {
    const count = Math.ceil((x1 - x0) * 16);
    for (let i = 0; i < count; i++) {
      const a = x0 + ((x1 - x0) * i) / count,
        b = x0 + ((x1 - x0) * (i + 1)) / count;
      m.face(coat, aft, at(a, y0, d), at(b, y0, d), at(b, y1, d), at(a, y1, d));
    }
  };
  strip("carbon", -0.425, 0.425, 0.109, 0.919, 0.007);
  strip("window", -0.36, 0.36, 0.79, 0.802, 0.012);
  strip("signal", -0.365, -0.272, 0.834, 0.858, 0.012);
  for (const s of [-1, 1]) {
    const c = 0.705 * s;
    strip("steel", c - 0.219, c + 0.219, 0.117, 0.91, 0.007);
    strip("trench", c - 0.197, c + 0.197, 0.148, 0.881, 0.011);
    // A raised surround cast along the shelf, with a dark inner return.
    const edge = s * 0.388;
    strip("steel", edge - 0.013, edge + 0.013, 0.15, 0.876, 0.018);
    for (const x of [edge - 0.013, edge + 0.013])
      m.face(
        "trench",
        [Math.sign(x - edge), 0, 0],
        at(x, 0.15, 0.006),
        at(x, 0.876, 0.006),
        at(x, 0.876, 0.018),
        at(x, 0.15, 0.018),
      );
  }
  // Estimate the exact tangent plane by symmetric differences in the
  // host's coordinate system. The correct normal changes with panelArc
  // and pod width. Keep the foot 6 mm behind the lip, inside the stock.
  const x = -0.705,
    y = 0.513;
  const tangent = sub(at(x + 0.01, y, 0), at(x - 0.01, y, 0));
  const up = sub(at(x, 1, 0), at(x, 0, 0));
  const normal = cross(up, tangent),
    axis = mul(normal, 1 / Math.hypot(...normal));
  const origin = at(x, y, 0.005);
  const gauge = dial(origin, add(origin, mul(axis, 0.032)), 0.06, 0.647, fine ? 32 : 20, "needle");
  const press = new GaugePress(m, "steel");
  gauge.casing(press);
  gauge.plate(new GaugePress(m, "carbon"));
  gauge.scale(press);
  gauge.light(new GaugePress(m, "signal"));
  // A nonfunctional strip chart with two traces. Draw each segment at
  // the physical reading's height, not as an image of reflected light.
  const count = fine ? 36 : 24;
  for (let j = 0; j < 2; j++) {
    const p = (i: number, h: number) => {
      const t = i / count;
      const h0 =
        0.344 + j * 0.235 + 0.057 * Math.sin(11 * t + j) + 0.034 * Math.cos(31 * t + 2 * j);
      return at(-0.338 + 0.676 * t, h + h0, 0.012);
    };
    for (let i = 0; i < count; i++)
      m.face(j ? "window" : "signal", aft, p(i, 0), p(i + 1, 0), p(i + 1, 0.014), p(i, 0.014));
  }
  for (let i = 0; i < 12; i++) {
    const x = -0.336 + 0.056 * i;
    strip(i < 8 ? "window" : "steel", x, x + 0.039, 0.18, 0.215, 0.012);
    if (fine) strip("steel", x, x + 0.006, 0.692, i % 3 ? 0.72 : 0.757, 0.012);
  }
  // Five columns of tilted key caps. Seat every foot against its own
  // point on the curved base so even the outside columns cannot float.
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 3; j++) {
      const u = 0.536 + i * 0.071,
        v = 0.232 + j * 0.21;
      const rise = (i + j) % 3 === 0 ? 0.01 : -0.007;
      const lo = 0.027 - rise / 2,
        hi = 0.027 + rise / 2;
      const a = at(u, v, lo),
        b = at(u + 0.054, v, lo),
        c = at(u + 0.054, v + 0.138, hi),
        d = at(u, v + 0.138, hi);
      m.face("steel", aft, a, b, c, d);
      m.face("carbon", [-1, 0, 0], a, d, at(u, v + 0.138, 0.01), at(u, v, 0.01));
      m.face("carbon", [1, 0, 0], b, c, at(u + 0.054, v + 0.138, 0.01), at(u + 0.054, v, 0.01));
      m.face("carbon", [0, 1, 0], d, c, at(u + 0.054, v + 0.138, 0.01), at(u, v + 0.138, 0.01));
      m.face("carbon", [0, -1, 0], a, b, at(u + 0.054, v, 0.01), at(u, v, 0.01));
      const inset = (dx: number, t: number) => at(u + dx, v + 0.138 * t, lo + t * rise + 0.0015);
      m.face(
        (i + j) % 3 ? "window" : "signal",
        aft,
        inset(0.009, 0.64),
        inset(0.045, 0.64),
        inset(0.045, 0.83),
        inset(0.009, 0.83),
      );
      if (fine)
        strip("carbon", u + 0.012, u + 0.042, v + 0.022, v + 0.036, lo + rise * 0.21 + 0.0015);
    }
}
