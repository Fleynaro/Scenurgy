import { up, down, bow, aft } from "../cruiser/mesh";
import { bay } from "./loft";
import type { Skin, Paint } from "./skin";

const centre = (bay.fore + bay.aft) / 2;

/** @param percentage - Retraction of the two pairs of shutters.
 * @returns Stock shared by the visual geometry and the solid contact recipe.
 * Leave five units of each shutter in its pocket so the leading edges remain
 * substantial even at full travel.
 */
export function shutters(percentage: number) {
  const opening = percentage * 0.75;
  return [-1, 1].flatMap((side) => [
    { side, a: bay.aft, b: centre - opening },
    { side, a: centre + opening, b: bay.fore },
  ]);
}

/** @param m - Through-deck. @param side - Direction of the exterior.
 * @param a - Leaf start. @param b - Leaf end.
 */
function shutter(m: Skin, side: number, a: number, b: number) {
  const x = side * 97;
  m.box("steel", [x - 1.4, bay.floor, a], [x + 1.4, bay.top, b]);
  if (m.level === 2) return;
  const edge = x + side * 1.55;
  const panel = (paint: Paint, y: number, h: number, z: number, f: number) => {
    m.face(paint, [side, 0, 0], [edge, y, z], [edge, y + h, z], [edge, y + h, f], [edge, y, f]);
  };
  const n = Math.ceil((b - a) / 14);
  const step = (b - a) / n;
  for (let i = 0; i < n; i++) {
    const z = a + i * step;
    panel(i % 3 ? "slate" : "ash", -5, 15, z + 0.4, z + step - 0.4);
    if (m.level) continue;
    for (let j = 0; j < 3; j++) {
      const t = edge + side * 0.12,
        y = -2 + j * 4;
      m.face(
        "trench",
        [side, 0, 0],
        [t, y, z + 1],
        [t, y + 0.9, z + 1],
        [t, y + 0.9, z + step - 1],
        [t, y, z + step - 1],
      );
    }
  }
  const lip = a === bay.aft ? b - 1.45 : a + 0.3;
  m.box("carbon", [edge - 0.25, -6, lip], [edge + 0.25, 12, lip + 1.15]);
}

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
  for (const { side, a, b } of shutters(m.params.bayOpening)) shutter(m, side, a, b);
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
