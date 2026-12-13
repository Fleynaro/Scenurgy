import type { Vec3 } from "@scenurgy/contracts";
import type { Panel } from "./stock";
import { Y, unit, minus, tau } from "./stock";
import { signs } from "./plan";

/** @param f - Jig at centre of the bowl, normal points towards the viewer.
 * @param id - Stable lamp occurrence. The lens and the metal bowl are two
 * turned profiles on one spindle. A closed top is visible from stair landings. */
export function sconce(f: Panel, id: string) {
  const { w } = f,
    { lampSize: r, tube } = w.p.c,
    cut = ([20, 12, 6] as const)[w.lod];
  const at = f.move(0, 0, r * 1.36),
    hub = at.o;
  w.record(id, "sconce", hub);
  if (w.recording) w.lights.push(at.at(0, tube / 2));
  const pt = (theta: number, y: number, radius: number) =>
    at.at(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
  // Profile along +Y: narrow heel, flared lip, softly illuminated aperture.
  const section = (name: string, lo: number, hi: number, b: number, t: number, lens = false) => {
    for (let i = 0; i < cut; i++) {
      const a = (tau * i) / cut,
        q = (tau * (i + 1)) / cut;
      const u = pt(a, lo, b),
        v = pt(q, lo, b),
        s = pt(a, hi, t),
        p = pt(q, hi, t);
      const part = id + "." + name,
        role = lens ? "diffuser" : "bowl",
        paint = lens ? "lamp" : "bronze";
      w.patch(part, role, paint, minus(u, at.at(0, lo)), u, v, p, s);
      w.patch(part, role, paint, Y, s, p, at.at(0, hi));
      if (w.lod === 0) w.patch(part, role, paint, unit(Y, -1), v, u, at.at(0, lo));
    }
  };
  section("cup", -r * 1.25, 0, r * 0.34, r);
  section("lens", 0, tube, r * 0.68, r * 0.8, true);
  if (!w.lod) section("lip", -r * 0.12, 0.012, r * 1.02, r * 1.02);
  // The wall-mounted shoe is triangular, rising to meet the heel.
  const foot = f.move(0, -r * 1.22);
  for (const s of signs) {
    const n = unit(f.u, s);
    w.patch(
      id + ".shoe",
      "bracket",
      "shade",
      n,
      foot.at(s * r * 0.28, -r * 1.6),
      foot.at(s * r * 0.28, 0),
      foot.at(s * r * 0.28, 0, r * 1.65),
    );
  }
  w.patch(
    id + ".shoe",
    "bracket",
    "shade",
    f.n,
    foot.at(-r * 0.28, -r * 1.6),
    foot.at(r * 0.28, -r * 1.6),
    foot.at(r * 0.28, 0, r * 1.65),
    foot.at(-r * 0.28, 0, r * 1.65),
  );
  foot.rect(id + ".cap", "bracket", "bronze", -r * 0.34, r * 0.34, -0.01, 0.025, r * 1.65, 0);
}

/** @param f - Local centre, +V up. @param r - Inscribed radius.
 * @param id - Individual panel relief. The negative space between
 * nested diamonds and opposed chevrons is actual wall, not a decal. */
export function relief(f: Panel, id: string, r: number) {
  const { w } = f;
  if (!r || w.lod === 2) return;
  w.record(id, "medallion", f.o);
  f.ring(id + ".outer", "crest", "bronze", r, r * 0.92, 0.02);
  if (!w.lod) f.ring(id + ".inner", "crest", "edge", r * 0.88, r * 0.86, 0.021);
  for (const s of signs) {
    const a = f.at(0, s * r * 1.15, 0.023),
      b = f.at(s * r * 1.07, 0, 0.023);
    w.patch(
      id + ".ray" + String(s),
      "crest",
      "bronze",
      f.n,
      a,
      b,
      f.at(s * r * 0.93, 0, 0.023),
      f.at(0, s * r, 0.023),
    );
    f.rect(
      id + ".bar" + String(s),
      "crest",
      "bronze",
      s < 0 ? -0.58 * r : 0,
      s < 0 ? 0 : 0.58 * r,
      s * 0.21 * r - 0.06 * r,
      s * 0.21 * r + 0.06 * r,
      0.026,
    );
  }
  f.rect(id + ".staff", "crest", "bronze", -r * 0.07, r * 0.07, -r * 0.65, r * 0.65, 0.032);
}

/** @param f - Pier axis at wall/floor. @param id - Its physical address.
 * A fluted pier is one sampled surface, not a pile of coplanar strips.
 * Caps and plinths own separate slots so a hit above the shaft is specific. */
export function pier(f: Panel, id: string, r = f.w.p.c.pillar) {
  const { w } = f,
    { height: h, pedestal: b, flutes, reveal, crown } = w.p.c;
  const half = r * 1.27,
    depth = r * 1.82,
    top = h - 0.36;
  // Two splayed curb stones at floor level enclose a slender niche.
  w.record(id, "pier", f.o);
  f.rect(id + ".foot", "plinth", "edge", -half, half, 0, 0.12, depth, 0, true);
  f.rect(
    id + ".base",
    "plinth",
    reveal ? "shaft" : "edge",
    -half * 0.9,
    half * 0.9,
    0.12,
    b,
    depth * 0.9,
    0,
    true,
  );
  if (w.lod < 2) {
    f.rect(id + ".mould", "band", "edge", -half * 0.98, half * 0.98, b - 0.075, b, depth * 0.95, 0);
    if (!reveal) {
      f.rect(
        id + ".tablet",
        "inset",
        "bronze",
        -half * 0.76,
        half * 0.76,
        0.2,
        b - 0.09,
        depth * 0.9 + 0.005,
      );
      f.rect(
        id + ".field",
        "panel",
        "edge",
        -half * 0.65,
        half * 0.65,
        0.22,
        b - 0.11,
        depth * 0.9 + 0.01,
      );
    }
  }
  const ns = w.lod === 0 ? Math.max(20, flutes * 4) : w.lod === 1 ? 12 : 7;
  const span = (j: number, y: number): Vec3 => {
    const t = (Math.PI * j) / ns;
    // Keep the back edge on the wall. The same crest diameter is retained
    // as the camera recedes; only the small grooves vanish.
    const d = w.lod || !flutes ? 1 : 0.92 + 0.08 * Math.cos(2 * flutes * t);
    return f.at(r * d * Math.cos(t), y, r * (0.32 + 1.24 * d * Math.sin(t)));
  };
  for (let j = 0; j < ns; j++) {
    const a = span(j, b),
      q = span(j + 1, b),
      d = span(j, top),
      c = span(j + 1, top);
    const n = minus(a, f.at(0, b, 0.32 * r));
    const inset = flutes && w.lod === 0 && Math.cos((2 * flutes * Math.PI * (j + 0.5)) / ns) < 0;
    w.patch(
      inset ? id + ".flute" + String(Math.floor((flutes * j) / ns)) : id + ".shaft",
      inset ? "flute" : "shaft",
      inset ? "shade" : "shaft",
      n,
      a,
      q,
      c,
      d,
    );
  }
  // Same rectangular touch envelope even when the grooves simplify.
  // This envelope is deliberately conservative at the rounded corners.
  const a = f.at(-r, b, r * 1.56),
    q = f.at(r, b, r * 1.56),
    c = f.at(r, top, r * 1.56),
    d = f.at(-r, top, r * 1.56);
  w.solid(f.n, a, q, c, d);
  for (const sign of signs) {
    const s = sign < 0 ? a : q,
      t = sign < 0 ? d : c;
    w.solid(unit(f.u, sign), s, t, f.at(sign * r, top), f.at(sign * r, b));
    w.patch(
      id + ".shaft",
      "shaft",
      "shaft",
      unit(f.u, sign),
      f.at(sign * r, b),
      f.at(sign * r, b, r * 0.32),
      f.at(sign * r, top, r * 0.32),
      f.at(sign * r, top),
    );
  }
  f.rect(id + ".capital", "pierCap", "edge", -half, half, top, h, depth, 0, true);
  if (reveal) {
    const width = half * 0.58,
      head = b + reveal * 0.66;
    const g = f.move(0, head, depth + 0.03);
    for (const [tag, paint, s, z] of [
      ["outer", "edge", 1, 0],
      ["inner", "shade", 0.65, 0.012],
    ] as const) {
      const r = width * s;
      g.rect(
        id + "." + tag,
        "niche",
        paint,
        -r,
        r,
        -head + 0.12,
        0,
        z,
        tag === "outer" ? -0.19 : undefined,
        tag === "outer",
      );
      g.ring(id + "." + tag, "niche", paint, r, 0, z, 0, Math.PI);
    }
  }
  if (!crown) return;
  // Triangular gussets return from the wall towards the central ceiling.
  const reach = Math.max(depth, 0.96 * crown),
    drop = 0.22 + crown * 0.78;
  for (const s of signs) {
    const a = f.at(half * s, h, 0),
      b = f.at(half * s, h, reach),
      d = f.at(half * s, h - drop, 0);
    w.patch(id + ".brace", "brace", "bronze", unit(f.u, s), a, b, d);
    if (!w.lod)
      w.patch(
        id + ".inset",
        "inset",
        "edge",
        unit(f.u, s),
        f.at(half * s + 0.005 * s, h - drop * 0.09, reach * 0.1),
        f.at(half * s + 0.005 * s, h - drop * 0.09, reach * 0.79),
        f.at(half * s + 0.005 * s, h - drop * 0.8, reach * 0.1),
      );
  }
  w.patch(
    id + ".brace",
    "brace",
    "edge",
    unit(Y, -1),
    f.at(-half, h - drop),
    f.at(half, h - drop),
    f.at(half, h, reach),
    f.at(-half, h, reach),
  );
}
