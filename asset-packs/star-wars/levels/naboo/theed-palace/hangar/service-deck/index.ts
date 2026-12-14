import type { Masonry } from "../surface";

/** @param w - Finish and contact writer. @param id - Plate station.
 * @param z - Mid-depth. The tops of the structural floor and the adjacent
 * Levels run share Y=0. Photometric seams sit a few millimetres above it;
 * the broad black line is an inlaid service rail, not an open collision gap. */
export function serviceDeck(w: Masonry, id: string, z: number) {
  w.section = "deck";
  const c = w.c,
    track = c.tracks ? c.railWidth : 0;
  w.box(id + ".slab", "seam", [0, -0.16, z], [c.span, 0.32, c.pitch], 0, true);
  const lane = (c.span - track) / (2 * c.lanes),
    row = c.pitch / c.panelRows;
  for (const side of [-1, 1]) {
    const owner = id + (side === 1 ? ".east" : ".west");
    for (let j = 0; j < c.lanes; j++) {
      const x = side * (track / 2 + lane * (j + 0.5));
      for (let i = 0; i < c.panelRows; i++) {
        const t = z - c.pitch / 2 + (i + 0.5) * row,
          key = owner + ".panel." + String(j) + "." + String(i);
        w.tile(key, "plate", x, 0.006, t, lane - c.inset, row - c.inset);
        // A pair of pin rows follows a panel only while that feature is
        // resolvable. The lane boundary is reserved for the drain grille.
        if (w.lod === 0 && i % 2 === 0) {
          const count = Math.max(1, Math.floor(lane / c.pinSpacing));
          for (let k = 0; k < count; k++) {
            w.tile(
              key + ".pin." + String(k),
              "pearl",
              x + lane * ((k + 0.5) / count - 0.5),
              0.012,
              t - row * 0.39,
              0.052,
              0.052,
            );
          }
        }
      }
    }
    if (w.lod !== 2) {
      const x = side * (c.span / 2 - 1.72);
      w.tile(owner + ".drain", "dark", x, 0.013, z, 0.43, 1.14);
      if (w.lod === 0)
        for (let k = 0; k < 10; k++)
          w.tile(owner + ".bars", "shaft", x, 0.019, z - 0.49 + 0.108 * k, 0.45, 0.034);
    }
  }
  if (!c.tracks) return;
  w.tile(id + ".track", "dark", 0, 0.007, z, track, c.pitch);
  for (const sign of [-1, 1]) {
    const key = id + (sign > 0 ? ".starboard" : ".port");
    w.tile(key + ".rail", "shaft", sign * track * 0.391, 0.013, z, track * 0.043, c.pitch);
    w.tile(key + ".inlay", "edge", sign * track * 0.455, 0.013, z, track * 0.021, c.pitch);
    if (w.lod !== 2)
      w.tile(key + ".slot", "void", sign * track * 0.266, 0.013, z, track * 0.13, c.pitch);
  }
  if (w.lod === 0)
    for (let i = 0; i < 14; i++) {
      const t = z + c.pitch * ((i + 0.5) / 14 - 0.5);
      w.tile(id + ".sleepers", "collar", 0, 0.016, t, track * 0.66, 0.067);
    }
}
