import type { Elevation } from "../elevation";
import type { Izba } from "./parameters";

interface Chord {
  readonly left: number;
  readonly right: number;
}

function order(p: Izba, rise: number) {
  const half = p.width / 2;
  const requested = Math.min(1.18, 0.42 * rise);
  for (let count = p.attic; count > 0 && requested > 0.32; count--) {
    const w = Math.min(0.77, (p.width * 0.39) / count);
    const bound = (count - 1) * w * 0.645 + w / 2 + 0.08;
    const h = Math.min(requested, rise * (1 - bound / half) - 0.2);
    if (h <= 0.32) continue;
    const base = Math.max(
      0.125,
      Math.min(0.42 * rise - h / 2, rise * (1 - bound / half) - h - 0.075),
    );
    const holes = Array.from({ length: count }, (_, i): Chord => {
      const centre = (i + 0.5 - count / 2) * w * 1.29;
      return { left: centre - w / 2, right: centre + w / 2 };
    });
    return { base, head: base + h, holes };
  }
  return undefined;
}

/** Build closed gable stock around true attic apertures, not glass laid over
 * a solid plank. A row is admitted only if its outer jamb fits the rake and
 * the heel preserves enough bearing, even after the width or pitch changes.
 * @param e - Front or rear gable elevation.
 * @param p - Whole timber dwelling dimensions.
 * @param plate - Local heel, in site metres above grade.
 * @param rise - Slope wetted by the gable face, not the longer eaves rise.
 * @param id - Stable prefix shared with the roof and the old window address. */
export function gableOpenings(e: Elevation, p: Izba, plate: number, rise: number, id: string) {
  const { d } = e,
    b = p.width / 2;
  const top = plate + rise,
    into = -0.097;
  const depth = 0.097;
  const half = (y: number) => (b * (top - y)) / rise;
  const show = order(p, rise);
  const emit = (a: Chord, z: Chord, bottom: number, head: number) =>
    d.face(
      id,
      "GableWall",
      "wood",
      [e.nx, 0, e.nz],
      a.left < a.right && z.left < z.right
        ? [e.at(a.left, bottom), e.at(z.left, head), e.at(z.right, head), e.at(a.right, bottom)]
        : [e.at(a.left, bottom), e.at(0, head), e.at(a.right, bottom)],
      { parent: "roof" },
    );
  const sym = (y: number): Chord => ({ left: -half(y), right: half(y) });
  const foot = show ? plate + show.base : plate,
    head = show ? plate + show.head : plate;
  if (!show) emit(sym(plate), sym(top), plate, top);
  else {
    emit(sym(plate), sym(foot), plate, foot);
    emit(sym(head), sym(top), head, top);
    let atFoot = -half(foot),
      atHead = -half(head);
    for (const hole of show.holes) {
      emit({ left: atFoot, right: hole.left }, { left: atHead, right: hole.left }, foot, head);
      atFoot = atHead = hole.right;
    }
    emit({ left: atFoot, right: half(foot) }, { left: atHead, right: half(head) }, foot, head);
  }

  if (!d.level) {
    // Removed board runs are bounded by the actual aperture, preserving
    // individual grain/butt-joints elsewhere instead of adding a flashing mask.
    const n = 2 * Math.ceil(b / p.plank);
    for (let i = 0; i < n; i++) {
      const left = -b + (i * 2 * b) / n,
        right = left + ((2 * b) / n) * 0.94;
      const limit = top - (rise * Math.max(Math.abs(left), Math.abs(right))) / b;
      const board = (y: number, cap: number) => {
        if (cap - y > 0.005)
          e.box(
            "roof",
            id + ".board" + String(i),
            "GableBoard",
            "wood",
            (left + right) / 2,
            (y + cap) / 2,
            0.012,
            right - left,
            cap - y,
            0.026,
          );
      };
      if (show?.holes.some((h) => h.left < right && h.right > left)) {
        board(plate, Math.min(limit, foot));
        board(head, limit);
      } else board(plate, limit);
    }
  }

  if (!show) return;
  for (const [i, hole] of show.holes.entries()) {
    const u = (hole.left + hole.right) / 2,
      w = hole.right - hole.left,
      h = head - foot;
    const v = (foot + head) / 2,
      key = id + ".window" + String(i);
    const trim = 0.057,
      sash = -0.059;
    d.group(key, "Window", e.at(u, v, sash), "roof", "service");
    // Timber returns at Near/Mid genuinely meet the pane and opaque wall.
    // Far retains the cut face but projects its trim to the outward plane.
    const frame = (x: number, y: number, width: number, height: number) => {
      if (d.level === 2)
        e.face(key, key + ".frame", "WindowFrame", "trim", x, y, 0.009, width, height);
      else
        e.box(
          key,
          key + ".frame",
          "WindowFrame",
          "trim",
          x,
          y,
          into / 2,
          width,
          height,
          depth + 0.018,
        );
    };
    for (const s of [-1, 1]) {
      frame(u + (s * (w - trim)) / 2, v, trim, h);
      frame(u, v + (s * (h - trim)) / 2, w - 2 * trim, trim);
    }
    if (d.level === 2) e.face(key, key + ".pane", "WindowPane", "glass", u, v, sash + 0.007, w, h);
    else e.box(key, key + ".pane", "WindowPane", "glass", u, v, sash, w, h, 0.014);
    if (d.level < 2) {
      e.box(key, key + ".m", "GlazingBar", "light", u, v, sash + 0.011, 0.032, h - 2 * trim, 0.018);
      e.box(
        key,
        key + ".t",
        "GlazingBar",
        "light",
        u,
        v + h * 0.146,
        sash + 0.011,
        w - 2 * trim,
        0.032,
        0.018,
      );
      e.box(
        key,
        key + ".sill",
        "WindowSill",
        "accent",
        u,
        foot - 0.025,
        0.031,
        w + 0.11,
        0.066,
        0.092,
      );
    }
  }
}
