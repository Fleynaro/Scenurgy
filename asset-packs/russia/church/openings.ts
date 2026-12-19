import { bookGate } from "@scenurgy/buildings-pack/architecture";
import { arch, medallion, type Bay, type Site } from "./stonework";

/** @param e - Sill centre. @param w - Clear width. @param h - Overall glazed
 * height. A separate semicircular transom keeps the shader's rectangular
 * pane chart out of the stonework. Cracked openings retain their iron grille. */
export function lancet(
  s: Site,
  e: Bay,
  parent: string,
  id: string,
  w: number,
  h: number,
  small = false,
) {
  const { d, p, q } = s,
    r = w / 2,
    cap = Math.min(r * (1 + p.ogive * 0.65), h * 0.39),
    stem = h - cap,
    t = Math.min(w * 0.105, 0.21),
    m = Math.min(t * 0.38, 0.044),
    head = e.offset(0, stem),
    missing = d.random(id + ".broken") < p.broken;
  d.group(id, "Window", e.origin, parent);
  const face = missing ? "worn" : "glass",
    type = missing ? "EmptyReveal" : "WindowPane";
  if(p.interior){
    if(!missing)e.box(id,id+".pane",type,face,0,stem/2,.016,w,stem,.045,true);
  }else if (q >= 2) e.box(id, id + ".pane", type, face, 0, stem / 2, 0.016, w, stem, 0.045);
  else e.face(id, id + ".pane", type, face, 0, stem / 2, 0.037, w, stem);
  medallion(
    s,
    head,
    id,
    id + ".fan",
    missing ? "EmptyReveal" : "Fanlight",
    missing ? "worn" : "tile",
    r,
    cap,
    0.038,
    p.ogive,
  );
  if (q === 0) return;
  const trim = id + ".trim",
    role = small ? "light" : "stone";
  for (const sign of [-1, 1])
    e.box(id, trim, "RevealTrim", role, sign * (r + t / 2), stem / 2, 0.05, t, stem, 0.11);
  arch(s, head, id, trim, "RevealTrim", role, r, cap, 0.104, t, p.ogive, q >= 3 ? 0.11 : 0);
  e.box(id, id + ".sill", "WindowSill", "light", 0, -t / 2, 0.063, w + 2.6 * t, t, 0.14);
  if (q < 2) return;
  const frame = id + ".bars",
    bars = small ? Math.min(p.mullions, 1) : p.mullions;
  for (let i = 1; i <= bars; i++) {
    const x = -r + (w * i) / (bars + 1),
      u = Math.abs(x / r),
      len = stem + cap * Math.sqrt(1 - u * u) * (1 - p.ogive * u * 0.54);
    e.box(id, frame, "WindowFrame", "trim", x, len / 2, 0.061, m, len, 0.052);
  }
  if (q >= 3) {
    const n = small ? Math.min(p.grille, 2) : p.grille;
    for (let i = 1; i <= n; i++)
      e.box(id, frame, "WindowFrame", "trim", 0, (i * stem) / n, 0.067, w, m, 0.042);
  }
  if (q >= 4 && !small) {
    // The upper fillet, fanlight and key are actual relief, not painted highlights.
    arch(
      s,
      head,
      id,
      id + ".rim",
      "Moulding",
      "light",
      r + t,
      cap + t,
      0.129,
      t * 0.36,
      p.ogive,
      0.134,
    );
    e.box(id, id + ".key", "Keystone", "light", 0, h + t * 0.64, 0.11, t * 1.75, t * 1.8, 0.23);
    if (q >= 5)
      for (let i = 1; i <= 5; i++) {
        const a = (i * Math.PI) / 6,
          point = head.at(
            r * Math.cos(a),
            cap * Math.sin(a) * (1 - 0.54 * p.ogive * Math.abs(Math.cos(a))),
            0.068,
          );
        d.beam(
          id + ".fanbar",
          "FanlightBar",
          "trim",
          head.at(0, 0, 0.068),
          point,
          m * 0.64,
          0.033,
          { parent: id },
        );
      }
  }
}
/** @param e - Centre on the upper wall. A rose uses its own dark transom
 * glass, not an apartment room projected on a circular sheet. */
export function rose(s: Site, e: Bay, parent: string, id: string, r: number) {
  const { q, d } = s,
    t = 0.17 * r;
  d.group(id, "RoseWindow", e.origin, parent);
  medallion(s, e, id, id + ".glass", "Oculus", "tile", r, r, 0.036, 0, true);
  arch(s, e, id, id + ".rim", "RevealTrim", "light", r, r, 0.124, t, 0, q >= 2 ? 0.13 : 0, true);
  if (q >= 2) {
    const n = q >= 4 ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI) / n,
        x = r * Math.cos(a),
        y = r * Math.sin(a);
      d.beam(
        id + ".tracery",
        "WindowFrame",
        "light",
        e.at(-x, -y, 0.072),
        e.at(x, y, 0.072),
        r * 0.05,
        r * 0.042,
        { parent: id },
      );
    }
    if (q >= 3)
      arch(
        s,
        e,
        id,
        id + ".tracery",
        "WindowFrame",
        "light",
        r * 0.53,
        r * 0.53,
        0.103,
        r * 0.048,
        0,
        0,
        true,
      );
  }
}
/** @param e - Threshold. Door motion is a local paired hinge. The stone
 * backing is present only on a closed exterior. @returns The clear rectangle.
 * @param span - Available portal bay. @param rise - Clear wall height. */
export function portal(s: Site, e: Bay, parent: string, id: string, span: number, rise: number) {
  const { d, p, q } = s,
    w = Math.max(p.interior?1.06:0,Math.min(p.doorWidth, span * 0.56, rise * 0.52)),
    h = Math.max(p.interior?2.02:0,Math.min(p.doorHeight, rise * 0.49)),
    r = w / 2,
    t = Math.min((span * 0.19) / p.courses, r * 0.28),
    head = e.offset(0, h);
  d.group(id, "Entrance", e.origin, parent);
  if(!p.interior)e.box(id, id + ".recess", "Vestibule", "worn", 0, h / 2, 0.02, w, h, 0.056);
  medallion(s, head, id, id + ".fan", "Fanlight", "tile", r, r * 1.12, 0.083, p.ogive);
  const leaves = p.interior && !d.interactive ? [] : ([-1, 1] as const).map((sign) => {
    const from = d.shapes.length,
      leaf = id + (sign === 1 ? ".right" : ".left"),
      x = (sign * w) / 4,
      pivot = e.at(sign * r, 0, 0.1);
    e.box(id, leaf, "EntranceDoor", "dark", x, h / 2, 0.107, w * 0.49, h, 0.093);
    if (q >= 2) {
      const n = q >= 4 ? 4 : 2;
      for (let i = 0; i < n; i++)
        e.box(
          id,
          leaf + ".panel",
          "DoorPanel",
          "wood",
          x,
          ((i + 0.5) * h) / n,
          0.162,
          w * 0.38,
          (h * 0.78) / n,
          0.033,
        );
      e.box(
        id,
        leaf + ".handle",
        "DoorHandle",
        "metal",
        sign * w * 0.064,
        Math.min(h * 0.5, 1.12),
        0.195,
        0.038,
        0.31,
        0.089,
      );
      if (q === 5)
        for (const f of [0.15, 0.5, 0.85])
          e.box(
            id,
            leaf + ".hinge",
            "Hinge",
            "rail",
            sign * w * 0.39,
            h * f,
            0.185,
            w * 0.207,
            0.054,
            0.027,
          );
    }
    return {
      from,
      pivot,
      radians: sign * (p.interior?Math.PI/2:1.45),
      parts: new Set(d.shapes.slice(from).map((a) => a.id)),
    };
  });
  bookGate(d, [id], "Open " + parent + " doors", p.interior?1:0, leaves);
  const n = q > 0 ? p.courses : 1;
  for (let i = 0; i < n; i++) {
    const b = id + ".order" + String(i),
      z = 0.2 + i * t * 0.44,
      rad = r + t * i,
      role = i % 2 ? "stone" : "light";
    arch(
      s,
      head,
      id,
      b,
      "DoorLintel",
      role,
      rad,
      r * 1.12 + t * i,
      z,
      t,
      p.ogive,
      q ? z + 0.01 : 0,
    );
    for (const sign of [-1, 1])
      e.box(id, b + ".jamb", "DoorJamb", role, sign * (rad + t / 2), h / 2, z / 2, t, h, z);
  }
  if (q >= 3)
    for (const sign of [-1, 1]) {
      e.box(
        id,
        id + ".cap",
        "Capital",
        "light",
        sign * (r + (t * n) / 2),
        h,
        0.17,
        n * t + 0.084,
        0.21,
        0.37,
      );
    }
  return {x:0,y:0,w,h};
}
/** @param e - Ground centreline on facade. @param w - Clear width of flight.
 * @param rise - Vertical access rise. @param run - Landing depth. */
export function steps(
  { d, p, q }: Site,
  e: Bay,
  parent: string,
  id: string,
  w: number,
  rise: number,
  run: number,
) {
  const count = Math.ceil(rise / p.step),
    t = rise / count,
    going = 0.33;
  e.box(parent, id + ".landing", "StairLanding", "floor", 0, rise / 2, run / 2, w, rise, run, true);
  for (let i = 0; i < count; i++) {
    const h = rise - i * t;
    e.box(
      parent,
      id + ".tread" + String(i),
      "StairTread",
      "floor",
      0,
      h / 2,
      run + (i + 0.5) * going,
      w,
      h,
      going,
      true,
    );
  }
  if (q && rise >= 0.55)
    for (const sign of [-1, 1]) {
      const x = sign * w * 0.5;
      d.beam(
        id + ".rail",
        "Handrail",
        "rail",
        e.at(x, rise + 0.84, run),
        e.at(x, 0.84, run + count * going),
        0.07,
        0.07,
        { parent },
      );
      const intervals = q >= 3 ? Math.ceil(count / 2) : 1;
      for (let i = 0; i <= intervals; i++) {
        const f = i / intervals;
        e.box(
          parent,
          id + ".post",
          "Baluster",
          "rail",
          x,
          rise * (1 - f) + 0.42,
          run + f * going * count,
          0.06,
          0.84,
          0.06,
        );
      }
    }
}
