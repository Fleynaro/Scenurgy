import { passageAttachment } from "@scenurgy/levels-pack";
import { arch, column } from "../halls/kit/masonry";
import { sides, type Piece } from "../halls/kit/stock";
import { strip, arc } from "../annex/kit";
import { doorLeaves, liftPanel, annunciator } from "./fittings";
import type { LiftPlan, LiftStop } from "./plan";

/** Construct an entire stop in its own service frame. +Z runs from the
 * shaft towards the outside walking socket. No accepted section depends
 * on next-door rooms for a floor, reveal, closure or guard surface.
 * @param p - Floor centre at the shaft face, not at the public socket. */
export function liftLanding(p: Piece, plan: LiftPlan, stop: LiftStop, neutral = false) {
  const { half: x, c } = plan,
    d = c.approach,
    h = c.height;
  const r = c.doorWidth / 2,
    a = c.portalWidth / 2;
  p.w.attachments.push(passageAttachment("hall", "hall." + stop.id + ".mouth", stop.mouth));
  const base = p.child("base", "pavement");
  base.box("floor", -x, x, -0.18, 0, 0, d, "solid");
  const centre = base.child("compass", "medallion", [0, 0, d * 0.49]);
  const radius = Math.min(d * 0.32, a * c.stripe);
  arc(centre, "inset", 0, radius, 0.003);
  arc(centre.child("edge", "inlay"), "gold", radius * 0.84, radius * 0.93, 0.006);
  if (p.w.lod < 2)
    for (let j = 0; j < 8; j++) {
      const ray = centre.child("ray" + String(j), "inlay", [0, 0, 0], (j * Math.PI) / 4);
      ray.face(
        "gold",
        [0, 0.008, radius * 0.77],
        [0.076, 0.008, radius * 0.27],
        [-0.076, 0.008, radius * 0.27],
      );
    }
  for (const s of sides) {
    const side = p.child("side" + String(s), "wall", [s * x, 0, 0], 0, s === -stop.side);
    side.box("wall", s < 0 ? 0 : -0.16, s < 0 ? 0.16 : 0, 0, h, 0, d, "solid");
    const face = side.child("lining", "panel", [-s * 0.16, 0, d / 2], (-s * Math.PI) / 2);
    face.box("inset", -d / 2, d / 2, 0, 0.33, 0, 0.07);
    const plaque = face.child("sconce", "sconce", [0, 0, 0.024]);
    plaque.box("bronze", -0.18, 0.18, h * 0.31, h * 0.75, -0.022, 0.035);
    strip(plaque.child("lens", "lamp"), "light", 0, h * 0.33, h * 0.73, 0.067, 0.042);
    for (const sign of sides) {
      const at = face.child("pilaster" + String(sign), "column", [
        sign * (d * 0.5 - 0.72),
        0,
        0.26,
      ]);
      column(at, h, 0.18, "stone", c.flutes);
    }
    // Two outside returns flank the Levels aperture. Their inward-most
    // edge is exactly ±a, preserving a rectangular 2.4 m default throat.
    const jamb = p.child("post" + String(s), "jamb");
    jamb.box(
      "wall",
      s < 0 ? 0.16 - x : a,
      s < 0 ? -a : x - 0.16,
      0,
      c.portalHeight,
      d - 0.17,
      d,
      "solid",
    );
    jamb.box(
      "trim",
      s * a + (s < 0 ? -0.18 : 0),
      s * a + (s < 0 ? 0 : 0.18),
      0,
      c.portalHeight,
      d - 0.26,
      d - 0.17,
    );
    const x0 = s * (r + 0.103);
    jamb.child("rail", "rail").box("gold", x0 - 0.103, x0 + 0.103, 0, c.doorHeight, 0.101, 0.197);
    const runner = p.child("runner" + String(s), "runner");
    const line = s * a * c.stripe;
    runner.tile("carpet", line - 0.06, line + 0.06, 0.17, d - 0.14, 0.01);
  }
  const header = p.child("archway", "lintel");
  header.box("wall", 0.16 - x, x - 0.16, c.portalHeight, h, d - 0.17, d, "solid");
  header.box(
    "trim",
    -a - 0.18,
    a + 0.18,
    c.portalHeight,
    c.portalHeight + 0.18,
    d - 0.26,
    d - 0.17,
  );
  const roof = p.child("coffer", "roof", [0, h, 0], 0, true);
  roof.box("wall", -x, x, 0, 0.16, 0, d, "solid");
  roof.child("disc", "lamp", [0, -0.023, d * 0.5]).turn(
    "light",
    [
      [0, 0],
      [0, 0.64],
      [0.022, 0.64],
    ],
    p.steps(32, 16, 8),
  );
  const threshold = p.child("threshold", "frame");
  // The 18 cm sill bridges the exact setback to the car face. At empty
  // floors the closed pair is a real obstruction ahead of the shaft.
  threshold.box("alloy", -r, r, -0.11, 0, -0.18, 0, "solid");
  doorLeaves(threshold.child("leaves", "frame"), plan, stop.closed);
  threshold.box("trim", -r - 0.206, r + 0.206, c.doorHeight, c.doorHeight + 0.2, 0.101, 0.197);
  const angle = threshold.child("pediment", "arch", [0, c.doorHeight + 0.2, 0.051]);
  arch(angle, "gold", r + 0.09, 0.64, 0.095, 0.11);
  annunciator(
    threshold.child("station", "screen", [0, c.doorHeight + 0.49, 0.056]),
    stop.level,
    !neutral && stop.parked,
  );
  // The control is in front of the leaf track, clear of both door positions.
  const mount = p.child("call-mount", "panel", [r + 0.206, 1.37, 0.102]);
  mount.box("bronze", 0, 0.507, -0.445, 0.445, 0, 0.067);
  liftPanel(mount.child("call", "console", [0.314, 0, 0.087]), plan, neutral);
}
