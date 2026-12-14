import type { Vec3 } from "@scenurgy/contracts";
import { panelFrame } from "../../shared/instrument-face";
import type { Metal } from "./frame";

/** @param m - The console's own graphite stock.
 * @param a - Buried gasket plane, in the tilted panel.
 * @param b - Pilot-facing crown.
 * @param fine - Roll the edges on the most detailed press.
 *
 * The three window backs are 216 × 189 mm on 235 mm centres. Even
 * the rolled skirts stay inside that pitch. The inner bore leaves
 * room for the amber heads and the centre pointer's swept face. */
export function pressRim(m: Metal, a: Vec3, b: Vec3, fine: boolean) {
  const { at, n } = panelFrame(a, b);
  // Width and half-height at each change of slope, in millimetres.
  const path = fine
    ? ([
        [114, 100, 0],
        [114, 100, 12],
        [113, 99, 16],
        [110, 96, 20],
        [101, 90, 20],
        [99, 89, 18],
        [98, 88, 14],
        [98, 88, 3],
      ] as const)
    : ([
        [114, 100, 0],
        [114, 100, 14],
        [110, 96, 20],
        [101, 90, 20],
        [98, 88, 3],
      ] as const);
  const contour = (x: number, y: number, z: number) => {
    const r = 6;
    return [
      [x - r, y],
      [x, y - r],
      [x, -y + r],
      [x - r, -y],
      [-x + r, -y],
      [-x, -y + r],
      [-x, y - r],
      [-x + r, y],
    ].map(([u, v]) => at(Number(u) / 1000, Number(v) / 1000, z / 1000));
  };
  let last = contour(...path[0]);
  for (const [x, y, z] of path.slice(1)) {
    const corners = contour(x, y, z);
    for (const [i, q] of corners.entries()) {
      const j = (i + 1) % corners.length;
      const l = last[i],
        r = last[j],
        p = corners[j];
      if (!l || !r || !p) throw Error("Incomplete frame");
      // Axial profile advances to the pilot, then turns into the bore.
      // The signed tangential winding follows that profile even on the
      // inner, oppositely facing slopes.
      const hint =
        x === 114
          ? ([q[0] - a[0], q[1] - a[1], q[2] - a[2]] as Vec3)
          : x === 98
            ? ([a[0] - q[0], a[1] - q[1], a[2] - q[2]] as Vec3)
            : n;
      m.sheet(hint, l, r, p, q);
    }
    last = corners;
  }
}
