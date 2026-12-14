import { block } from "../../../shared/profiles";
import { fitting } from "../model";
import { upright } from "../forms";
import { display } from "../display";

/** An overhead bank has its own lifting flange at y=0. Do not place it on a
 * floor and roll the whole mesh: that would invert both rider and optics. */
export const bridgePendant = fitting(
  "bridge-pendant",
  "Suspended bridge display",
  "Ceiling rail with paired bent supports and separately framed luminous displays.",
  {
    width: [1.55, 0.85, 3.2, 0.01, "Whole screen bank (m)"],
    drop: [2.4, 0.85, 4.2, 0.01, "Ceiling to screen bottom (m)"],
    depth: [0.45, 0.25, 0.85, 0.01, "Bracket depth (m)"],
    panelHeight: [0.52, 0.25, 0.67, 0.01, "Screen height (m)"],
    panels: [2, 1, 3, 1, "Independent monitors"],
    incline: [0.33, -0.22, 0.45, 0.01, "Screen tilt / depth"],
    armSpan: [0.58, 0.18, 0.84, 0.01, "Support spacing / width"],
    elbow: [0.52, 0.28, 0.8, 0.01, "Elbow share of exposed length"],
    jog: [0.28, -0.28, 0.33, 0.01, "Bracket offset / depth"],
    rails: [3, 1, 5, 1, "Tracks per support"],
    collars: [true, "Joint sleeves"],
    dial: [true, "Circular readouts"],
    lines: [6, 0, 10, 1, "Telemetry traces"],
    corners: [0.04, 0, 0.21, 0.01, "Clipped bezel corners"],
  },
  ["frame", "edge", "skin", "gap", "signal", "amber", "face"],
  [
    ["Bridge overhead", "Twin floating amber-green displays on dogleg hangers.", {}],
    [
      "Triptych",
      "Wide bank with three compact screens and cool tracery.",
      {
        width: 2.83,
        drop: 1.4,
        panels: 3,
        jog: -0.15,
        armSpan: 0.76,
        corners: 0.13,
        face: 0x172f52,
        signal: 0x67cfef,
        lines: 8,
      },
    ],
    [
      "Single instrument",
      "A long drop with one amber face, paired rails and no central dial.",
      {
        width: 0.95,
        drop: 3.2,
        panelHeight: 0.61,
        rails: 2,
        panels: 1,
        dial: false,
        collars: false,
        signal: 0xff9934,
        face: 0x66320c,
      },
    ],
  ],
  (d, p) => {
    // Keep the screen height in metres, independent of the drop. Both end
    // stations are tied to the same flange, even with the shortest permitted rod.
    const h = p.panelHeight / p.drop,
      screen = -1 + h / 2,
      bar = screen + h * 0.12,
      // Locate the crossbeam against the *tilted case*, even when decorative
      // backshells are absent at far detail. No floating monitor on reverse tilt.
      heel = 0.12 * p.incline - 0.198;
    const y0 = -0.05 / p.drop,
      mid = y0 + (bar - y0) * p.elbow;
    d.add("flange", "foot", "frame", block(0, y0 / 2, 0, 0.97, -y0, 0.66, 0.21), {
      solid: true,
      foot: [0, 0, 20],
    });
    d.add("cap", "plate", "edge", block(0, y0 * 0.86, 0, 0.886, -y0 * 0.45, 0.717, 0.22), {
      last: 1,
    });
    d.add("beam", "rail", "frame", block(0, bar, heel, 0.942, 0.123 * h, 0.206), { solid: true });
    for (const side of [-1, 1]) {
      const k = side < 0 ? "port" : "starboard",
        x = (side * p.armSpan) / 2;
      d.group(k, "support", [x, mid, 0]);
      // The beam and heel share the elbow; horizontal mating planes eliminate
      // the daylight gaps that rotating a pair of unrelated boxes would open.
      d.add(k + ".upper", "brace", "skin", upright(x, y0, 0, 0.087, mid - y0, 0.171, p.jog), {
        solid: true,
      });
      d.add(
        k + ".lower",
        "support",
        "skin",
        upright(x, mid, p.jog, 0.087, bar - mid, 0.171, heel - p.jog),
        { solid: true },
      );
      if (p.collars) {
        d.add(
          k + ".sleeve",
          "collar",
          "edge",
          block(x, mid, p.jog, 0.111, 0.056 / p.drop, 0.23, 0.18),
          { last: 1 },
        );
        d.add(k + ".clamp", "socket", "edge", block(x, bar, heel, 0.107, 0.296 * h, 0.223, 0.23), {
          last: 1,
        });
      }
      for (let j = 0; j < p.rails; j++) {
        const xx = x + 0.072 * ((j + 0.5) / p.rails - 0.5);
        d.add(
          k + ".line" + String(j),
          "strip",
          "gap",
          upright(xx, mid, p.jog - 0.087, 0.044 / p.rails, bar - mid, 0.028, heel - p.jog),
          { last: 0 },
        );
      }
    }
    for (let i = 0; i < p.panels; i++) {
      // Top edge towards the audience directs the +Z display downwards.
      display(d, {
        key: "monitor" + String(i),
        pivot: [(i + 0.5) / p.panels - 0.5, screen, 0],
        size: [0.984 / p.panels, h, 0.252],
        tilt: p.incline,
        sweep: 0,
        lines: p.lines,
        dial: p.dial,
        bevel: p.corners,
      });
    }
  },
);
