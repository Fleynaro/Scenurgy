import { seat, type Bay } from "../chart";
import { Plate, sub, up, type Skin } from "../surface";
/** @param w - Writer. @param id - Floor occurrence. @param bay - Chord
 * bounded by consecutive native stations. @param loose - Provide a solid
 * backing in isolation. @param step - Keep each stair nosing readable
 * without fitting a whole set of hazard markings on a single tread. */
export function inlayDeck(w: Skin, id: string, bay: Bay, loose = false, step = false) {
  const { c, lod } = w,
    p = new Plate(w, bay.floor, up);
  w.mount(id, "deck", seat(bay.floor, 0.5, up), bay.witness, loose);
  if (loose) p.box(id, "deck", "shadow", 0, 0, 1, 1, 0, -0.06, true);
  // Outer edge lanes align at identical mouth fractions regardless of bay,
  // arc length and tile count. All visible paint is outside contact physics.
  const width = Math.hypot(...sub(bay.floor(0.5, 0), bay.floor(0.5, 1)));
  const gap = c.joint / (2 * bay.length),
    g = c.joint / (2 * width);
  // The counts change only the interior field. A nominal sixth of the
  // floor belongs to each edge lane, even on a two-plate central strip.
  const edge = 1 / 6,
    columns = c.tiles + 2;
  const line = (i: number) =>
    i === 0 ? 0 : i === columns ? 1 : edge + ((1 - 2 * edge) * (i - 1)) / c.tiles;
  const rows = step ? 1 : lod === 2 ? 2 : lod === 1 ? 4 : 6;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const f = i === 0 || i === columns - 1;
      const pale = f || (!step && j > 0 && j < rows - 1 && i > 1 && i < columns - 2);
      const k = id + ".tile." + String(i) + "." + String(j);
      p.box(
        k,
        "tile",
        pale ? "tile" : "deck",
        j / rows + gap,
        line(i) + g,
        (j + 1) / rows - gap,
        line(i + 1) - g,
        0.002,
      );
    }
  if (step) {
    p.box(id + ".nose", "step", "stripe", 0.86, 0.08, 0.938, 0.92, 0.005);
    return;
  }
  if (c.inlays > 0) {
    const r = 0.5 * Math.min(bay.length, width) * c.inlays;
    p.oval(id + ".key", "ring", "deck", 0.5, 0.5, r / bay.length, r / width, 0.004);
    p.oval(
      id + ".ring",
      "ring",
      "tile",
      0.5,
      0.5,
      (r * 0.77) / bay.length,
      (r * 0.77) / width,
      0.005,
      1 - c.stroke,
    );
    // Two pale bites into the inner medallion leave the central transfer
    // lane blue, rather than covering the whole circle with a pale disc.
    p.oval(
      id + ".centre",
      "ring",
      "deck",
      0.5,
      0.5,
      (r * 0.77 * (1 - c.stroke)) / bay.length,
      (r * 0.77 * (1 - c.stroke)) / width,
      0.0055,
    );
    for (const side of [-1, 1]) {
      const mid = 0.5 + (side * r * 0.395) / bay.length;
      p.box(
        id + ".stripe." + String(side + 1),
        "trim",
        "tile",
        mid - (r * 0.15) / bay.length,
        0.5 - (r * 0.48) / width,
        mid + (r * 0.15) / bay.length,
        0.5 + (r * 0.48) / width,
        0.006,
      );
    }
    if (!lod)
      p.oval(
        id + ".rim",
        "ring",
        "shadow",
        0.5,
        0.5,
        (r * 0.79) / bay.length,
        (r * 0.79) / width,
        0.007,
        0.976,
      );
  }
  if (!lod) {
    // A pressed dog-leg ties each outer lane back toward the centre. These
    // are paint sheets above the tread, never extra load-bearing faces.
    for (const side of [-1, 1]) {
      const outer = side < 0 ? 0 : 1,
        s = -side;
      const path = (u: number, v: number) => bay.floor(u, outer + s * v, 0.003);
      const tag = id + ".splice." + String(side + 1);
      const a = edge;
      w.skin(
        tag,
        "trim",
        "deck",
        up,
        path(0.16, 0),
        path(0.16, a * 0.69),
        path(0.23, a * 0.88),
        path(0.23, 0),
      );
      w.skin(
        tag,
        "trim",
        "deck",
        up,
        path(0.23, a * 0.62),
        path(0.23, a * 0.88),
        path(0.38, a * 0.88),
        path(0.38, a * 0.62),
      );
      w.skin(
        tag,
        "trim",
        "deck",
        up,
        path(0.38, a * 0.62),
        path(0.38, a * 0.88),
        path(0.44, a * 0.62),
        path(0.44, a * 0.36),
      );
      for (const u of [0.08, 0.1, 0.87, 0.89])
        p.box(
          tag,
          "trim",
          "frame",
          u,
          outer + s * 0.19 * a,
          u + 0.009,
          outer + s * 0.82 * a,
          0.0031,
        );
    }
  }
  if (lod !== 2)
    for (const sign of [-1, 1])
      for (let j = 0; j < c.rowsAcross; j++) {
        const u = 0.5 + sign * (0.222 + j * 0.034);
        for (let i = 0; i < c.dashes; i++) {
          const x = 0.5 + 0.49 * ((i + 0.5) / c.dashes - 0.5),
            h = 0.125 / c.dashes;
          p.box(
            id + ".dash." + String(sign + 1) + "." + String(j),
            "dash",
            "stripe",
            u - 0.012,
            x - h,
            u + 0.012,
            x + h,
            0.009,
          );
        }
      }
}
