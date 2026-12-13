import { type DeckStock, rect } from "../stock";
import type { DeckPlan } from "../layout";

/** The lane stops before the stair toe and chair platform. White edge
 * lighting lives in the recess wall, not on top of this flush surface. */
export function laneBounds(p: DeckPlan, side: -1 | 1) {
  const inner = 2.46,
    outer = p.sx - p.recess - 0.07;
  const a = side === 1 ? inner : -outer,
    b = side === 1 ? outer : -inner;
  const z0 = Math.max(-5.47, p.front + p.run + 0.11),
    z1 = Math.min(3.54, p.z - p.radius - 0.08);
  return { a, b, z0, z1, loop: rect(a, b, z0, z1) };
}
/** Each square metre is covered once. Near uses individually cut luminous
 * slots, middle retains banks and fewer holes, far integrates each row to a
 * lens strip. All represent a closed translucent insert in a structural lid. */
export function appendLightLane(k: DeckStock, side: -1 | 1) {
  const { a, b, z0, z1 } = laneBounds(k.p, side),
    { c } = k.p;
  const id = side < 0 ? "lane.left" : "lane.right";
  const rows = k.lod === 2 ? 1 : c.walkRows;
  const n = k.lod === 2 ? 1 : k.lod === 1 ? Math.ceil(c.walkSlots / 2) : c.walkSlots;
  const pitch = (z1 - z0) / c.walkBars,
    breadth = (b - a) / n;
  k.tile(id, "track", "inset", a, b, z0, z1, 0, "solid");
  for (let bank = 0; bank < c.walkBars; bank++) {
    const label = id + ".bank." + String(bank),
      base = z0 + bank * pitch;
    const h = (pitch * c.walkCoverage) / rows,
      margin = (pitch * (1 - c.walkCoverage)) / 2;
    const plate =
      bank === 0 || bank === c.walkBars - 1 ? "inset" : bank % 3 === 0 ? "ochre" : "brushed";
    k.tile(id, "track", plate, a, b, base, base + margin, 0);
    for (let row = 0; row < rows; row++) {
      const z = base + margin + row * h,
        edge = z + h * (k.lod === 2 ? c.walkFill : 0.8);
      const rid = label + ".r" + String(row);
      k.tile(label, "lampBank", "frame", a, b, edge, z + h, 0);
      for (let col = 0; col < n; col++) {
        const x = a + breadth * col,
          cut = x + breadth * (k.lod === 2 ? 0.98 : c.walkFill);
        k.tile(rid, "grille", "blue", x, cut, z, edge, 0);
        k.tile(rid, "grille", "seam", cut, x + breadth, z, edge, 0);
      }
    }
    k.tile(id, "track", plate, a, b, base + pitch - margin, base + pitch, 0);
  }
}
