import type { HallDetail } from "../../halls/controls";
import { profile, Stock, type Piece, sides, strip, walls, seal } from "../kit";

/** Distinct from the two-storey reading gallery. These freestanding deep
 * cabinets carry indexed illuminated records on all FOUR faces. */
export const stackProfile = profile(
  {
    width: [12, 26, 0.1, 15.4, "Hall width (m)", "Plan"],
    depth: [18, 38, 0.1, 24, "Hall depth (m)", "Plan"],
    height: [6.4, 13, 0.1, 9.3, "Hall height (m)", "Plan"],
    banks: [1, 3, 1, 2, "Freestanding pairs", "Stacks"],
    rows: [12, 36, 1, 24, "Indexed shelves", "Stacks"],
    cells: [5, 27, 1, 18, "Long-face cells", "Stacks"],
    thickness: [0.84, 2.4, 0.01, 1.53, "Rack thickness (m)", "Stacks"],
    aisle: [3.2, 5.4, 0.1, 3.6, "Central aisle (m)", "Stacks"],
    occupancy: [0.16, 1, 0.01, 0.84, "Illuminated cells", "Stacks"],
    clearance: [0.22, 1.9, 0.01, 0.71, "Top reveal (m)", "Stacks"],
    panels: [3, 12, 1, 6, "Wall panel groups", "Structure"],
  },
  {
    wall: 0x384946,
    stone: 0x122724,
    floor: 0x575864,
    trim: 0x7f9da6,
    inlay: 0x194944,
    softLight: 0xbffbfd,
    coolLight: 0x32967a,
    gold: 0x877953,
    grain: 0.17,
    emission: 0.95,
  },
);
type Bay = typeof stackProfile.defaults;

/** O(1) indexed luminance. Stable per logical record, independent of LOD,
 * batch traversal and other modules. No runtime texture fetch is needed. */
function unit(i: number) {
  let n = Math.imul(i ^ (i >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** Build a single rack, local X along the aisle. Service cabinets stand on
 * a shallow stone plinth. Shelf ids persist through optical downsampling. */
export function recordBank(p: Piece, c: Bay, length: number, salt: number) {
  // At the shortest rack length a 2.4 m end is nearly as wide as its
  // face. Budget by actual cell area before emitting the optional glints;
  // 15k × 14 triangles leaves 35k for shelving, walls and sockets.
  const micro =
    c.banks * 4 * c.rows * (c.cells + Math.max(2, Math.round((c.cells * c.thickness) / length))) <=
    15000;
  const a = length / 2,
    b = c.thickness / 2,
    h = c.height - c.clearance;
  p.box("stone", -a, a, 0, h, -b, b, "solid");
  p.child("base", "plinth").box("trim", -a - 0.14, a + 0.14, 0, 0.12, -b - 0.14, b + 0.14, "solid");
  p.child("cap", "capital").box(
    "alloy",
    -a - 0.07,
    a + 0.07,
    h - 0.14,
    h,
    -b - 0.07,
    b + 0.07,
    "solid",
  );
  for (const s of sides)
    for (const end of [false, true]) {
      const half = end ? b : a;
      const face = p.child(
        (end ? "end" : "row") + String(s),
        "frame",
        end ? [s * a, 0, 0] : [0, 0, s * b],
        end ? (s * Math.PI) / 2 : s > 0 ? 0 : Math.PI,
      );
      const dxCount = end ? Math.max(2, Math.round((c.cells * b) / a)) : c.cells;
      const pitch = (h - 0.28) / c.rows,
        dx = (2 * half - 0.044) / dxCount;
      for (let j = 0; j < c.rows; j++) {
        const shelf = face.child("s" + String(j), "recordRow", [
          0.022 - half,
          0.14 + j * pitch,
          0.008,
        ]);
        shelf.rect("inset", 0, 2 * half - 0.044, 0.032, pitch - 0.016, 0);
        if (!p.w.lod)
          shelf.child("edge", "shelf").rect("ink", 0, 2 * half - 0.044, 0, 0.032, 0.007);
        const stride = p.steps(1, 2, 4);
        for (let i = 0; i < dxCount; i += stride) {
          const light = unit(c.seed + salt + (end ? 201 : 0) + i + 47 * j + 3249 * s),
            x = i * dx,
            k = Math.min(stride, dxCount - i) * dx;
          if (light >= c.occupancy) continue;
          // Bright read heads on top of dimmer memory cells. Foreground
          // highlights are batched on their row, not one draw per pixel.
          shelf.rect(
            light > 0.34 ? "data" : "alloy",
            x + k * 0.11,
            x + k * 0.89,
            pitch * 0.16,
            pitch * 0.88,
            0.004,
          );
          if (p.w.lod === 0) {
            shelf.rect(
              "inset",
              x + k * (0.12 + 0.17 * light),
              x + k * 0.78,
              pitch * 0.19,
              pitch * 0.81,
              0.006,
            );
            shelf.rect(
              light > 0.72 ? "light" : "cool",
              x + 0.06 * k,
              x + 0.15 * k,
              pitch * 0.39,
              pitch * 0.58,
              0.01,
            );
            if (!micro) continue;
            shelf.rect("ink", x + 0.8 * k, x + 0.87 * k, 0.036, pitch * 0.89, 0.007);
            shelf.rect(
              "alloy",
              x + 0.34 * k,
              x + 0.42 * k,
              pitch * 0.24,
              pitch * (0.37 + 0.4 * light),
              0.009,
            );
            shelf.rect(
              "data",
              x + 0.6 * k,
              x + 0.64 * k,
              pitch * 0.35,
              pitch * (0.44 + 0.33 * light),
              0.01,
            );
          }
        }
      }
    }
}

/** Solid, continuous pavement as noted on the supplied image. Keeping
 * lateral clearances independent from rack length preserves cross aisles. */
export function buildStackHall(lod: HallDetail, edits: Partial<Bay> = {}) {
  const c = stackProfile.resolve({ ...edits, lod }),
    w = new Stock(c, lod),
    sockets = walls(w);
  const x = c.width / 2,
    d = c.depth / 2,
    pitch = (c.depth - 4.4) / c.banks;
  const deck = w.room.child("deck", "pavement");
  deck.box("floor", -x, x, -0.21, 0, -d, d, "solid");
  for (const s of sides) {
    for (let i = 0; i < c.banks; i++) {
      const z = (i + 0.5 - c.banks / 2) * pitch;
      const rack = deck.mount(
        "bank" + String(s) + "-" + String(i),
        "stack",
        [(s * (c.aisle + c.thickness)) / 2, 0, z],
        Math.PI / 2,
        5600,
      );
      recordBank(rack, c, pitch - 1.86, i * 5187 + s * 3769);
    }
    const lane = w.room.child(
        "lining" + String(s),
        "gallery",
        [s * (x - 0.235), 0, 0],
        (-s * Math.PI) / 2,
        s > 0,
      ),
      m = (c.depth - 0.7) / c.panels;
    for (let i = 0; i < c.panels; i++) {
      const panel = lane.child("niche" + String(i), "panel", [(i + 0.5 - c.panels / 2) * m, 0, 0]);
      for (const j of [-1, 0, 1]) {
        const trim = panel.child("line" + String(j), "flute", [j * m * 0.304, 0, 0]);
        strip(trim, "alloy", 0, 0.28, c.height - 0.24, m * 0.14, 0.009);
        strip(trim, "stone", 0, 0.34, c.height - 0.3, m * 0.122, 0.015);
        if (lod < 2)
          for (let k = 0; k < 4; k++)
            trim
              .child("glyph" + String(k), "inlay")
              .rect(
                "gold",
                -0.046 * m,
                0.045 * m,
                c.height * (0.18 + 0.1 * k),
                c.height * (0.19 + 0.1 * k),
                0.018,
              );
      }
      panel.child("lamp", "lamp").box("light", -m * 0.23, m * 0.23, 0.02, 0.08, 0.16, 0.46);
    }
  }
  const lintel = w.room.child("beacon", "beacon", [0, 0, d - 0.24], Math.PI, true);
  lintel.rect("gold", -0.44, 0.44, c.portalHeight + 0.99, c.height - 0.42, 0);
  strip(
    lintel.child("lamp", "lamp"),
    "light",
    0,
    c.portalHeight + 1.25,
    c.height - 0.75,
    0.19,
    0.008,
  );
  return seal(w, sockets);
}
