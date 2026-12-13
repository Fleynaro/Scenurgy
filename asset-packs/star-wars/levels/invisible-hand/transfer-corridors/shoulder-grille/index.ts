import { seat, type Bay } from "../chart";
import { Plate, type Skin } from "../surface";
/** @param w - Surface writer. @param id - One bank assembly. @param bay -
 * Attachment bay. @param side - Signed wall. @param loose - Unmounted.
 * The wide service ceiling and stacked warm-white lobby slats use a common
 * normalized shoulder chart. Its angular breaks follow the actual taper. */
export function shoulderGrille(w: Skin, id: string, bay: Bay, side: number, loose = false) {
  const { c, lod } = w,
    wall = bay.wall(side),
    out = bay.inward(side),
    p = new Plate(w, wall, out, bay.cuts, bay.spans);
  const a = c.ribSize + 0.018,
    b = 1 - a;
  w.mount(id, "grille", seat(wall, 0.87, out), [...bay.witness, a], loose);
  p.box(id, "grille", "frame", a, 0.756, b, 0.979, 0.022, 0, true);
  const dx = (b - a) / c.grids,
    dy = 0.207 / c.rows;
  for (let i = 0; i < c.grids; i++)
    for (let j = 0; j < c.rows; j++) {
      const key = id + ".bank." + String(i) + "." + String(j),
        x = a + i * dx,
        y = 0.764 + j * dy;
      const edge = c.bezel,
        u = x + edge * dx,
        U = x + dx * (1 - edge),
        v = y + edge * dy,
        V = y + dy * (1 - edge);
      p.box(key, "hood", "shadow", u, v, U, V, 0.047, 0.022);
      // A subtle secondary tint sits directly under emitting strips. It is
      // deliberately a material approximation, not a point light in disguise.
      if (lod === 0)
        p.box(
          key + ".reveal",
          "trim",
          "halo",
          u + 0.012 * dx,
          v + 0.025 * dy,
          U - 0.012 * dx,
          V - 0.025 * dy,
          0.051,
        );
      if (lod < 2)
        p.box(
          key + ".recess",
          "recess",
          "shadow",
          u + 0.021 * dx,
          v + 0.042 * dy,
          U - 0.021 * dx,
          V - 0.042 * dy,
          0.055,
        );
      const n = lod === 2 ? 1 : c.slats;
      const pitch = ((V - v) * 0.872) / n;
      for (let k = 0; k < n; k++) {
        const start = v + (V - v) * 0.064 + pitch * k,
          pad = ((1 - c.fill) * pitch) / 2;
        p.box(
          key + ".slat." + String(k),
          "plateLight",
          "light",
          u + 0.03 * dx,
          start + pad,
          U - 0.03 * dx,
          start + pitch - pad,
          0.059,
        );
      }
      if (lod !== 2)
        for (let k = 0; k < c.bars; k++) {
          const t = (k + 1) / (c.bars + 1),
            m = u + (U - u) * (t + 0.082 * Math.sin((t - 0.5) * Math.PI * 2));
          p.box(
            key + ".bar." + String(k),
            "rail",
            "frame",
            m - 0.011 * dx,
            v,
            m + 0.011 * dx,
            V,
            0.065,
            lod ? undefined : 0.055,
          );
        }
    }
}
