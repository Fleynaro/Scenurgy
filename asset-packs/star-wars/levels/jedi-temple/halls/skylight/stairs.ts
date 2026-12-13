import { sides, type Piece } from "../kit/stock";
import { arch, blindDoor, column } from "../kit/masonry";

/** Tall blue treads climb along -Z inside a transverse frame.
 * LOD only affects the thin riser bead, never the climb itself. */
export function flight(p: Piece, width: number, run: number, rise: number, n: number) {
  const step = run / n,
    riser = rise / n;
  for (let i = 0; i < n; i++) {
    const t = p.child("t" + String(i), "riser", [0, 0, -i * step]);
    const y = (i + 1) * riser;
    t.box("carpet", -width / 2, width / 2, 0, y, -step, 0, "solid");
    if (p.w.lod < 2)
      t.child("nosing", "inlay").box("alloy", -width / 2, width / 2, y - 0.021, y, 0, 0.015);
  }
}

/** Two stairs ascend beside a vaulted recess and meet a single landing.
 * The projecting curved stone cheeks follow the same pitch as the steps;
 * centre arch is a decorative, sealed portal and advertises no connection.
 * All dimensions are local, so the complete paired flight can also face +X. */
export function sideFlights(p: Piece, span: number, rise: number, h: number, steps: number) {
  const half = span / 2,
    stairW = Math.min(2.35, 0.17 * span),
    run = rise * 1.34;
  const start = half * 0.52,
    walkZ = 1.72,
    mid = start - stairW / 2 - 0.34;
  p.child("landing", "landing").box("stone", -half, half, 0, rise, 0, walkZ, "solid");
  const alcove = p.child("inset", "door", [0, 0, walkZ]);
  blindDoor(alcove.child("seal", "door"), 0.86, Math.min(rise - 0.27, 2.27), "alloy");
  // Side piers and a solid, high lintel flank the shallow recess.
  const spring = rise * 0.45;
  arch(alcove.child("vault", "arch", [0, spring, 0]), "wall", mid, rise - spring - 0.22, 0.24, run);
  for (const s of sides) {
    const x = s * start;
    const step = p.child("flight" + String(s), "flight", [x, 0, walkZ + run]);
    flight(step, stairW, run, rise, steps);
    for (const f of sides) {
      const cheek = step.child("cheek" + String(f), "cheek", [f * (stairW / 2 + 0.14), 0, 0]);
      for (let i = 0; i < steps; i++) {
        const a = i / steps,
          b = (i + 1) / steps;
        const rim = (u: number) => 0.34 + rise * u + 0.48 * Math.sin(Math.PI * u * 0.78);
        const l = -b * run,
          r = -a * run,
          lo = rim(a),
          hi = rim(b);
        for (const q of sides) {
          const edge = q * 0.14;
          cheek.face("wall", [edge, 0, l], [edge, 0, r], [edge, lo, r], [edge, hi, l], "solid");
        }
        cheek.face("trim", [-0.14, lo, r], [0.14, lo, r], [0.14, hi, l], [-0.14, hi, l], "solid");
        if (p.w.lod < 2)
          cheek.face(
            "gold",
            [-0.04, lo + 0.008, r],
            [0.04, lo + 0.008, r],
            [0.04, hi + 0.008, l],
            [-0.04, hi + 0.008, l],
          );
      }
      cheek.rect("wall", -0.14, 0.14, 0, 0.34, 0);
    }
    const pier = alcove.child("post" + String(s), "pier", [s * (mid + 0.12), 0, 0]);
    pier.box("wall", -0.12, 0.12, 0, spring, 0, run, "solid");
    const up = p.child("pillar" + String(s), "column", [s * mid * 0.67, rise, 0.97]);
    column(up, h - rise, 0.36, "shade", 10);
  }
  // A row of broad bands closes the space above the smaller arch; the
  // adjacent stair sidewalls hide their outer ends.
  const n = 24;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * i) / n,
      b = (Math.PI * (i + 1)) / n;
    const x = mid * Math.cos(a),
      xx = mid * Math.cos(b),
      y = spring + (rise - spring - 0.22) * Math.sin(a),
      yy = spring + (rise - spring - 0.22) * Math.sin(b);
    alcove.face(
      "stone",
      [x, y, run - 0.02],
      [xx, yy, run - 0.02],
      [xx, rise, run - 0.02],
      [x, rise, run - 0.02],
      "solid",
    );
  }
  alcove.box("stone", -mid, mid, rise - 0.08, rise, 0, run, "solid");
}
