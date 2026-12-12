import { chord, gauge, type RoofFrame, tolerance } from "./roofFrame";
import type { Openings } from "./roofLights";
import { height, type Run } from "./roofProfile";

/** @param f - A centred transverse frame. @param runs - Ordered deck strips.
 * @param holes - Cutouts to keep clear. The same ribs cross opaque and glazed
 * runs, becoming glazing bars on the lights. Each pressed strip is identified
 * by the station on the roof and keeps its material through every bend. */
export function seams(f: RoofFrame, runs: readonly Run[], holes: Openings) {
  const {
    id,
    d,
    hall: { p },
  } = f;
  if (d.level === 2 || !p.roofSeams) return;
  // Roughly one metre centres on a typical hall at full strength. The 36-row
  // relief allowance is shared between the bodies of a very large works.
  const n = Math.ceil(Math.min(36 / p.bodies, 2 * f.length) * p.roofSeams);
  for (let i = 1; i <= n; i++) {
    if (d.level === 1 && i % 3) continue;
    const v = f.length * ((2 * i) / (n + 1) - 1);
    if (holes.cuts.some(([a, b]) => v >= a - 0.1 && v <= b + 0.1)) continue;
    const [lo, hi] = chord(f.rim, 1, v);
    const key = id + ".fold" + String(i);
    // Loss affects folded relief only. It cannot remove glazing or open
    // the liner. Keyed sampling keeps the surviving rows stable at LOD1.
    if (d.random(key) < 0.24 * p.abandonment) continue;
    const finish =
      d.random(key + ".rust") < 0.58 * p.abandonment
        ? "worn"
        : p.roofStock === "wood"
          ? "wood"
          : "metal";
    for (const r of runs) {
      const a = Math.max(lo, r.a),
        b = Math.min(hi, r.b);
      if (b - a < tolerance) continue;
      // A 6 cm standing fold bites into the skin even on steep glazing.
      const point = (x: number) => f.at(x, height(r, x) + gauge + 0.018, v);
      d.beam(key, "RoofSeam", finish, point(a), point(b), 0.06, 0.05, { parent: id });
    }
  }
}

/** @param f - Frame spanning the inner wall faces.
 * @param runs - Piecewise planar underside.
 * @param holes - Clear vent throats.
 * Span the actual chord between opposing walls at each station. The tension
 * rail bears in a 12 cm pocket on each side. Its bottom remains less than
 * 25 cm below the storey datum, preserving the common headroom envelope. */
export function trusses(f: RoofFrame, runs: readonly Run[], holes: Openings) {
  const {
    id,
    d,
    base,
    hall: { p },
  } = f;
  if (!p.trusses || d.level === 2) return;
  // One principal frame per nominal column spacing up to the shared
  // twelve-frame allowance. Keep at least one when framing was requested.
  const length = (p.transverseRoof ? p.width : p.depth) / 2;
  const n = Math.ceil(p.trusses * Math.min(12 / p.bodies, (2 * length) / p.bayPitch));
  for (let i = 0; i < n; i++) {
    const v = length * ((2 * i + 1) / n - 1);
    const [lo, hi] = chord(f.inside, 1, v);
    const key = id + ".truss" + String(i),
      tie = base - 0.08;
    d.group(key, "Truss", f.at(0, tie, v), id);
    const parent = { parent: key };
    d.beam(
      key + ".tie",
      "TieBeam",
      f.frame,
      f.at(lo - 0.12, tie, v),
      f.at(hi + 0.12, tie, v),
      0.24,
      0.2,
      parent,
    );
    if (d.level === 1) continue;
    // Work within a single roof plane at a time. A diagonal joining two
    // different slopes can pierce the valley or accidentally cross a vent.
    let parity = 0;
    for (const r of runs) {
      const a = Math.max(lo, r.a),
        b = Math.min(hi, r.b);
      if (b - a < tolerance) continue;
      const seat = (x: number) => f.at(x, height(r, x) - 0.065, v);
      const spans =
        r.a <= holes.inset[0] &&
        r.b >= holes.inset[1] &&
        holes.cuts.some(([a, b]) => v >= a - 0.1 && v <= b + 0.1)
          ? ([
              [a, holes.inset[0]],
              [holes.inset[1], b],
            ] as const)
          : ([[a, b]] as const);
      for (const [x, z] of spans) {
        if (z - x < tolerance) continue;
        d.beam(key + ".chord", "Rafter", f.frame, seat(x), seat(z), 0.16, 0.15, parent);
        // Fold the continuous Warren web at top and bottom nodes. Limit
        // very long slopes to eight panels. Short glazing margins need
        // only the running chord, never a stack of hairline diagonals.
        if (z - x < 0.38) continue;
        const cells = Math.min(8, Math.ceil((z - x) / 4));
        for (let j = 0; j < cells; j++) {
          const l = x + ((z - x) * j) / cells,
            r = x + ((z - x) * (j + 1)) / cells;
          const reverse = parity++ % 2 === 1;
          d.beam(
            key + ".web",
            "TrussWeb",
            p.highTech > 0.6 ? f.band : f.frame,
            f.at(reverse ? r : l, tie, v),
            seat(reverse ? l : r),
            0.105,
            0.105,
            parent,
          );
        }
      }
    }
    if (p.lighting > 0 && p.technology > 0.35) {
      // A suspended strip hangs flush beneath the tie and leaves the two
      // end bearings clear. It is rigid architectural lighting only.
      const run = (hi - lo) * (0.05 + 0.29 * p.lighting);
      d.beam(
        key + ".light",
        "LightStrip",
        "light",
        f.at(-run, tie - 0.15, v),
        f.at(run, tie - 0.15, v),
        0.06,
        0.11,
        parent,
      );
    }
  }
}
