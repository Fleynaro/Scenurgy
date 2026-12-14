import type { V } from "@scenurgy/buildings-pack/houses/draft";
import { type Block, type site } from "./plates";
import type { Site } from "./loft";

/** The Rainscreen follows the sampled structure. Along a transfer deck
 * the ribbon is interrupted; a bridge must not span an open setback. */
export function details({ p, q, d }: Site, b: Block) {
  const { s, id, first, end, plate, x } = b,
    o = { parent: id };
  if (p.oval) {
    const steps = [12, 18, 24, 48, 72, 96][q] as number;
    for (let i = 0; i < steps; i++) {
      const rim = (angle: number) => {
        const f = s.floors * (0.5 + 0.5 * p.ovalHeight * Math.sin(angle));
        return { f, point: plate(f).point(0, 0.5 + 0.5 * p.oval * Math.cos(angle), 0.28, false) };
      };
      const a = rim((i * Math.PI * 2) / steps),
        e = rim(((i + 1) * Math.PI * 2) / steps);
      if ((a.f + e.f) / 2 < first || (a.f + e.f) / 2 >= end) continue;
      d.beam(id + ".rim", "Atrium", "trim", a.point, e.point, 0.8, 0.82, o);
    }
    for (let i = 1; i <= p.ribs; i++) {
      const v = (2 * i) / (1 + p.ribs) - 1,
        f = s.floors * (0.5 + 0.5 * p.ovalHeight * v);
      if (f < first || f >= end) continue;
      const span = (p.oval * Math.sqrt(1 - v * v)) / 2,
        at = plate(f);
      d.beam(
        id + ".bridge" + String(i),
        "Catwalk",
        "dark",
        at.point(0, 0.5 - span, 0.24, false),
        at.point(0, 0.5 + span, 0.24, false),
        0.76,
        1.35,
        o,
      );
      if (q >= 4)
        d.beam(
          id + ".rail" + String(i),
          "RoofRail",
          "metal",
          at.point(0, 0.5 - span, 0.96, false),
          at.point(0, 0.5 + span, 0.96, false),
          0.18,
          0.11,
          o,
        );
    }
  }
  const top = plate(end);
  for (let side = 0; side < 4; side++) {
    // Raised perimeter stock delineates both sloping cuts and transfer decks.
    const n = Math.max(1, Math.ceil(p.roundness * (q + 1) * 2));
    for (let i = 0; i <= n; i++) {
      const u = i === 0 ? 0 : 1 + (i - 1) / n,
        v = 1 + i / n;
      const a = top.point(side, u, 0.12, false),
        c = top.point(side, v, 0.12, false);
      d.beam(id + ".cornice", "Cornice", "trim", a, c, b.final ? 0.7 : 0.48, 0.42, o);
    }
    if (p.diagonal && side % 2 === 0) {
      // A canted band follows the curtain, not a chord through it. Both
      // endpoints are on this block; neither needs an adjacent tower.
      const run = (t: number) =>
        plate(end - p.rake * t * (end - first)).point(side, 0.36 + 0.64 * t, 0.41, false);
      const resolution = 2 + q * 3;
      for (let j = 0; j < resolution; j++) {
        const a = run(j / resolution),
          e = run((j + 1) / resolution);
        d.beam(id + ".diagonal" + String(side), "CornerBand", "trim", a, e, p.diagonal, 0.63, o);
        if (q >= 3) {
          const lower = (v: V): V => [v[0], v[1] - p.diagonal, v[2]];
          d.beam(
            id + ".lip" + String(side),
            "Sill",
            "dark",
            lower(a),
            lower(e),
            p.diagonal * 0.4,
            0.4,
            o,
          );
        }
      }
    }
    if (!b.final || !s.crown) continue;
    const base = (t: number) => top.point(side, t, 0, false);
    const arch = (t: number): V => {
      const a = base(t);
      return [
        a[0],
        a[1] + s.crown * (1 - p.bow * (side % 2 || t > 1 ? 0.89 : 0.89 * (1 - 2 * t) ** 2)),
        a[2],
      ];
    };
    const divisions = side % 2 ? 2 : ([4, 6, 9, 12, 18, 24][q] as number);
    // Continue the screen around the returns of a round floor plate.
    for (let j = 0; j < divisions + n; j++) {
      const u = j < divisions ? j / divisions : 1 + (j - divisions) / n,
        v = j < divisions ? (j + 1) / divisions : 1 + (j + 1 - divisions) / n,
        a = arch(u),
        c = arch(v);
      d.beam(
        id + ".band" + String(side),
        "Crown",
        "trim",
        a,
        c,
        Math.min(s.crown * 0.34, 1.95),
        0.76,
        o,
      );
      if (q > 0 || j === 0)
        d.beam(id + ".rib" + String(side), "Column", "metal", base(u), a, 0.2, 0.2, o);
      if (p.bow < 0.48)
        d.face(
          id + ".screen" + String(side),
          "Transom",
          "tile",
          [a[0] - x, 0, a[2] - s.z],
          [base(u), base(v), c, a],
          o,
        );
      if (q === 5 && p.bow > 0.48 && side % 2 === 0)
        d.beam(id + ".brace" + String(side), "Column", "metal", base(u), c, 0.13, 0.13, o);
    }
  }
  if (!b.final) return;
  const y = top.y - (Math.abs(p.slope) * (b.top - b.bottom)) / 2;
  const width = 2 * b.w * (1 - p.taper) * p.service,
    depth = 2 * b.d * (1 - p.taper) * p.service;
  const rise = Math.max(0.95, s.crown * 0.62);
  if (width) {
    const skirt = Math.abs(p.slope) * (b.top - b.bottom) * 0.5;
    d.box(
      id + ".plant",
      "Plant",
      "dark",
      [x, y + (rise - skirt) / 2, s.z],
      [width, rise + skirt, depth],
      o,
    );
    if (q >= 3) {
      d.box(
        id + ".hood",
        "RoofDeck",
        "roof",
        [x, y + rise, s.z],
        [width + 0.22, 0.32, depth + 0.22],
        o,
      );
      for (let j = 0; j < q * 2; j++)
        d.box(
          id + ".vent",
          "RoofVent",
          "metal",
          [x, y + rise + 0.24, s.z + depth * ((j + 0.5) / (q * 2) - 0.5)],
          [width * 0.8, 0.15, depth / (q * 4)],
          o,
        );
    }
  }
  if (p.antenna) {
    const base = y + (width ? rise : 0);
    d.box(
      id + ".mast",
      "Antenna",
      "metal",
      [x, base + p.antenna * 0.5, s.z],
      [0.39, p.antenna, 0.39],
      o,
    );
    if (q >= 3)
      for (const sign of [-1, 1])
        d.beam(
          id + ".guy",
          "Column",
          "metal",
          [x, base + 0.62 * p.antenna, s.z],
          [x + sign * b.w * 0.3, y, s.z],
          0.05,
          0.05,
          o,
        );
  }
}

/** Ground-level glazing uses individual upright office/retail apertures,
 * deliberately independent of the lean, rotation and floor pitch above. */
export function podium({ p, d, q, individual }: Site, base: ReturnType<typeof site>) {
  const id = "podium",
    o = { parent: id },
    { width: w, depth: l, z, height: h } = base;
  d.group(id, "Podium", [0, 0, z], "building", "retail");
  d.box(id + ".base", "Foundation", "floor", [0, 0.27, z], [w + 0.45, 0.54, l + 0.45], {
    ...o,
    solid: true,
  });
  const bearing = {
    id: id + ".core",
    center: [0, (h + 0.54) / 2, z] as V,
    size: [w, h - 0.54, l] as V,
  };
  d.box(bearing.id, "ExteriorWall", "wall", bearing.center, bearing.size, o);
  d.box(id + ".coping", "RoofDeck", "roof", [0, h - 0.17, z], [w + 0.63, 0.34, l + 0.63], o);
  const levels = Math.min(p.lobby, Math.floor(h / 3)),
    rise = (h - 0.9) / levels;
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2,
      sin = Math.sin(a),
      cos = Math.cos(a),
      length = side % 2 ? l : w,
      depth = side % 2 ? w : l;
    const r = (x: number, y: number, pad: number): V => [
      cos * x + sin * (depth / 2 + pad),
      y,
      z - sin * x + cos * (depth / 2 + pad),
    ];
    const n = Math.min(68, Math.max(2, Math.round(length / p.bay)));
    // A visible coping, lip and setback rail give the podium a real
    // perimeter at eye level, with no new material groups or false doors.
    if (q >= 2) {
      const edge = length * 0.5;
      d.beam(
        id + ".edge" + String(side),
        "Cornice",
        "metal",
        r(-edge, h + 0.16, -0.17),
        r(edge, h + 0.16, -0.17),
        0.4,
        0.47,
        o,
      );
      if (q >= 3)
        d.beam(
          id + ".rail" + String(side),
          "RoofRail",
          "beam",
          r(-edge, h + 1, -0.17),
          r(edge, h + 1, -0.17),
          0.11,
          0.12,
          o,
        );
      for (let i = 0; i < n && q >= 3; i++) {
        const x = (i / n - 0.5) * length;
        d.beam(
          id + ".baluster" + String(side),
          "RoofRail",
          "metal",
          r(x, h, -0.17),
          r(x, h + 1, -0.17),
          0.11,
          0.12,
          o,
        );
        if (q >= 4 && i % 3 === 0 && (side || Math.abs(x) > 9))
          d.beam(
            id + ".pier" + String(side),
            "Column",
            "stone",
            r(x, 0.49, 0.32),
            r(x, h, 0.32),
            0.52,
            0.54,
            o,
          );
      }
    }
    for (let f = 0; f < levels; f++) {
      const y = 0.55 + rise * f,
        k = id + ".s" + String(side) + ".f" + String(f);
      for (let i = 0; i < n; i++) {
        const tag = individual ? k + ".p" + String(i) : k;
        const a = (i / n - 0.5) * length + 0.11,
          c = ((i + 1) / n - 0.5) * length - 0.11;
        d.face(
          tag + ".pane",
          "WindowPane",
          "glass",
          [sin, 0, cos],
          [r(a, y, 0.13), r(c, y, 0.13), r(c, y + rise * 0.82, 0.13), r(a, y + rise * 0.82, 0.13)],
          o,
        );
        if (q >= 2)
          d.beam(
            tag + ".post",
            "WindowFrame",
            "metal",
            r(a - 0.11, y, 0.17),
            r(a - 0.11, y + rise, 0.17),
            0.23,
            0.24,
            o,
          );
      }
      d.beam(
        k + ".beam",
        "Spandrel",
        "panel",
        r(-length * 0.5, y + rise * 0.91, 0.21),
        r(length * 0.5, y + rise * 0.91, 0.21),
        rise * 0.18,
        0.36,
        o,
      );
    }
  }
  const front = z + l / 2,
    entrance = Math.min(w * 0.58, 17),
    high = Math.min(h - 0.55, 5);
  d.box(
    id + ".awning",
    "Canopy",
    "trim",
    [0, high, front + p.canopy / 2],
    [entrance, 0.43, p.canopy],
    o,
  );
  d.box(
    id + ".landing",
    "Landing",
    "stone",
    [0, 0.29, front + p.canopy / 2],
    [entrance, 0.58, p.canopy + 0.85],
    o,
  );
  for (const k of [-1, 1]) {
    d.box(
      id + ".leg" + String(k + 1),
      "Column",
      "beam",
      [k * entrance * 0.465, high * 0.5, front + p.canopy * 0.9],
      [0.38, high, 0.38],
      o,
    );
    d.box(
      id + ".leaf" + String(k + 1),
      "DoorPanel",
      "tile",
      [k * 1.03, (high + 0.45) * 0.5, front + 0.51],
      [2, high - 0.65, 0.18],
      o,
    );
    if (q >= 3) {
      d.box(
        id + ".reveal" + String(k + 1),
        "Entrance",
        "metal",
        [k * 2.1, (high + 0.45) * 0.5, front + 0.54],
        [0.14, high - 0.65, 0.41],
        o,
      );
      d.box(
        id + ".bar" + String(k + 1),
        "Transom",
        "trim",
        [k * 0.24, 1.65, front + 0.68],
        [0.06, 1.25, 0.15],
        o,
      );
    }
  }
  if (q === 5)
    for (let j = 0; j < 8; j++)
      d.box(
        id + ".slat",
        "Sill",
        "metal",
        [0, high - 0.26, front + (p.canopy * (j + 0.5)) / 8],
        [entrance * 0.9, 0.115, 0.05],
        o,
      );
  if (q >= 2) {
    // The lobby rests on a raised stone landing rather than hanging at
    // the front of a tall plinth. Four rises reach its top plane exactly.
    for (let i = 1; i <= 4; i++) {
      d.box(
        id + ".step" + String(i),
        "Landing",
        "stone",
        [0, i * 0.0725, front + p.canopy + 0.85 + (4.5 - i) * 0.38],
        [entrance * 0.68, i * 0.145, 0.38],
        o,
      );
    }
  }
  return bearing;
}
