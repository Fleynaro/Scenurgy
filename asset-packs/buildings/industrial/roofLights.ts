import { edges } from "../apartments/massing";
import type { Point } from "./plan";
import { gauge, type RoofFrame, strip, tolerance } from "./roofFrame";
import { height, type Run } from "./roofProfile";

/** Rectangular penetration through a single opaque field, in roof-frame metres. */
export interface Openings {
  /** Strip that owns the penetrations. Undefined for a sealed roof. */ readonly run?: Run;
  /** Stations across the slope, ordered left to right. */ readonly inset: Point;
  /** Disjoint cuts along the ridge, ordered back to front. */ readonly cuts: readonly Point[];
}

/** @param f - Fitted local section.
 * @param runs - Actual opaque and transparent strips.
 * @returns A row of cowls over the widest uninterrupted opaque part of the
 * inscribed core. Any point in that rectangle has supporting skin above the
 * interior, including on chamfered halls. No box extends across a skylight. */
export function openings(f: RoofFrame, runs: readonly Run[]): Openings {
  const { p, coreWidth, coreDepth } = f.hall;
  // Stay 10% inboard of the core edges. A typical 1.4 × 1.7 m flue narrows
  // for close teeth and keeps an equal shoulder on both sides of the cut.
  const span = 0.45 * (p.transverseRoof ? coreDepth : coreWidth);
  const length = 0.45 * (p.transverseRoof ? coreWidth : coreDepth);
  let owner: Run | undefined,
    w = 0,
    u = 0;
  for (const r of runs) {
    const a = Math.max(r.a, -span),
      b = Math.min(r.b, span);
    if (r.glass || b - a <= w) continue;
    owner = r;
    w = b - a;
    u = (a + b) / 2;
  }
  if (!p.roofVents || !owner) return { inset: [0, 0], cuts: [] };
  const width = Math.min(0.28 * w, 0.55 + 0.36 * p.roofVents);
  // At most four cowls per stand-alone building and 1.5 m minimum service
  // clearance between housings. A second body shares the fine detail allowance.
  const n = Math.min(
    Math.floor((length * 2) / 3.2),
    Math.ceil((4 * p.roofVents) / Math.sqrt(p.bodies)),
  );
  const cuts = Array.from({ length: n }, (_, i): Point => {
    const v = length * ((2 * i + 1) / n - 1);
    return [v - 0.85, v + 0.85];
  });
  return { run: owner, inset: [u - width, u + width], cuts };
}

/** @param f - Current construction pass. @param r - Surface supporting the curb.
 * @param inset - Pair of u limits. @param cut - Pair of v limits.
 * @param i - Stable index along the ridge.
 * Place the skirt at the real sloping cut and level the weather hood above
 * the higher edge. The gap under that hood is open between corner supports. */
function cowl(f: RoofFrame, r: Run, inset: Point, cut: Point, i: number) {
  const {
    d,
    id,
    hall: { p },
  } = f;
  const [a, b] = inset,
    [lo, hi] = cut;
  const ring: Point[] = [
    [a, hi],
    [b, hi],
    [b, lo],
    [a, lo],
  ];
  const parent = id + ".vent" + String(i),
    options = { parent };
  const curb = Math.max(height(r, a), height(r, b)) + gauge + 0.26 + 0.56 * p.roofVents;
  const gap = 0.25 + 0.36 * p.roofVents;
  const u = (a + b) / 2,
    v = (lo + hi) / 2;
  d.group(parent, "RoofVent", f.at(u, height(r, u), v), id);
  for (const [n, [start, end]] of edges(ring).entries()) {
    const [x, z] = start,
      [x2, z2] = end;
    // The thin folded skirt is visible from the well and the exterior.
    // Using opposite winding keeps both surfaces linked to the same metal.
    const panel = [
      f.at(x, height(r, x), z),
      f.at(x2, height(r, x2), z2),
      f.at(x2, curb, z2),
      f.at(x, curb, z),
    ];
    for (const sign of [-1, 1])
      d.face(parent + ".curb", "VentCurb", "panel", f.normal(start, end, sign), panel, options);
    d.box(
      parent + ".leg" + String(n),
      "VentPost",
      "metal",
      f.at(x, curb + gap / 2, z),
      [0.055, gap, 0.055],
      options,
    );
    if (d.level === 0)
      for (let j = 1; j <= 2; j++) {
        const y = curb + (j * gap) / 3;
        d.beam(
          parent + ".blade" + String(j),
          "RoofLouvre",
          "metal",
          f.at(x, y, z),
          f.at(x2, y, z2),
          0.045,
          0.09,
          options,
        );
      }
  }
  // A 12 cm drip overhang shields the open louvres. The bottom of the
  // 10 cm cap is exactly level with the ends of all four posts.
  d.box(
    parent + ".lid",
    "VentCap",
    f.band,
    f.at(u, curb + gap + 0.05, v),
    [b - a + 0.24, 0.1, hi - lo + 0.24],
    {
      ...options,
      rotateY: p.transverseRoof ? -Math.PI / 2 : 0,
    },
  );
}

/** @param f - Actual roof outline. @param r - One possibly translucent plane.
 * @param holes - Row of disjoint air passages. Only the supporting plane is split.
 * Emit a complete weather face and lining per convex panel. A roof light has
 * two transmissive surfaces and no structural panel across its aperture. */
export function sheets(f: RoofFrame, r: Run, holes: Openings) {
  const { d, id } = f;
  const key = id + "." + r.key,
    type = r.glass ? "ShedLight" : "RoofDeck";
  const options = { parent: id };
  const poly = strip(f.rim, r.a, r.b);
  /** @param piece - Clockwise convex tile, already cut around any penetrations. */
  function tile(piece: readonly Point[]) {
    d.face(
      key,
      type,
      r.glass ? "glass" : "roof",
      [0, 1, 0],
      piece.map(([x, z]) => f.at(x, height(r, x) + gauge, z)),
      options,
    );
    d.face(
      key,
      type,
      r.glass ? "glass" : "roof",
      [0, -1, 0],
      piece.map(([x, z]) => f.at(x, height(r, x), z)),
      options,
    );
  }
  if (r !== holes.run) {
    tile(poly);
    return;
  }
  const [a, b] = holes.inset;
  tile(strip(poly, r.a, a));
  tile(strip(poly, b, r.b));
  const centre = strip(poly, a, b);
  let last = -f.length;
  for (const [i, cut] of holes.cuts.entries()) {
    tile(strip(centre, last, cut[0], 1));
    cowl(f, r, holes.inset, cut, i);
    last = cut[1];
  }
  tile(strip(centre, last, f.length, 1));
}

/** @param f - Fitted roof frame. @param r - Unbroken section of constant slope.
 * @param key - Side address. @param a - First edge station. @param b - Last edge station.
 * @param inner - Face the lining towards the clear interior. Only the exterior
 * carries relief. Daylight follows the shape of each raised gable above the
 * 24 cm continuous collar. Apertures use the same fractions on both skins. */
export function gable(f: RoofFrame, r: Run, key: string, a: Point, b: Point, inner: boolean) {
  const {
    d,
    id,
    base,
    hall: { p },
  } = f;
  const options = { parent: id },
    normal = f.normal(a, b, inner ? -1 : 1);
  const ya = height(r, a[0]),
    yb = height(r, b[0]);
  const left = f.at(a[0], base, a[1]),
    right = f.at(b[0], base, b[1]);
  const ha = f.at(a[0], ya, a[1]),
    hb = f.at(b[0], yb, b[1]);
  // Keep a 15 cm sill and at least 9 cm of stock below the sloping soffit.
  // Wall glazing scales the opening above this sill to 22–72% of the rise.
  const scale = p.skylights && p.glazing ? 0.22 + 0.5 * p.glazing : 0;
  const clear = (y: number) => scale * (y - base - 0.24);
  const x = clear(ya) > tolerance ? clear(ya) : 0,
    z = clear(yb) > tolerance ? clear(yb) : 0;
  if (!x && !z) {
    d.face(key + ".gable", "GableWall", "wall", normal, [left, right, hb, ha], options);
    return;
  }
  const sill = base + 0.15;
  const sa = f.at(a[0], sill, a[1]),
    sb = f.at(b[0], sill, b[1]);
  const ta = f.at(a[0], sill + x, a[1]),
    tb = f.at(b[0], sill + z, b[1]);
  const light = key + "." + r.key.slice(0, r.key.indexOf(".")) + ".light";
  d.face(key + ".gable", "GableWall", "wall", normal, [left, right, sb, sa], options);
  d.face(key + ".gable", "GableWall", "wall", normal, [ta, tb, hb, ha], options);
  // Omit a coincident head and sill at a tooth valley. This leaves a
  // real triangular pane with nonzero winding even for shallow pitches.
  d.face(
    light,
    "GableLight",
    "glass",
    normal,
    [sa, sb, ...(z ? [tb] : []), ...(x ? [ta] : [])],
    options,
  );
  if (inner || d.level === 2) return;
  const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (length < 0.025) return;
  const owner = { parent: light };
  d.beam(light + ".frame", "WindowFrame", f.frame, sa, sb, 0.12, 0.12, owner);
  d.beam(light + ".frame", "WindowFrame", f.frame, ta, tb, 0.12, 0.12, owner);
  // One pressed sash per bay. At full density, allow up to 20 divisions
  // per slope, with nominal 1.5 m centres on an ordinary single hall.
  const bays = Math.min(Math.ceil(20 / p.bodies), Math.ceil(length / (3.5 - 2 * p.mullions)));
  for (let j = 1; j < bays; j++) {
    if (d.level === 1 && j % 2) continue;
    const t = j / bays,
      h = x + (z - x) * t;
    if (h < 0.14) continue;
    const u = a[0] + (b[0] - a[0]) * t,
      v = a[1] + (b[1] - a[1]) * t;
    d.box(
      light + ".frame",
      "WindowFrame",
      f.frame,
      f.at(u, sill + h / 2, v),
      [0.08, h, 0.08],
      owner,
    );
  }
}
