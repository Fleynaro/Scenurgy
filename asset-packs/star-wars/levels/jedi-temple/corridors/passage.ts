import type { Mason } from "./stock";
import { Panel, X, Y, Z, unit } from "./stock";
import { signs, type Bay } from "./plan";
import { gate, termination, wallBay } from "./walls";

/** @param f - Rectangular top of one tread, landing or vertical riser.
 * @param id - Physical owner. @param depth - Extent along V.
 * @param role - Contact surface kind. The inlaid carpet REPLACES the
 * centre of the base floor. Sharing the exact Y plane prevents a lip at
 * all sockets, even for mismatched side-wall and runner materials. */
function paving(f: Panel, id: string, depth: number, role: "landing" | "riser" | "tread") {
  const { w } = f,
    { c, half } = w.p;
  // Reserve a hand's breadth of coplanar stock at an axial seam.
  const keep = role === "landing" ? 0.09 : 0;
  const runner = half * c.carpet * (role === "landing" || c.carpetStairs ? 1 : 0);
  w.record(id, role, f.o);
  w.solid(f.n, f.at(-half, 0), f.at(half, 0), f.at(half, depth), f.at(-half, depth));
  // Only broad horizontal paving needs a light-sampling lattice. It
  // replaces quads rather than layering shells. The collision plane above
  // stays untouched; no per-cell bodies are manufactured for lighting.
  const finish = (a: number, b: number, carpet = false) => {
    const pitch =
      role === "landing" && c.wash ? ([0.67, 1.55, Infinity] as const)[w.lod] : Infinity;
    const n = Math.max(1, Math.ceil((b - a) / pitch)),
      m = Math.max(1, Math.ceil(depth / pitch));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        f.rect(
          carpet ? id + ".runner" : id,
          carpet ? "carpet" : role,
          carpet ? "carpet" : role === "riser" ? "slab" : "floor",
          a + ((b - a) * i) / n,
          a + ((b - a) * (i + 1)) / n,
          (depth * j) / m,
          (depth * (j + 1)) / m,
        );
      }
  };
  if (runner) {
    finish(-runner, runner, true);
    for (const s of signs) {
      finish(s < 0 ? -half : runner, s < 0 ? -runner : half);
      if (!w.lod)
        f.rect(
          id + ".piping" + String(s),
          "braid",
          "braid",
          s * runner - runner * 0.012,
          s * runner + runner * 0.012,
          keep,
          depth - keep,
          0.003,
        );
    }
  } else finish(-half, half);
  if (role === "tread" && w.lod < 2)
    f.rect(id + ".lip", "nosing", "edge", -half, half, 0, 0.018, 0.004);
  if (role !== "landing" || w.lod === 2) return;
  for (const s of signs) {
    const name = id + (s < 0 ? ".left" : ".right");
    if (c.roundel) {
      const r = Math.min((half - runner) * 0.4, c.pitch * 0.35) * c.roundel;
      const ornament = f.move((s * (half + runner)) / 2, depth / 2);
      ornament.ring(name + ".roundel", "medallion", "slab", r, r * 0.59, 0.003);
      if (!w.lod) ornament.ring(name + ".heart", "medallion", "edge", r * 0.55, r * 0.52, 0.003);
    }
    if (c.band && runner) {
      const x = s * runner * 0.59,
        r = 0.072 * c.band * runner;
      f.rect(
        name + ".line",
        "braid",
        "braid",
        x - r * 0.08,
        x + r * 0.08,
        keep,
        depth - keep,
        0.004,
      );
      f.rect(name + ".seal", "braid", "braid", x - r, x + r, depth * 0.29, depth * 0.71, 0.005);
      for (const k of signs)
        f.move(x, depth * (k === 1 ? 0.71 : 0.29)).ring(
          name + ".seal",
          "braid",
          "braid",
          r * 0.74,
          0,
          0.005,
          k === 1 ? 0 : Math.PI,
          Math.PI,
        );
    }
  }
  if (!w.lod && f.o[2] > 0) f.rect(id + ".joint", "band", "slab", -half, half, 0, 0.014, 0.002);
}

/** @param w - Module writer. @param bay - Adjacent elevations. Structural
 * grade is always discrete, including collision and far detail. The two
 * sloping stringers stand OUTSIDE the clear central pedestrian channel. */
function stair(w: Mason, bay: Bay) {
  const { c, half } = w.p,
    { end: a, nextZ: b, y: y0, nextY: y1 } = bay,
    h = c.height,
    id = bay.id + ".flight";
  w.record(id, "flight", [0, y0, a]);
  for (let j = 0; j < bay.steps; j++) {
    const z = a + j * c.tread,
      y = y0 + j * c.riser;
    const name = id + ".step" + String(j + 1);
    paving(new Panel(w, [0, y, z], X, Y, unit(Z, -1)), name + ".face", c.riser, "riser");
    paving(new Panel(w, [0, y + c.riser, z], X, Z, Y), name, c.tread, "tread");
  }
  // Continuous, pitched soffit; both cross sections finish at exactly
  // the flat ceiling heights of the adjacent landings.
  w.patch(
    id + ".roof",
    "vault",
    "wall",
    unit(Y, -1),
    [-half, y0 + h, a],
    [half, y0 + h, a],
    [half, y1 + h, b],
    [-half, y1 + h, b],
    true,
  );
  for (const s of signs) {
    const side = id + (s < 0 ? ".west" : ".east"),
      n = unit(X, -s),
      x = half * s;
    w.patch(side, "wall", "wall", n, [x, y0, a], [x, y0 + h, a], [x, y1 + h, b], [x, y1, b], true);
    if (!c.rail) continue;
    // Cap at least one riser above the stringer so that its bottom never
    // floats above a tread. Extension is within the stair, not the landing.
    const e = s * (half - 0.38),
      lift = c.rail + c.riser;
    w.patch(
      side + ".parapet",
      "rail",
      "slab",
      n,
      [e, y0, a],
      [e, y1, b],
      [e, y1 + lift, b],
      [e, y0 + lift, a],
      true,
    );
    w.patch(
      side + ".rail",
      "rail",
      "edge",
      Y,
      [e, y0 + lift, a],
      [x, y0 + lift, a],
      [x, y1 + lift, b],
      [e, y1 + lift, b],
      true,
    );
    w.patch(
      side + ".toe",
      "rail",
      "slab",
      unit(Z, -1),
      [x, y0, a],
      [e, y0, a],
      [e, y0 + lift, a],
      [x, y0 + lift, a],
      true,
    );
    w.patch(
      side + ".heel",
      "rail",
      "slab",
      Z,
      [x, y1, b],
      [e, y1, b],
      [e, y1 + lift, b],
      [x, y1 + lift, b],
      true,
    );
  }
}

/** @param w - Per-build mesh target. @param bay - One horizontal run.
 * The structural roof and its invariant contact are distinct from the
 * coffer grid. Re-using one tile chart keeps its texture cost constant. */
function ceiling(w: Mason, bay: Bay) {
  const { c, half } = w.p,
    h = c.height,
    a = c.pitch,
    id = bay.id + ".roof";
  const f = new Panel(w, [0, bay.y + h, bay.start], X, Z, unit(Y, -1));
  w.record(id, "vault", f.o);
  w.solid(f.n, f.at(-half, 0), f.at(half, 0), f.at(half, a), f.at(-half, a));
  const across = w.lod === 2 ? 1 : Math.max(1, c.stars),
    rows = Math.max(1, Math.round((across * a) / c.width));
  for (let j = 0; j < across; j++)
    for (let k = 0; k < rows; k++)
      f.rect(
        id,
        "vault",
        "soffit",
        -half + (c.width * j) / across,
        -half + (c.width * (j + 1)) / across,
        (a * k) / rows,
        (a * (k + 1)) / rows,
      );
  for (const s of signs) {
    const edge = half * 0.78;
    f.rect(
      id + ".edge" + String(s),
      "band",
      "edge",
      s < 0 ? -half : edge,
      s < 0 ? -edge : half,
      0,
      a,
      0.085,
      0,
    );
  }
  const n = w.lod === 2 ? 0 : c.ribs;
  for (let j = 0; j < n; j++) {
    const z = (a * (j + 0.5)) / n;
    f.rect(
      id + ".rib" + String(j + 1),
      "rib",
      "bronze",
      -half * 0.78,
      half * 0.78,
      z - 0.045,
      z + 0.045,
      0.082,
      0,
    );
  }
}

/** @param w - Request-local output. Assembly is strictly per module; no
 * neighbour choice, hard-coded whole-temple route or presentation model. */
export function fabricate(w: Mason) {
  const { c, bays, length, rise } = w.p;
  gate(new Panel(w, [0, 0, 0], X, Y, Z), "entry", c.width, false);
  for (const b of bays) {
    w.record(b.id, "bay", [0, b.y, b.start]);
    paving(new Panel(w, [0, b.y, b.start], X, Z, Y), b.id + ".paving", c.pitch, "landing");
    ceiling(w, b);
    for (const side of signs) wallBay(w, b, side);
    if (b.steps) stair(w, b);
  }
  termination(new Panel(w, [0, rise, length], X, Y, unit(Z, -1)));
}
