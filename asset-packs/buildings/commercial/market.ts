import { Draft, type V } from "../houses/draft";
import type { Commercial } from "./parameters";
import type { MarketPlan } from "./passage";
import { legend } from "./facade/lettering";
import { vendors } from "./vendors";

const frame = "hall.roof";

/**
 * @param d - Same controlled roof across display tiers.
 * @param plan - Folded cladding profile, in X across the hall.
 * @param p - Lamp and maintenance programme; never baked illumination.
 *
 * Purlins follow the hall in Z. Every transverse rib grows from a row of
 * trading-bank columns; end trusses double as nameboard supports, with no
 * foot on either of the two crossing public streets.
 */
function canopy(d: Draft, plan: MarketPlan, p: Commercial) {
  const { width, depth, eave, section, rows } = plan,
    e = eave - 0.32;
  d.group(frame, "Roof", [0, eave, 0], "hall");
  for (let i = 1; i < section.length; i++) {
    const a = section[i - 1],
      b = section[i];
    if (!a || !b) continue;
    const clear = a[0] === b[0];
    const id = frame + ".fold" + String(i);
    d.beam(
      id,
      clear ? "MarketRoofLight" : "MarketCanopy",
      clear ? "glass" : "roof",
      [a[0], a[1], 0],
      [b[0], b[1], 0],
      clear ? 0.08 : 0.16,
      plan.roofRun,
      { parent: frame, solid: true },
    );
    if (d.level < 2)
      d.box(id + ".joint", "RidgeCap", "trim", [a[0], a[1] + 0.07, 0], [0.18, 0.12, plan.roofRun], {
        parent: frame,
      });
    if (!clear && !d.level) {
      // Standing seams stay on their own roof plane, including the
      // descending leaf of a valley. No fake lighting on metal cladding.
      const n = Math.ceil((b[0] - a[0]) / 0.91);
      for (let j = 1; j < n; j++) {
        const t = j / n;
        d.box(
          id + ".seam" + String(j),
          "RoofSeam",
          "metal",
          [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]) + 0.08, 0],
          [0.035, 0.047, plan.roofRun],
          { parent: frame },
        );
      }
    }
  }
  const halfDepth = depth / 2;
  for (const end of [-1, 1]) {
    const row = rows.find((r) => r.end === end);
    if (!row) continue;
    const face = end * (halfDepth - 0.28);
    // A third frame is useful at full distance on deep plots: no column
    // stands in the 3.2 m central transverse passage.
    const count = Math.max(2, Math.ceil(row.depth / 7) + 1);
    for (let j = 0; j < count; j++) {
      const z = end * (1.75 + ((row.depth - 0.3) * j) / (count - 1)),
        id = frame + "." + String(end) + "." + String(j);
      d.box(id + ".tie", "MarketTie", "panel", [0, e, z], [width - 0.27, 0.23, 0.22], {
        parent: frame,
        solid: true,
      });
      for (const side of [-1, 1]) {
        // Set back the steel from the walking datum. The bounding member
        // may touch but cannot project past its stall's surveyed margin.
        const x = side * (plan.aisle / 2 + row.width - 0.14),
          name = id + ".post" + String(side);
        d.box(name, "MarketColumn", "panel", [x, e / 2, z], [0.24, e, 0.24], {
          parent: frame,
          solid: true,
        });
        if (d.level < 2) {
          d.box(name + ".plinth", "PostPlinth", "stone", [x, 0.22, z], [0.28, 0.44, 0.28], {
            parent: name,
          });
          d.beam(
            name + ".knee",
            "KneeBrace",
            "panel",
            [x, e - 0.81, z],
            [x - side * 0.98, e, z],
            0.1,
            0.13,
            { parent: name },
          );
        }
      }
      for (let i = 1; i < section.length; i++) {
        const a = section[i - 1],
          b = section[i];
        if (!a || !b) continue;
        if (d.level < 2 && a[0] !== b[0])
          d.beam(
            id + ".rib" + String(i),
            "MarketRafter",
            "panel",
            [a[0], a[1] - 0.16, z],
            [b[0], b[1] - 0.16, z],
            0.18,
            0.2,
            { parent: frame },
          );
        if (a[0] !== b[0])
          d.beam(
            id + ".brace" + String(i),
            "MarketStrut",
            "panel",
            [a[0], e, z],
            [a[0], a[1] - 0.09, z],
            0.106,
            0.11,
            { parent: frame },
          );
        if (i === section.length - 1)
          d.beam(
            id + ".last",
            "MarketStrut",
            "panel",
            [b[0], e, z],
            [b[0], b[1] - 0.09, z],
            0.106,
            0.11,
            { parent: frame },
          );
        if (d.level < 2 && a[0] !== b[0]) {
          const n = Math.ceil((b[0] - a[0]) / 2.1);
          for (let k = 0; k < n; k++) {
            const t = (k + 0.5) / n,
              middle = a[0] + (b[0] - a[0]) * t,
              peak = a[1] + (b[1] - a[1]) * t - 0.16;
            for (const s of [-1, 1])
              d.beam(
                id + ".web" + String(i),
                "TrussWeb",
                "trim",
                [middle, peak, z],
                [middle + (s * (b[0] - a[0])) / (2 * n), e, z],
                0.086,
                0.092,
                { parent: frame },
              );
          }
        }
      }
      if (p.lighting > 0 && d.random(id + ".power") >= p.abandonment)
        d.box(
          id + ".light",
          "LightStrip",
          "light",
          [0, e - 0.144, z],
          [plan.aisle * 0.57, 0.065, 0.17],
          { parent: frame },
        );
    }
    if (!p.signage) continue;
    // The sign hangs at the outer eave, not floating in front of an
    // imaginary entrance door. Read naturally from either approach.
    const name = frame + ".board" + String(end),
      w = Math.min(7.4, plan.aisle + 1.3),
      h = 0.68 + p.signage * 0.58,
      y = e + 0.18;
    d.box(name, "Sign", "panel", [0, y, face], [w, h, 0.12], { parent: frame });
    d.box(
      name + ".lintel",
      "MarketTie",
      "panel",
      [0, e, face - end * 0.1],
      [width - 0.32, 0.24, 0.14],
      { parent: frame },
    );
    for (const side of [-1, 1]) {
      const x = side * (plan.aisle / 2 + row.width - 0.14);
      d.box(
        name + ".link" + String(side),
        "MarketTie",
        "panel",
        [x, e, end * (halfDepth - 0.72)],
        [0.25, 0.23, 1.09],
        { parent: frame },
      );
    }
    legend(
      { d, yaw: end < 0 ? Math.PI : 0, at: (u, v, n) => [end * u, v, face + end * n] },
      name,
      "MARKET",
      0,
      y,
      0.06,
      w * 0.96,
      h * 0.91,
      p.lighting > 0.2 && p.abandonment < 0.66,
    );
  }
}

/**
 * @param p - Editable market design. @param seed - Stable tenant mix.
 * @param level - Inspection, district, or street stock. @param cut - Preview storey.
 * @param interactive - Gallery mechanism opt-in. @param plan - Shared booth axes.
 * @returns One sheltered street with four real exits, not a retail window
 * texture. The tiled floor sits six millimetres above the public paving to avoid coincident surfaces.
 */
export function tradingHall(
  p: Commercial,
  seed: number,
  level: number,
  cut: number,
  interactive: boolean,
  plan: MarketPlan,
) {
  const d = new Draft(level, seed, interactive),
    { width, depth } = plan;
  d.group("hall", "CommercialWing", [0, 0, 0], "building");
  d.group("hall.use", "MarketHall", [0, 0, 0], "hall");
  d.group("hall.f0", "Storey", [0, 0, 0], "hall.use");
  const owner = p.interior ? "hall.f0.inside" : "hall.f0";
  if (p.interior) d.group(owner, "Interior", [0, 0, 0], "hall.f0");
  d.box("hall.floor", "MarketFloor", "floor", [0, -0.061, 0], [width, 0.134, depth], {
    parent: "hall.f0",
    solid: true,
  });
  for (const [i, row] of plan.rows.entries()) {
    const id = "hall.row" + String(i);
    d.group(id, "MarketBank", [row.x, 0, row.z], owner);
    vendors(d, p, row, plan.bays, id, i);
    if (!level) {
      d.box(
        id + ".border",
        "MarketBorder",
        "brick",
        [row.side * (plan.aisle / 2 - 0.14), 0.008, row.z],
        [0.12, 0.004, row.depth],
        { parent: id },
      );
    }
  }
  if (!cut || level || !p.interior) canopy(d, plan, p);
  const entries: { id: string; position: V; yaw: number }[] = [];
  for (const sign of [-1, 1]) {
    entries.push({
      id: "axial" + String(sign),
      position: [0, 0, (sign * depth) / 2],
      yaw: sign > 0 ? 0 : Math.PI,
    });
    entries.push({
      id: "cross" + String(sign),
      position: [(sign * width) / 2, 0, 0],
      yaw: (sign * Math.PI) / 2,
    });
  }
  return { d, entries, bearings: [], area: width * depth };
}
