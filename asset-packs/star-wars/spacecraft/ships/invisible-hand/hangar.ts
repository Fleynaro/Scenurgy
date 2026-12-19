import { up, down, bow, aft } from "../cruiser/mesh";
import { bay } from "./loft";
import type { Skin, Paint } from "./skin";

import { shutters } from "./shutter-plan";
import { drawShutter, drawShutterTracks } from "./shutter-hardware";

const centre = (bay.fore + bay.aft) / 2;

/** @param m - Shared opening. @param z - Transverse bulkhead.
 * @param dir - Faces into the passage. The rib lighting stays visible past the sill.
 */
function wall(m: Skin, z: number, dir: number) {
  const slab = (paint: Paint, x: number, l: number, y: number, h: number, inset: number) => {
    const p = z + dir * inset;
    m.face(paint, dir > 0 ? bow : aft, [x, y, p], [x + l, y, p], [x + l, y + h, p], [x, y + h, p]);
  };
  slab("trench", -103, 206, -6, 18, 0);
  if (m.level === 2) return;
  for (let i = -12; i < 12; i++) {
    const x = i * 7.75;
    slab("steel", x + 0.15, 7.42, -5.9, 17.7, 0.2);
    slab("signal", x + 0.38, 0.78, -4.6, 15.1, 0.32);
    if (m.level) continue;
    slab("signal", x + 1.78, 0.4, -4.6, 15.1, 0.32);
    if (i % 4 === 0) {
      slab("carbon", x + 2.65, 4.55, -6, 5, 0.32);
      slab("ash", x + 2.95, 1.8, -6, 4.6, 0.41);
      slab("ash", x + 4.95, 1.8, -6, 4.6, 0.41);
      slab("window", x + 3.8, 2.1, -0.78, 0.38, 0.41);
    }
    for (let j = -3; j < 11; j += 1.45) slab("steel", x + 0.34, 1.9, j, 0.23, 0.55);
  }
}

/** @param m - Side-to-side hangar with a real opening through both half hulls. */
export function covers(m: Skin): void {
  const { radius, floor, top, fore, aft: back } = bay;
  m.tile("slate", floor, -radius, radius, back, fore, up);
  m.tile("carbon", top, -radius, radius, back, fore, down);
  for (const leaf of shutters(m.params.bayOpening))
    m.withOwner(leaf.id, () => drawShutter(m, leaf));
  drawShutterTracks(m);
  wall(m, back, 1);
  wall(m, fore, -1);
  if (m.level === 2) return;
  for (const s of [-1, 1]) {
    const x = s * 101;
    m.tile("ash", floor + 0.08, x - 1.9, x + 1.9, back, fore, up);
    for (let i = 0; i < 26; i++) {
      const z = back + 6 * i + 2;
      m.tile(i % 4 === 1 ? "window" : "signal", floor + 0.14, x - 0.5, x + 0.5, z, z + 2.3, up);
    }
    const z = centre + s * 54;
    m.tile("gold", floor + 0.07, -96, 96, z, z + 0.55, up);
  }
  for (let j = -2; j <= 2; j++) {
    const z = centre + 23 * j;
    if (!m.level) {
      for (let x = -94; x <= 93; x += 6) m.tile("pale", floor + 0.09, x, x + 3.8, z, z + 0.75, up);
      m.tile("steel", floor + 0.06, -96, 96, z - 2, z + 2, up);
    }
    m.tile("signal", top - 0.12, -95, 95, z, z + 0.45, down);
  }
}
