import type { Piece } from "../halls/kit/stock";
import { sides } from "../halls/kit/stock";
import type { LiftPlan } from "./plan";

/** Two separate solid leaves meet on the centre line or slide clear. Nothing crosses
 * the opening behind them: a future articulated writer can replace this
 * complete pair without having to remove a hidden solid wall as well.
 * @param p - Door-centre datum, with +Z pointing out toward the observer.
 * @param plan - Clear span and height shared by car and shaft. */
export function doorLeaves(p: Piece, { c }: LiftPlan, closed: boolean) {
  const r = c.doorWidth / 2,
    h = c.doorHeight;
  for (const s of sides) {
    const leaf = p.child(s < 0 ? "left" : "right", "door", [
      s * r * (closed ? 0.5 : 1.5),
      0,
      0.065,
    ]);
    const a = r / 2;
    leaf.box("bronze", -a, a, 0, h, -0.052, 0, "solid");
    leaf.child("field", "panel").box("inset", 0.068 - a, a - 0.068, 0.09, h - 0.09, 0, 0.024);
    leaf
      .child("seal", "joint")
      .rect("gold", -s * a + 0.028 * s - 0.013, -s * a + 0.028 * s + 0.013, 0.02, h - 0.02, 0.007);
    if (p.w.lod < 2) {
      const face = leaf.child("inlay", "inlay");
      const x = s * 0.18 * a,
        y = h * 0.54;
      // An elongated lozenge is a brass inlay, not a luminous decal.
      face.face(
        "gold",
        [x, y - 0.42, 0.028],
        [x + 0.13, y, 0.028],
        [x, y + 0.42, 0.028],
        [x - 0.13, y, 0.028],
      );
      if (!p.w.lod)
        for (const sign of sides) {
          face.rect(
            "gold",
            x - 0.018,
            x + 0.018,
            y + sign * 0.62 - 0.15,
            y + sign * 0.62 + 0.15,
            0.028,
          );
        }
    }
  }
}
/** A tactile call plate, plus one addressed indicator per floor. A dark
 * button means an unoccupied stop; emission never modulates other paints.
 * @param p - Panel centre in a frame looking along +Z. */
export function liftPanel(p: Piece, { stops }: LiftPlan, neutral = false) {
  p.box("gold", -0.17, 0.17, -0.4, 0.4, -0.02, 0.044);
  p.rect("ink", -0.143, 0.143, -0.368, 0.368, 0.048);
  for (const stop of stops) {
    const at = p.child(stop.id, "key", [0, 0.16 * stop.side, 0.05]);
    at.box("bronze", -0.1, 0.1, -0.099, 0.099, 0, 0.02);
    at.child("indicator", "beacon").rect(
      !neutral && stop.parked ? "cool" : "alloy",
      -0.081,
      0.081,
      -0.08,
      0.08,
      0.025,
    );
    at.child("arrow", "inlay").face(
      "ink",
      [-0.056, -stop.side * 0.038, 0.029],
      [0.056, -stop.side * 0.038, 0.029],
      [0, stop.side * 0.045, 0.029],
    );
  }
}
/** @param p - Head over a door. One or two gold marks identify the
 * station, independent of the paired live-status diamonds beside it. */
export function annunciator(p: Piece, level: number, parked: boolean) {
  p.box("bronze", -0.49, 0.49, -0.14, 0.14, -0.04, 0.02);
  p.rect("ink", -0.45, 0.45, -0.107, 0.107, 0.021);
  for (let i = 0; i < level; i++) {
    const x = (i - (level - 1) / 2) * 0.091;
    p.child("mark" + String(i), "inlay").rect("light", x - 0.022, x + 0.022, -0.071, 0.071, 0.027);
  }
  for (const s of sides) {
    const a = p.child("dot" + String(s), "beacon", [s * 0.331, 0, 0.03]);
    a.face(
      parked ? "cool" : "bronze",
      [0, -0.068, 0],
      [0.063, 0, 0],
      [0, 0.068, 0],
      [-0.063, 0, 0],
    );
  }
}
