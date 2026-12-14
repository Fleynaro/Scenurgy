import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { tooling } from "../fittings";
import type { Vec3 } from "@scenurgy/contracts";
import { controls, type Detail, type Edits } from "../controls";
import { port } from "../plan";
import { down, Jig, tau, up } from "../stock";

/** Ceiling datum is at the centre of the mounting collar, not the bottom of
 * the lamp. The lens height therefore follows the same measured drop on all
 * floors. The cone is static dust scatter and never counts as a solid body. */
export function buildTemplePendant(
  lod: Detail = 0,
  edits: Edits = {},
  quality?: GalleryGeometryQuality,
) {
  const c = controls({ ...edits, lod }),
    tier = tooling(lod, quality ?? "eco"),
    w = new Jig(c, lod, "pendant", tier > 0);
  const { drop: d, radius: r, studs } = c;
  const at = (v: number): Vec3 => [0, d * v, 0];
  return w.make(() => {
    w.ring("cap", "plate", "steel", at(0), r, 0, up, 0, tau, true);
    w.lathe("head", "housing", "frame", at(-0.72), r * 0.88, r, d * 0.72, true);
    w.lathe("head.neck", "bezel", "shadow", at(-0.94), r * 0.65, r * 0.88, d * 0.22, true);
    w.lathe("head.rim", "trim", "steel", at(-1), r * 0.56, r * 0.65, d * 0.06, true);
    w.ring("lens", "light", "light", at(-1), r * 0.56, 0, down, 0, tau, true);
    if (tier) {
      // Rolled lower bezel and two-piece ceiling mount. These turned
      // collars sit across, not coplanar with, the stock taper. Keep the
      // downward face just inside the original full drop.
      w.lathe("head.socket", "socket", "steel", at(-0.098), r * 0.994, r * 1.024, d * 0.082);
      w.ring("head.socket.return", "seal", "shadow", at(-0.098), r * 0.994, r * 0.979, down);
      w.ring("head.socket.lip", "trim", "steel", at(-0.016), r * 1.024, r * 0.994, up);
      w.lathe("head.rim.flare", "bezel", "frame", at(-0.992), r * 0.647, r * 0.674, d * 0.043);
      w.ring("head.rim.lip", "trim", "steel", at(-0.992), r * 0.647, r * 0.57, down);
      w.ring("head.rim.shoulder", "trim", "steel", at(-0.949), r * 0.674, r * 0.633, up);
    }
    // Short warm pilot lenses remain visible in silhouette next to the cooler
    // downlight. Several LEDs still share one material draw and distinct IDs.
    for (let i = 0; i < studs; i++) {
      const t = (tau * i) / studs,
        // Set the loose inspection lamps outside the neck so the small
        // lenses actually show. The upper portion remains seated in it.
        orbit = r * (tier ? 0.811 : 0.69),
        x = orbit * Math.cos(t),
        z = orbit * Math.sin(t);
      const id = "pilot" + String(i),
        y = -0.87 * d;
      w.lathe(id, "pilot", "steel", [x, y, z], r * 0.105, r * 0.105, d * 0.11);
      if (tier > 1) {
        w.lathe(id + ".collar", "bezel", "frame", [x, y, z], r * 0.111, r * 0.126, d * 0.021);
        w.ring(id + ".lip", "trim", "steel", [x, y - 0.003, z], r * 0.111, r * 0.093, down);
        w.ring(id + ".upper", "trim", "steel", [x, y + 0.021 * d, z], r * 0.126, r * 0.104, up);
      }
      w.ring(id + ".lamp", "light", "warm", [x, y - 0.004, z], r * 0.094, 0, down);
    }
    if (tier >= 2) {
      // The housing uses r*(1+y/6) for y in [-.72,0]. Machine each
      // split rib to that taper. Shadow gaps between ribs are physical
      // returns, not an occlusion texture.
      const count = tier === 3 ? 16 : 8;
      for (let i = 0; i < count; i++) {
        const t = (tau * i) / count,
          id = "head.fin" + String(i);
        const radial: Vec3 = [Math.cos(t), 0, Math.sin(t)];
        const pt = (sign: number, level: number, extra: number): Vec3 => {
          const a = t + sign * 0.036,
            radius = r * (1 + level / 6 + extra);
          return [Math.cos(a) * radius, d * level, Math.sin(a) * radius];
        };
        const start = -0.56,
          end = -0.16,
          rise = 0.037;
        w.partAt(id, "fin", pt(0, (start + end) / 2, 0));
        w.patch(
          id,
          "fin",
          "wall",
          radial,
          pt(-1, start, rise),
          pt(1, start, rise),
          pt(1, end, rise),
          pt(-1, end, rise),
        );
        for (const sign of [-1, 1]) {
          const n: Vec3 = [-sign * radial[2], 0, sign * radial[0]];
          w.patch(
            id,
            "fin",
            "steel",
            n,
            pt(sign, start, -0.004),
            pt(sign, end, -0.004),
            pt(sign, end, rise),
            pt(sign, start, rise),
          );
          const level = sign < 0 ? start : end;
          w.patch(
            id,
            "fin",
            "steel",
            sign < 0 ? down : up,
            pt(-1, level, -0.004),
            pt(1, level, -0.004),
            pt(1, level, rise),
            pt(-1, level, rise),
          );
        }
      }
      if (tier === 3) {
        // An annular retaining clip above the pilot row and a gold reveal.
        w.lathe("head.band", "trim", "guide", at(-0.713), r * 0.888, r * 0.891, d * 0.015);
        w.ring("head.band.lower", "trim", "steel", at(-0.713), r * 0.888, r * 0.876, down);
        w.ring("head.band.upper", "trim", "steel", at(-0.698), r * 0.891, r * 0.879, up);
      }
    }
    if (lod !== 2) {
      for (const [index, y] of [-0.66, -0.61, -0.13].entries()) {
        // At Mid the 24-sided band has half as many spans as the housing.
        // Make its apothem clear the taper, not just its circumradius.
        const span = tier && lod === 1 ? Math.cos(Math.PI / 24) : 1;
        const rad = (r * (1 + y / 6 + 0.01)) / span;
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
