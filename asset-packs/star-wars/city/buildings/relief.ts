import { corner, type Loft } from "./loft";
import type { Finish } from "./stock";

/** Place shallow panel inlays on the front of the straight satellite
 * section. Both radii are expressed in metres so the boss stays circular
 * on a tall, narrow site. No per-building or style switches are needed.
 * @param f - Local loft and finish table. @param i - Satellite index.
 * @param angle - Wing bearing. @param stand - Radial axis of the wing.
 * @param r - Fractional bearing half width. @param h - Shaft rise. */
export function adorn(f: Loft, i: number, angle: number, stand: number, r: number, h: number) {
  const { p } = f;
  const id = f.site.id + ".wing." + String(i) + ".";
  const [u, v] = corner(angle, p.radius);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const span = Math.min(p.height * h * 0.172, Math.min(p.width, p.depth) * r * 0.278);
  const turn = span * 0.035;
  const at = (across: number, above: number, offset: number) => {
    const t = above / (p.height * h);
    // The tongue follows the taper of the parent wing. Project its
    // elevation just forward of the join, inside the allotted tower box.
    const skin = stand + r * (0.994 - t * 0.139);
    return f.point(
      Math.max(-1, Math.min(1, u * skin + (2 * (s * across + c * offset)) / p.width)),
      t * h,
      Math.max(-1, Math.min(1, v * skin + (2 * (-c * across + s * offset)) / p.depth)),
    );
  };
  // Keep inlays off oblique corners where a possible rectangular
  // cross-section has no tangent wall broad enough to receive them.
  if (Math.abs(c * s) > 0.0001) return;
  const head = p.height * h * 0.56;
  const radius = (span * p.boss) / 100;
  const station = (x: number, y: number, d: number) => at(x, head + y, d);
  const ring = (name: string, a: number, b: number, offset: number, stock: Finish) => {
    const g = f.out.draw(id + name, stock);
    const point = (j: number, radius: number) =>
      station(radius * Math.cos((j * Math.PI) / 9), radius * Math.sin((j * Math.PI) / 9), offset);
    for (let k = 0; k < 18; k++) g.face(point(k, a), point(k, b), point(k + 1, b), point(k + 1, a));
  };
  if (radius > 0) {
    ring("bezel", radius * 0.82, radius, turn, "steel");
    ring("trim", radius * 0.69, radius * 0.82, turn, "strut");
    ring("seal", radius * 0.14, radius * 0.69, turn, "armour");
  }
  // Narrow pilaster grooves below the seal carry their own repeated
  // arch, rather than stamping a static emblem into a factory texture.
  for (let j = 0; j < p.channels; j++) {
    const g = f.out.draw(id + "channel." + String(j), "steel");
    const width = span * (0.58 + j * 0.063);
    const step = span * 0.028;
    const center = -radius - width - span * 0.124;
    const arc = (k: number, w: number) =>
      station(w * Math.cos((k * Math.PI) / 9), center + w * Math.sin((k * Math.PI) / 9), turn);
    for (let k = 0; k < 9; k++)
      g.face(arc(k, width), arc(k, width + step), arc(k + 1, width + step), arc(k + 1, width));
    for (const side of [-1, 1]) {
      const start = side === 1 ? width : -width - step;
      const y = -head * 0.92;
      g.face(
        station(start, y, turn),
        station(start + step, y, turn),
        station(start + step, center, turn),
        station(start, center, turn),
      );
    }
  }
}
