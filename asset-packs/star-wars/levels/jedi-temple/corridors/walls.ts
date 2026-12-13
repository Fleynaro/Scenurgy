import { aperture, signs, type Bay, type Side } from "./plan";
import type { Mason } from "./stock";
import { Panel, X, Y, Z, unit } from "./stock";
import { pier, relief, sconce } from "./fittings";

/** @param f - Wall midpoint, measured from the landing surface.
 * @param id - Assembly address. @param span - Overall enclosing wall width.
 * @param sealed - Only a real closed pair of leaves receives collision
 * across the doorway. The jamb returns open at exactly the socket plane. */
export function gate(f: Panel, id: string, span: number, sealed: boolean) {
  const { w } = f,
    { width, height } = aperture,
    r = width / 2;
  w.record(id, "door", f.o);
  for (const s of signs) {
    const key = id + (s < 0 ? ".left" : ".right");
    f.rect(
      key + ".wall",
      "wall",
      "wall",
      s < 0 ? -span / 2 : r,
      s < 0 ? -r : span / 2,
      0,
      w.p.c.height,
      0,
      undefined,
      true,
    );
    f.rect(
      key + ".post",
      "jamb",
      "edge",
      s < 0 ? -r - 0.17 : r,
      s < 0 ? -r : r + 0.17,
      0,
      height,
      0.17,
      0,
      true,
    );
    if (w.lod !== 2)
      f.rect(
        key + ".bead",
        "band",
        "bronze",
        s < 0 ? -r - 0.08 : r + 0.04,
        s < 0 ? -r - 0.04 : r + 0.08,
        0,
        height,
        0.18,
      );
    if (!sealed) continue;
    const leaf = f.move((s * r) / 2, 0);
    leaf.rect(key + ".leaf", "leaf", "shaft", -r / 2, r / 2, 0, height, 0.025, undefined, true);
    leaf.rect(
      key + ".inlay",
      "panel",
      "shade",
      -r * 0.405,
      r * 0.405,
      0.15,
      height - 0.15,
      0.038,
      0.025,
    );
    leaf.rect(
      key + ".centre",
      "inset",
      "shaft",
      -r * 0.355,
      r * 0.355,
      0.22,
      height - 0.22,
      0.047,
      0.038,
    );
    leaf
      .move(-s * r * 0.395, height / 2)
      .ring(
        key + ".handle",
        "handle",
        "bronze",
        0.36,
        0.29,
        0.064,
        s < 0 ? Math.PI / 2 : -Math.PI / 2,
        Math.PI,
      );
  }
  f.rect(id + ".header", "wall", "wall", -r, r, height, w.p.c.height, 0, undefined, true);
  f.rect(
    id + ".lintel",
    "lintel",
    "edge",
    -r - 0.17,
    r + 0.17,
    height,
    height + 0.17,
    0.17,
    0,
    true,
  );
  if (w.lod !== 2)
    f.rect(id + ".band", "band", "bronze", -r - 0.08, r + 0.08, height + 0.04, height + 0.08, 0.18);
}

/** @param f - Bay centred on its window. @param id - Occurrence address.
 * There is no backing wall behind a pane. At each angular interval,
 * partition the cap into a glazed fan, reveal, trim and opaque spandrel.
 * The pair of spring lines use the same sampled X as the rectangular web. */
function windowBay(f: Panel, id: string) {
  const { w } = f,
    { pitch, height: h, window, spring } = w.p.c;
  const r = (window * pitch) / 2,
    a = pitch / 2;
  const b = Math.min(0.115, 0.4 * r),
    ry = Math.min((h - 1.1) / 2, r) * spring;
  const sill = 0.31 + ry,
    top = h - 0.37 - ry;
  const n = ([20, 12, 6] as const)[w.lod];
  w.record(id, "window", f.o);
  const pane = id + ".pane",
    trim = id + ".trim",
    panel = id + ".wall";
  // The glazed wall is physically sealed; collision has no dependency
  // on arc segment count, tessellation or glass transmission.
  w.solid(f.n, f.at(-a, 0), f.at(a, 0), f.at(a, h), f.at(-a, h));
  f.rect(pane, "pane", "glass", -r, r, sill, top);
  for (const s of signs) {
    const key = id + (s < 0 ? ".base" : ".cap");
    const springLine = s < 0 ? sill : top,
      edge = s < 0 ? 0 : h;
    const x0 = s < 0 ? -a : r + b,
      x1 = s < 0 ? -r - b : a;
    // Keep the existing joint locations around the mounting row. Moving
    // a fitting moves joints, but not the stone grain in local metres.
    const levels = [0, w.p.c.lampHeight - 0.65, w.p.c.lampHeight, w.p.c.lampHeight + 0.72, h];
    let prev = 0;
    for (const y of levels.slice(1)) {
      f.rect(panel, "wall", "wall", x0, x1, prev, y);
      prev = y;
    }
    f.rect(trim, "frame", "edge", s < 0 ? -r - b : r, s < 0 ? -r : r + b, sill, top, 0.08, 0);
    for (let j = 0; j < n; j++) {
      const t = (Math.PI * j) / n,
        u = (Math.PI * (j + 1)) / n;
      const pt = (theta: number, pad: number, d: number) =>
        f.at((r + pad) * Math.cos(theta), springLine + s * (ry + pad) * Math.sin(theta), d);
      const p = pt(t, 0, 0),
        q = pt(u, 0, 0),
        v = pt(t, 0, 0.08),
        z = pt(u, 0, 0.08);
      const g = pt(t, b, 0.08),
        k = pt(u, b, 0.08),
        l = pt(t, b, 0),
        m = pt(u, b, 0);
      w.patch(pane, "pane", "glass", f.n, p, q, f.at(0, springLine));
      w.patch(key, "arch", "edge", f.n, v, z, k, g);
      w.patch(key, "arch", "shade", unit(Y, -s), v, z, q, p);
      w.patch(key, "arch", "edge", unit(Y, s), g, k, m, l);
      w.patch(
        panel,
        "wall",
        "wall",
        f.n,
        l,
        m,
        f.at((r + b) * Math.cos(u), edge),
        f.at((r + b) * Math.cos(t), edge),
      );
    }
  }
  if (w.lod !== 2) {
    f.rect(id + ".crown", "keystone", "edge", -b * 1.6, b * 1.6, h - 0.28, h - 0.09, 0.13, 0);
    f.rect(id + ".sill", "sill", "edge", -r * 0.62, r * 0.62, 0.08, 0.285, 0.13, 0);
  }
}

/** @param f - Bay wall. @param id - Stable section prefix. The wall is
 * one invariant contact rectangle with a finer visual masonry grid.
 * Do not turn joint paint or bronze badges into colliders. */
function masonry(f: Panel, id: string, pitch = f.w.p.c.pitch) {
  const { w } = f,
    { height: h, plaque, girths, lampHeight } = w.p.c,
    a = pitch / 2;
  w.solid(f.n, f.at(-a, 0), f.at(a, 0), f.at(a, h), f.at(-a, h));
  const columns = ([12, 6, 2] as const)[w.lod];
  const rows =
    w.lod === 2
      ? [0, lampHeight, h]
      : [
          0,
          0.46 * lampHeight,
          lampHeight - 0.48,
          lampHeight,
          lampHeight + 0.37,
          lampHeight + 0.84,
          h,
        ];
  let y = 0;
  for (const t of rows.slice(1)) {
    for (let j = 0; j < columns; j++)
      f.rect(
        id + ".stone",
        "wall",
        "wall",
        -a + (pitch * j) / columns,
        -a + (pitch * (j + 1)) / columns,
        y,
        t,
      );
    y = t;
  }
  f.rect(id + ".base", "plinth", "slab", -a, a, 0, 0.38, 0.085, 0, true);
  if (w.lod !== 2) f.rect(id + ".toe", "band", "edge", -a, a, 0.35, 0.395, 0.094, 0.085);
  if (plaque) relief(f.move(0, h * 0.737), id + ".relief", plaque / 2);
  for (let i = 0; i < girths; i++) {
    const y = h * (0.58 + (0.32 * (i + 1)) / (girths + 1));
    f.rect(
      id + ".rule" + String(i + 1),
      "frieze",
      i % 2 ? "bronze" : "edge",
      -a,
      a,
      y - 0.023,
      y + 0.023,
      0.013,
    );
  }
}

/** @param f - Termination centred over the actual upper datum. A solid
 * infill is a wall instead of a pair of leaves (and overrides endDoor).
 * Wide walls leave room for two independent piers and a pair of plaques. */
export function termination(f: Panel) {
  const { c } = f.w.p;
  if (c.blindEnd) {
    f.w.record("exit", "side", f.o);
    masonry(f, "exit", c.width);
    sconce(f.move(0, c.lampHeight), "exit.light");
    return;
  }
  gate(f, "exit", c.width, c.endDoor);
  if (c.width < 8.4) return;
  for (const s of signs) {
    const name = "exit." + (s < 0 ? "west" : "east");
    const x = s * c.width * 0.22;
    pier(f.move(x, 0), name + ".pier");
    sconce(f.move(x, c.lampHeight, c.pillar * 1.49), name + ".light");
    if (c.plaque)
      relief(f.move(s * c.width * 0.352, c.height * 0.54), name + ".seal", c.plaque / 2);
  }
}

/** @param w - Local output. @param bay - Complete horizontal landing.
 * @param side - Signed X side. A branch replaces an infill panel; it is
 * never cut through a previously built wall, window or light fixture. */
export function wallBay(w: Mason, bay: Bay, side: Side) {
  const { c, half } = w.p,
    id = bay.id + (side < 0 ? ".west" : ".east");
  const f = new Panel(w, [side * half, bay.y, bay.start + c.pitch / 2], Z, Y, unit(X, -side));
  const branch = !bay.index && (side < 0 ? c.left : c.right);
  const closed = c.sideDoor && bay.index === c.bays - 1 && side === -1;
  // Inset piers at each free edge must fit behind the gate trim or
  // alongside the arch. Reserve 17 cm for the jamb plus 4 cm of reveal.
  const glazed = !!c.window && !(bay.index === c.bays - 1 && c.steps) && !branch && !closed;
  const margin =
    branch || closed
      ? (c.pitch - aperture.width) / 2 - 0.21
      : glazed
        ? ((1 - c.window) * c.pitch) / 2 - 0.155
        : c.pitch / 2;
  const inside = Math.min(c.pillar, margin / (2 * 1.27));
  const inset = inside * 1.27 + 0.02;
  const start = !bay.index || !!w.p.bays[bay.index - 1]?.steps;
  const end = !!bay.steps || bay.index === c.bays - 1;
  w.record(id, "side", f.o);
  if (branch || closed) gate(f, id + ".gate", c.pitch, closed);
  else {
    if (glazed) windowBay(f, id + ".window");
    else masonry(f, id);
    if (c.paired || glazed) {
      const spread = c.pitch * (glazed ? (1 + c.window) / 4 : 0.27);
      for (const s of signs) {
        // If an end pier occupies the lamp seat, mount the sconce on
        // its face, not inside its shaft. Repeat once per actual lamp.
        const overlap = (s < 0 ? start : end) && spread + c.lampSize > c.pitch / 2 - 2 * inset;
        const seat = overlap
          ? f.move(s * (c.pitch / 2 - inset), c.lampHeight, 1.49 * inside)
          : f.move(s * spread, c.lampHeight);
        sconce(seat, id + (s < 0 ? ".a" : ".b"));
      }
    } else sconce(f.move(0, c.lampHeight), id + ".light");
  }
  // Keep a full return at grade changes. At a flat seam one pier is
  // shared by both bays; the next bay must not place a second one over it.
  if (start) pier(f.move(-c.pitch / 2 + inset, 0), id + ".start", inside);
  pier(f.move(c.pitch / 2 - (end ? inset : 0), 0), id + ".end", end ? inside : c.pillar);
}
