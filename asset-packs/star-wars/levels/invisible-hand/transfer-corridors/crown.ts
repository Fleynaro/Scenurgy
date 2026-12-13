import { need } from "./safe";
import { type Bay } from "./chart";
import { Plate, add, cross, unit, down, sub, type Skin, tau } from "./surface";
/** @param w - Writer. @param id - Bay address. @param b - Native top chord.
 * A short maintenance conduit sweep with return bends is wholly within this
 * bay. Both ends meet the upper plate; none dangle over another module. */
export function ceiling(w: Skin, id: string, b: Bay) {
  const { c, lod } = w,
    p = new Plate(w, b.ceiling, down, [], b.spans);
  const start = c.ribSize + 0.025;
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const u = start + ((1 - start) * i) / 4;
      p.box(
        id + ".plate." + String(i) + "." + String(j),
        "plate",
        j === 1 ? "crown" : "lining",
        u + 0.002,
        j / 3 + 0.002,
        u + (1 - start) / 4 - 0.002,
        (j + 1) / 3 - 0.002,
        0.009,
      );
    }
  if (c.grilleWidth > 0) {
    const h = c.grilleWidth / 2;
    p.box(id + ".return", "return", "shadow", 0.37, 0.5 - h, 0.75, 0.5 + h, 0.036, 0.011);
    if (lod !== 2)
      for (let i = 0; i < c.vents; i++) {
        const u = 0.382 + (i * 0.344) / c.vents;
        p.box(
          id + ".blade." + String(i),
          "blade",
          "edge",
          u,
          0.5 - h * 0.94,
          u + 0.123 / c.vents,
          0.5 + h * 0.94,
          0.044,
          lod ? undefined : 0.035,
        );
      }
  }
  if (!c.pipes || lod === 2) return;
  const width = Math.hypot(...sub(b.ceiling(0.5, 0), b.ceiling(0.5, 1)));
  const r = Math.min(c.pipeRadius, (0.12 * width) / c.pipes, 0.04 * b.length);
  const n = lod ? 5 : 9;
  for (let j = 0; j < c.pipes; j++) {
    const key = id + ".pipe." + String(j),
      v = j % 2 ? 1 - (1 + Math.floor(j / 2)) * 0.086 : (1 + Math.floor(j / 2)) * 0.086;
    const path = [
      [0.314, 0.008],
      [0.314, 0.135],
      [0.331, 0.19],
      [0.35, 0.215],
      [0.903, 0.215],
      [0.922, 0.19],
      [0.938, 0.135],
      [0.938, 0.008],
    ] as const;
    // Parallel-transport a transverse section through the elbows by bisecting
    // incoming and outgoing tangents. This keeps the seams welded on a bend.
    const pts = path.map(([u, d]) => b.ceiling(u, v, d));
    const rings = pts.map((center, i) => {
      const t = unit(
          sub(need(pts[Math.min(i + 1, pts.length - 1)]), need(pts[Math.max(i - 1, 0)])),
        ),
        a = unit(cross(t, b.inward(-1))),
        z = cross(t, a);
      return Array.from({ length: n }, (_, j) => {
        const dir = add([0, 0, 0], a, Math.cos((j * tau) / n));
        return add(center, add(dir, z, Math.sin((j * tau) / n)), r);
      });
    });
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < n; k++) {
        const A = need(rings[i - 1]),
          B = need(rings[i]),
          next = (k + 1) % n;
        w.skin(
          key,
          "pipe",
          "piston",
          sub(need(A[k]), need(pts[i - 1])),
          need(A[k]),
          need(A[next]),
          need(B[next]),
          need(B[k]),
        );
      }
  }
}
