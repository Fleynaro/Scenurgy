import { type StationWriter } from "../station/writer";
import { faces, hands } from "./casting";

/** Imperial slotted strips: one dark recess behind an array of lamps.
 * Reduce the cell count at distance without losing the illuminated zone. */
export function pilaster(
  w: StationWriter,
  id: string,
  x: number,
  base: number,
  z: number,
  side: number,
  height: number,
  warm = false,
) {
  w.box(id, "panel", "frame", [x, base + height / 2, z], [0.14, height, 1.12]);
  const count = faces(w, 8, 5, 2),
    pitch = (height - 0.2) / count;
  for (let j = 0; j < count; j++)
    for (let line = 0; line < 3; line++) {
      w.box(
        id + ".l" + String(3 * j + line),
        "light",
        warm ? "warm" : "lamp",
        [x + side * 0.08, base + 0.1 + (j + 0.5) * pitch, z + 0.29 * (line - 1)],
        [0.025, pitch * 0.72, 0.16],
      );
    }
}
/** Fill the actual solid intervals between openings rather than drawing a
 * door on a complete wall. Frames stay strictly OUTSIDE the clear width. */
export function bulkhead(
  w: StationWriter,
  id: string,
  x: number,
  z: number,
  height: number,
  centres: readonly number[],
) {
  let a = -x;
  function section(b: number, n: number) {
    if (b > a)
      w.box(
        id + ".slab" + String(n),
        "wall",
        "wall",
        [(a + b) / 2, height / 2, z + 0.13],
        [b - a, height, 0.26],
        true,
      );
  }
  for (const [n, c] of centres.entries()) {
    section(c - 2.1, n);
    a = c + 2.1;
    const p = id + ".mouth" + String(n);
    w.box(p, "frame", "wall", [c, (height + 3.8) / 2, z + 0.13], [4.2, height - 3.8, 0.26], true);
    for (const s of hands) {
      const edge = p + ".post" + String(s);
      w.box(edge, "frame", "ink", [c + 2.24 * s, 1.93, z + 0.34], [0.28, 3.86, 0.16]);
      w.box(edge + ".edge", "trim", "alloy", [c + 2.16 * s, 1.93, z + 0.43], [0.08, 3.86, 0.04]);
      if (w.lod < 2)
        for (let i = 0; i < 4; i++)
          w.box(
            edge + ".tick" + String(i),
            "switch",
            i === 0 ? "accent" : "blue",
            [c + 2.29 * s, 1.3 + i * 0.14, z + 0.44],
            [0.1, 0.06, 0.04],
          );
    }
    w.box(p + ".crown", "frame", "ink", [c, 3.98, z + 0.32], [4.76, 0.36, 0.24]);
    w.box(p + ".strip", "light", "lamp", [c, 4.03, z + 0.45], [3.62, 0.075, 0.05]);
  }
  section(x, centres.length);
}
