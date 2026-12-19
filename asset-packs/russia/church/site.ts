import type { V } from "@scenurgy/buildings-pack/houses/draft";
import { arch, Bay, type Site } from "./stonework";
import { lining } from "../interiors/lining";
import { apseDoor } from "./interior";
import { lancet, steps } from "./openings";

/** @param e - Midpoint on the back elevation at grade. A half-ellipsoid
 * stands on each closed apse. The flat seam is on the already sealed nave.
 * Use the chord midpoint (not the tangent radius) to place real glazing. */
export function apses(s: Site, e: Bay, parent: string, span: number, rise: number) {
  const { p, d, q } = s;
  if (!p.apseSpan) return;
  const count = 2 * p.apsePairs + 1,
    pitch = (p.apseSpan * span) / count,
    facets = [4, 6, 8, 12, 16, 24][q] ?? 12;
  if (pitch < 0.81) return;
  for (let i = 0; i < count; i++) {
    const mid = i - p.apsePairs,
      opening = apseDoor(p, mid),
      // A fixed odd count puts a full chord on the centre of the altar
      // window. Its framing and supports then survive all LOD changes.
      n = opening ? 13 : facets,
      r = pitch * (mid === 0 ? 0.51 : 0.47),
      run = r * p.apseRun,
      base = p.plinth,
      top = base + rise * p.apseHeight * (mid === 0 ? 1 : 0.84),
      id = parent + ".apse" + String(i),
      chart = e.offset(mid * pitch, 0, -0.01);
    d.group(id, "Apse", chart.origin, parent);
    const point = (j: number, y: number, f = 1) =>
      chart.at(
        r * f * Math.sin(Math.PI * (j / n - 0.5)),
        y,
        run * f * Math.cos(Math.PI * (j / n - 0.5)),
      );
    for (let j = 0; j < n; j++) {
      const a = point(j, 0),
        b = point(j + 1, 0),
        angle = Math.atan2(a[2] - b[2], b[0] - a[0]),
        pos: V = [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2],
        bay = new Bay(d, pos, angle),
        out: V = [bay.nx, 0, bay.nz];
      d.face(id + ".base", "Foundation", "floor", out, [a, b, point(j + 1, base), point(j, base)], {
        parent: id,
      });
      if (opening) {
        const width = Math.hypot(a[0] - b[0], a[2] - b[2]),
          axis = bay.offset(0, base);
        const light = j === 6 || (pitch >= 2.2 && (j === 3 || j === 9));
        const w = Math.min(width * 0.69, 1.14),
          h = (top - base) * 0.46,
          y = (top - base) * 0.24;
        if (light) lancet(s, axis.offset(0, y), id, id + ".window" + String(j), w, h, true);
        const cut = h - Math.min(w * 0.5 * (1 + p.ogive * 0.65), h * 0.39);
        lining(axis, id, width, top - base, 0.18, light ? [{ x: 0, y, w, h: cut }] : []);
      } else
        d.face(
          id + ".shell",
          "ExteriorWall",
          "wall",
          out,
          [point(j, base), point(j + 1, base), point(j + 1, top), point(j, top)],
          { parent: id },
        );
      d.face(
        id + ".band",
        "Cornice",
        "light",
        out,
        [
          point(j, top - 0.17, 1.04),
          point(j + 1, top - 0.17, 1.04),
          point(j + 1, top, 1.04),
          point(j, top, 1.04),
        ],
        { parent: id },
      );
      const h = Math.min(run, rise * 0.37),
        bands = q === 5 ? 14 : q === 4 ? 10 : q + 2;
      for (let k = 0; k < bands; k++) {
        const t = (Math.PI * 0.5 * k) / bands,
          u = (Math.PI * 0.5 * (k + 1)) / bands,
          node = (j: number, t: number) => point(j, top + h * Math.sin(t), 1.05 * Math.cos(t));
        const pts = [node(j, t), node(j + 1, t), node(j + 1, u)];
        if (k < bands - 1) pts.push(node(j, u));
        d.face(id + ".roof", "DomeGore", "roof", [bay.nx, 1, bay.nz], pts, { parent: id });
      }
    }
    // Complete a watertight half-prism. The flat back is inset a
    // centimetre into the nave to avoid coincident render faces.
    const floor = Array.from({ length: n + 1 }, (_, j) => point(j, base));
    const cap = Array.from({ length: n + 1 }, (_, j) => point(j, top));
    if (opening) {
      // The exact polygon is the finished pavement. Horizontal courses
      // underneath support feet up to the inner face of the polygonal wall.
      d.face(id + ".paving", "Foundation", "stone", [0, 1, 0], floor, { parent: id });
      d.face(id + ".soffit", "RoofDeck", "light", [0, -1, 0], cap, { parent: id });
      const strips = Math.ceil(run / 0.15);
      for (let k = 0; k < strips; k++) {
        const t = (k + 0.5) / strips;
        const span = 2 * r * Math.sqrt(1 - t * t);
        d.box(
          id + ".baseStrip" + String(k),
          "Foundation",
          "floor",
          chart.at(0, base / 2, t * run),
          [span, base, run / strips],
          { parent: id, solid: true },
        );
      }
      const gate = chart.offset(0, base + opening.h, -0.34);
      // A hollow archivolt finishes the opening on the side facing the nave.
      arch(
        s,
        gate,
        id,
        id + ".order",
        "VaultPanel",
        "stone",
        opening.w / 2,
        Math.min((top - base - opening.h) * 0.76, opening.w * 0.31),
        0,
        0.14,
        p.ogive,
        0.13,
      );
      for (const sign of [-1, 1])
        d.box(
          id + ".jamb" + String(sign),
          "WallPier",
          "stone",
          chart.at(sign * (opening.w / 2 + 0.07), base + opening.h / 2, -0.33),
          [0.14, opening.h, 0.16],
          { parent: id, solid: true },
        );
      continue;
    }
    const inward: V = [-chart.nx, 0, -chart.nz];
    d.face(id + ".shell", "ExteriorWall", "wall", [0, 1, 0], cap, { parent: id });
    d.face(id + ".shell", "ExteriorWall", "wall", [0, -1, 0], floor, { parent: id });
    d.face(
      id + ".shell",
      "ExteriorWall",
      "wall",
      inward,
      [point(0, base), point(n, base), point(n, top), point(0, top)],
      { parent: id },
    );
    // Three fixed stations survive all tessellation changes. The opening
    // stands on the actual edge with symmetric reveal tolerance at low LOD.
    const slots = pitch >= 2.2 ? 3 : 1;
    for (let j = 0; j < slots; j++) {
      const t = (Math.PI * (j + 1)) / (slots + 1) - Math.PI / 2,
        angle = e.yaw + Math.atan2(run * Math.sin(t), r * Math.cos(t)),
        face = new Bay(
          d,
          chart.at(r * Math.sin(t), base + (top - base) * 0.24, run * Math.cos(t)),
          angle,
        );
      lancet(
        s,
        face,
        id,
        id + ".window" + String(j),
        Math.min(0.42 * r, 1.09),
        (top - base) * 0.46,
        true,
      );
    }
    // A bearing is a chord-local contact. Unlike an encompassing box this
    // excludes the empty exterior corner. Keep it identical in each inspection.
    const width = r * 0.92;
    d.box(
      id + ".rib",
      "WallPier",
      "wall",
      chart.at(0, top * 0.5, run * 0.37),
      [width, top, run * 0.74],
      { parent: id, solid: true },
    );
  }
}
/** @param e - Ground on the west front. @param span - Front width.
 * A raised processional platform has a real open undercroft and optional
 * lateral flights. A small chapel only needs a landing and front steps. */
export function approach(s: Site, e: Bay, parent: string, span: number, plain = false) {
  const { p, d, q } = s,
    h = p.plinth,
    deep = plain ? 0 : p.portico,
    porch = plain ? 0 : p.terrace,
    id = parent + ".stairs",
    w = Math.min(span, p.doorWidth * 1.6 + 1);
  if (!porch) {
    steps(s, e, parent, id, w, h, Math.max(1.45, deep + 0.62));
    if (deep && span > w) {
      for (const sign of [-1, 1])
        e.box(
          parent,
          id + ".wing",
          "Foundation",
          "floor",
          (sign * (w + span)) / 4,
          h / 2,
          (deep + 0.62) / 2,
          (span - w) / 2,
          h,
          deep + 0.62,
          true,
        );
    }
    return;
  }
  const depth = Math.max(deep + 1.15, porch, 2.35),
    b = span / p.arcadeBays,
    pier = b * 0.18,
    slab = Math.min(0.26, h * 0.19),
    r = (b - pier) / 2,
    rise = Math.min(r, h * 0.37),
    stem = h - slab - rise;
  e.box(
    parent,
    id + ".deck",
    "TerraceDeck",
    "stone",
    0,
    h - slab / 2,
    depth / 2,
    span + 0.22,
    slab,
    depth + 0.15,
    true,
  );
  for (let i = 0; i <= p.arcadeBays; i++) {
    const x = i * b - span / 2;
    e.box(
      parent,
      id + ".support" + String(i),
      "Column",
      "light",
      x,
      stem / 2,
      depth - 0.21,
      pier,
      stem,
      0.42,
      true,
    );
    if (i === p.arcadeBays) break;
    arch(
      s,
      e.offset(x + b / 2, stem),
      parent,
      id + ".arc",
      "VaultPanel",
      "stone",
      r,
      rise,
      depth,
      Math.min(0.18, slab),
      0,
      0.42,
    );
    if (q >= 2 && p.lateralStairs) {
      const bars = Math.max(3, Math.ceil(b / 0.36));
      for (let j = 0; j < bars; j++)
        e.box(
          parent,
          id + ".pickets",
          "Baluster",
          "light",
          x + ((j + 0.5) * b) / bars,
          h + 0.42,
          depth - 0.076,
          0.086,
          0.84,
          0.098,
        );
    }
  }
  if (p.lateralStairs) {
    e.box(parent, id + ".top", "Handrail", "stone", 0, h + 0.88, depth - 0.076, span, 0.12, 0.19);
    for (const sign of [-1, 1])
      steps(
        s,
        new Bay(d, e.at((sign * span) / 2, 0, depth / 2), e.yaw + (sign * Math.PI) / 2),
        parent,
        id + (sign > 0 ? ".r" : ".l"),
        depth * 0.87,
        h,
        0.65,
      );
  } else steps(s, e.offset(0, 0, depth), parent, id, w, h, 0.56);
}
