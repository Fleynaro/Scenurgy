import type { Vec3 } from "@scenurgy/contracts";
import { controls, type Detail, type Edits } from "../controls";
import { port } from "../plan";
import { down, Jig, tau, up } from "../stock";

/** Ceiling datum is at the centre of the mounting collar, not the bottom of
 * the lamp. The lens height therefore follows the same measured drop on all
 * floors. The cone is static dust scatter and never counts as a solid body. */
export function buildTemplePendant(lod: Detail = 0, edits: Edits = {}) {
  const c = controls({ ...edits, lod }),
    w = new Jig(c, lod, "pendant");
  const { drop: d, radius: r, studs } = c;
  const at = (v: number): Vec3 => [0, d * v, 0];
  return w.make(() => {
    w.ring("cap", "plate", "steel", at(0), r, 0, up, 0, tau, true);
    w.lathe("head", "housing", "frame", at(-0.72), r * 0.88, r, d * 0.72, true);
    w.lathe("head.neck", "bezel", "shadow", at(-0.94), r * 0.65, r * 0.88, d * 0.22, true);
    w.lathe("head.rim", "trim", "steel", at(-1), r * 0.56, r * 0.65, d * 0.06, true);
    w.ring("lens", "light", "light", at(-1), r * 0.56, 0, down, 0, tau, true);
    // Short warm pilot lenses remain visible in silhouette next to the cooler
    // downlight. Several LEDs still share one material draw and distinct IDs.
    for (let i = 0; i < studs; i++) {
      const t = (tau * i) / studs,
        x = r * 0.69 * Math.cos(t),
        z = r * 0.69 * Math.sin(t);
      const id = "pilot" + String(i),
        y = -0.87 * d;
      w.lathe(id, "pilot", "steel", [x, y, z], r * 0.105, r * 0.105, d * 0.11);
      w.ring(id + ".lamp", "light", "warm", [x, y - 0.004, z], r * 0.094, 0, down);
    }
    if (lod !== 2) {
      for (const [index, y] of [-0.66, -0.61, -0.13].entries()) {
        const rad = r * (1 + y / 6 + 0.01);
        w.lathe(
          "band" + String(index),
          "trim",
          index === 2 ? "steel" : "shadow",
          at(y),
          rad,
          rad,
          d * 0.022,
        );
      }
    }
    if (c.mist > 0 && c.gain > 0 && lod !== 2) {
      const reach = c.height - d - 0.04;
      for (let j = 0; j < 4; j++) {
        const step = reach / 4;
        w.lathe(
          "shaft",
          "beam",
          "beam",
          [0, -d - step * (j + 1), 0],
          r * 0.55 + step * (j + 1) * c.spread,
          r * 0.55 + step * j * c.spread,
          step,
        );
      }
    }
  }, [port("plug", "lampSeat", [0, 0, 0], "up")]);
}
