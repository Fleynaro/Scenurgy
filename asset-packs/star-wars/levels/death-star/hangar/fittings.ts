import type { Vec3 } from "@scenurgy/contracts";
import type { StationWriter } from "../station/writer";
import { Y } from "../station/writer";
import { hands, faces } from "../shared/casting";

/** Geometric light surround with rounded inner and outer corners. The centre
 * is open: sky, parking and the exterior are never an opaque texture. */
export function mouth(
  w: StationWriter,
  x: number,
  z: number,
  h: number,
  margin: number,
  round: number,
) {
  const a = x - margin,
    b = h - margin - 0.4,
    c = 0.4 + b / 2,
    d = b / 2;
  // Structural wall and ring stay continuous at all LODs.
  for (const sign of hands)
    w.box(
      "mouth.cheek" + String(sign),
      "wall",
      "wall",
      [(sign * (x + a)) / 2, h / 2, z - 0.25],
      [x - a, h, 0.5],
      true,
    );
  w.box("mouth.top", "wall", "wall", [0, h - margin / 2, z - 0.25], [a * 2, margin, 0.5], true);
  w.box("mouth.sill", "frame", "frame", [0, 0.2, z - 0.25], [a * 2, 0.4, 0.5], true);
  const arc = (r: number, i: number, k: number): Vec3 => {
    const t = ((i + k / 10) * Math.PI) / 2;
    return [
      (i === 0 || i === 3 ? 1 : -1) * (a - round) + r * Math.cos(t),
      c + (i < 2 ? 1 : -1) * (d - round) + r * Math.sin(t),
      z - 0.513,
    ];
  };
  const loop: Vec3[] = [];
  for (let i = 0; i < 4; i++) {
    const corner: Vec3 = [i === 0 || i === 3 ? a : -a, c + (i < 2 ? d : -d), z - 0.513];
    for (let k = 0; k <= 10; k++) {
      const p = arc(round, i, k);
      loop.push(p);
      if (k < 10)
        w.facet(
          "mouth.spandrel" + String(i),
          "frame",
          "wall",
          [0, 0, -1],
          p,
          arc(round, i, k + 1),
          corner,
          undefined,
          true,
        );
    }
  }
  const inner = loop.map((_p, i) => arc(round - 0.32, Math.floor(i / 11), i % 11));
  for (let i = 0; i < loop.length; i++) {
    const j = (i + 1) % loop.length;
    const p = loop[i],
      q = loop[j],
      o = inner[i],
      s = inner[j];
    if (!p || !q || !o || !s) throw Error("Broken rim");
    w.facet("mouth.glow", "light", "lamp", [0, 0, -1], p, q, s, o, true);
    w.facet(
      "mouth.lip",
      "trim",
      "white",
      [-o[0], c - o[1], 0],
      o,
      s,
      [s[0], s[1], z],
      [o[0], o[1], z],
      true,
    );
  }
}

/** Hoist trusses and their downward-facing clamps are part of the hangar.
 * A suspended craft is a separate provider; an empty saddle is not a ship. */
export function hoist(
  w: StationWriter,
  id: string,
  x: number,
  h: number,
  z: number,
  span: number,
  drop: number,
  pairs: number,
) {
  const y = h - 1.5,
    stations = faces(w, 18, 12, 6);
  for (const side of hands) {
    const a = id + ".side" + String(side),
      u = z + 0.47 * side;
    for (const [i, t] of [h - 0.28, y].entries())
      w.box(a + ".rail" + String(i), "rail", "alloy", [0, t, u], [x * 2 - 0.18, 0.17, 0.14]);
    for (let i = 0; i < stations; i++) {
      const q = ((x - 0.25) * 2) / stations;
      const start = -x + 0.25 + i * q;
      w.tube(
        a + ".web" + String(i),
        "frame",
        "frame",
        [start, i % 2 ? y : h - 0.28, u],
        [start + q, i % 2 ? h - 0.28 : y, u],
        0.091,
        faces(w, 6, 5, 4),
        false,
      );
    }
  }
  // Avoid collision proxies for purely visual ceiling bracing; the actual
  // suspension rail always remains part of the physical load interface.
  w.box(id + ".guide", "rail", "frame", [0, y - 0.13, z], [2 * x - 0.3, 0.26, 0.83], true);
  for (let i = 0; i < pairs; i++) {
    const u = (i - (pairs - 1) / 2) * span,
      id2 = id + ".carriage" + String(i);
    w.box(id2, "frame", "alloy", [u, y - 0.47, z], [3.2, 0.46, 1.35], true);
    for (const sign of hands) {
      const stem = id2 + ".hook" + String(sign);
      w.box(
        stem,
        "post",
        "alloy",
        [u + sign * 0.86, h - (drop + 2.2) / 2, z],
        [0.2, drop - 2.2, 0.28],
        true,
      );
      w.box(
        stem + ".toe",
        "plate",
        "ink",
        [u + sign * 0.67, h - drop + 0.1, z],
        [0.64, 0.2, 0.72],
        true,
      );
      w.box(
        stem + ".pilot",
        "light",
        sign < 0 ? "accent" : "blue",
        [u + sign * 0.94, h - drop + 0.15, z + 0.37],
        [0.08, 0.08, 0.04],
      );
      if (w.lod === 0)
        for (let k = 0; k < 3; k++)
          w.box(
            stem + ".cuff" + String(k),
            "trim",
            "frame",
            [u + sign * 0.86, h - 2.35 - k * 0.21, z],
            [0.34, 0.12, 0.48],
          );
    }
  }
}

/** Four accessible flights converge on one raised inspection dais. The
 * tread tops join the deck at the last riser, not at the rail height. */
export function dais(w: StationWriter, z: number, size: number, steps: number, rise: number) {
  const y = steps * rise,
    x = size / 2;
  w.box("dais", "deck", "alloy", [0, y - 0.14, z], [size, 0.28, size], true);
  w.box(
    "dais.skirt",
    "frame",
    "frame",
    [0, (y - 0.28) / 2, z],
    [size - 0.34, y - 0.28, size - 0.34],
    true,
  );
  for (let j = 0; j < 4; j++) {
    const id = "dais.side" + String(j),
      t = (j * Math.PI) / 2,
      a = Math.round(Math.cos(t)),
      b = Math.round(Math.sin(t));
    const at = (d: number, h: number, u = 0): Vec3 => [a * d - b * u, h, z + b * d + a * u];
    for (let k = 0; k < steps; k++) {
      const top = rise * (steps - k),
        mid = x + (k + 0.5) * 0.38;
      const tick = id + ".step" + String(k);
      w.box(tick, "tread", "alloy", at(mid, top / 2), [0.38, top, size * 0.62], true, t);
      w.box(
        tick + ".edge",
        "trim",
        "white",
        at(mid + 0.13, top + 0.003),
        [0.045, 0.006, size * 0.62],
        false,
        t,
      );
      if (w.lod === 0)
        for (let stripe = 0; stripe < 5; stripe++)
          w.box(
            tick + ".groove" + String(stripe),
            "grille",
            "ink",
            at(mid, top + 0.004, (stripe - 2) * size * 0.106),
            [0.16, 0.008, 0.08],
            false,
            t,
          );
    }
    for (const s of hands)
      w.box(
        id + ".foot" + String(s),
        "post",
        "ink",
        at(x - 0.2, y / 2, s * (x - 0.23)),
        [0.26, y, 0.32],
        true,
        t,
      );
  }
  const n = faces(w, 32, 18, 10);
  w.tube("dais.index", "plate", "frame", [0, y, z], [0, y + 0.23, z], 1.33, 16, true, true);
  w.tube(
    "dais.index.button",
    "switch",
    "accent",
    [0, y + 0.23, z],
    [0, y + 0.25, z],
    0.43,
    n,
    true,
  );
  if (w.lod < 2)
    for (let j = 0; j < n; j++) {
      const t = (2 * Math.PI * j) / n;
      w.box(
        "dais.tick" + String(j),
        "light",
        j % 4 ? "accent" : "white",
        [1.1 * Math.cos(t), y + 0.247, z + 1.1 * Math.sin(t)],
        [0.15, 0.035, 0.052],
        false,
        t,
      );
    }
}
/** The white lines mark the working lane. Use a single thin face, not a
 * floating collision slab; the visible ramp itself is separate geometry. */
export function markings(w: StationWriter, x: number, z: number, lane: number, stripes: number) {
  for (const side of hands) {
    const id = "runway.side" + String(side);
    for (const [i, q] of [lane, x - 3].entries())
      w.panel(
        id + ".line" + String(i),
        "trim",
        "white",
        [side * q, 0.008, 0],
        [0.11, 0, 0],
        [0, 0, z - 0.66],
        Y,
      );
    for (let i = 0; i < stripes; i++) {
      const center = ((2 * (i + 0.5)) / stripes - 1) * (z - 4),
        width = Math.min(1.1, ((z - 4) / stripes) * 0.46);
      const a = side * (lane + 0.15),
        b = side * (x - 3.15);
      w.facet(
        id + ".stripe" + String(i),
        "trim",
        "white",
        Y,
        [a, 0.009, center - width - 2],
        [b, 0.009, center - width + 2],
        [b, 0.009, center + width + 2],
        [a, 0.009, center + width - 2],
      );
    }
    for (let i = 0; i < 12; i++)
      w.panel(
        id + ".dot" + String(i),
        "light",
        "lamp",
        [side * (lane - 0.4), 0.01, ((i - 5.5) * (z - 1)) / 6],
        [0.064, 0, 0],
        [0, 0, 0.16],
        Y,
      );
  }
}
