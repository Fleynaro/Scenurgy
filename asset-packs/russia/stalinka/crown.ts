import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Stalinka } from "./parameters";
import { head } from "./relief";

/** @param e - Street chart. @param p - Roof settings.
 * @param parent - Elevation. @param id - Repeated attic address.
 * @param u - Axis. @param span - Available bay group. @param y - Roof datum.
 * An attic is solid wall stock with a niche and a double-return hood,
 * not a projection of a habitable room through a blind parapet. */
export function attic(
  e: Elevation,
  p: Stalinka,
  parent: string,
  id: string,
  u: number,
  span: number,
  y: number,
) {
  const h = p.gableHeight;
  if (!h) return;
  const w = Math.min(span - 0.05, p.gableWidth * p.bayWidth),
    t = y + 0.13 + h * 0.61,
    z = 0.075,
    a = w * 0.55;
  e.d.group(id, "AtticPavilion", e.at(u, y), parent);
  e.box(id, id + ".panel", "Parapet", "accent", u, (t + y) / 2, -0.22, a, t - y, 0.58);
  head(e, id + ".arch", id, u, t, z, a - 0.05, 0.39 * h, p.gableRound, 0.175, "accent", 0.59);
  for (const s of [-1, 1]) {
    const side = id + (s < 0 ? ".l" : ".r");
    e.box(
      id,
      side,
      "Parapet",
      "stone",
      u + s * w * 0.385,
      y + h * 0.15,
      -0.18,
      w * 0.23,
      h * 0.3,
      0.48,
    );
    e.box(
      id,
      side + ".post",
      "WallPier",
      "light",
      u + s * a * 0.46,
      (t + y) / 2,
      0.057,
      0.18,
      t - y,
      0.16,
    );
  }
  if (!e.d.level && h > 1) {
    e.box(
      id,
      id + ".niche",
      "AtticVent",
      "rail",
      u,
      y + h * 0.34,
      0.088,
      Math.min(a * 0.39, 1.2),
      h * 0.4,
      0.05,
    );
    for (let k = 0; k < 5; k++)
      e.box(
        id,
        id + ".vents",
        "Louvre",
        "metal",
        u,
        y + h * (0.17 + 0.08 * k),
        0.13,
        Math.min(a * 0.39, 1.2),
        0.043,
        0.068,
      );
  }
}

/** @param e - One exposed frontage. @param p - Horizontal mouldings.
 * @param parent - Elevation. @param u - Centre. @param width - Run.
 * @param y - Roof datum. @param rail - Balustrade on the corner pavilion.
 * The cornice is built out in stepped courses. Dentil pitch is divided into
 * a whole number of equal sections, preventing one orphan tooth at an end. */
export function cornice(
  e: Elevation,
  p: Pick<Stalinka, "cornice" | "dentilPitch" | "attic" | "balustrade">,
  parent: string,
  u: number,
  width: number,
  y: number,
  rail: boolean,
) {
  const id = parent + ".eaves",
    t = p.cornice;
  e.box(parent, id, "Cornice", "stone", u, y - 0.08, t * 0.46, width + 0.04, 0.24, t * 1.01);
  if (e.d.level < 2) {
    e.box(
      parent,
      id + ".lip",
      "Coping",
      "metal",
      u,
      y + 0.062,
      t * 0.5,
      width + 0.068,
      0.055,
      t * 1.11,
    );
    e.box(parent, id + ".band", "Frieze", "light", u, y - 0.256, t * 0.16, width, 0.16, t * 0.42);
  }
  if (!e.d.level && p.dentilPitch > 0) {
    const n = Math.max(1, Math.floor(width / Math.max(0.18, p.dentilPitch)));
    for (let i = 0; i < n; i++)
      e.box(
        parent,
        id + ".tooth" + String(i),
        "Dentil",
        "light",
        u + width * ((i + 0.5) / n - 0.5),
        y - 0.29,
        t * 0.5,
        (0.43 * width) / n,
        0.19,
        t * 0.39,
      );
  }
  e.box(
    parent,
    id + ".attic",
    "Parapet",
    "accent",
    u,
    y + p.attic / 2,
    -0.12,
    width,
    p.attic,
    0.27,
  );
  const h = rail ? p.balustrade : 0,
    base = y + p.attic;
  e.box(parent, id + ".rail", "Coping", "stone", u, base + h, 0.01, width, 0.115, 0.36);
  if (h) {
    const n = Math.max(1, Math.round(width / 2.18));
    for (let k = 0; k <= n; k++) {
      const x = u + (width - 0.23) * (k / n - 0.5);
      e.box(
        parent,
        id + ".post" + String(k),
        "CornerPost",
        "stone",
        x,
        base + h / 2,
        0,
        0.23,
        h,
        0.31,
      );
      if (k < n && e.d.level === 0)
        for (let i = 1; i < 8; i++)
          e.box(
            parent,
            id + ".rail" + String(k) + "." + String(i),
            "Baluster",
            "light",
            x + (i * (width - 0.23)) / (n * 8),
            base + h / 2,
            0,
            0.081,
            h,
            0.096,
          );
    }
  }
}

/** @param d - Active survey. @param p - Roof controls. @param parent - One volume.
 * @param c - Centre on the roof datum. @param width - X extent.
 * @param depth - Z extent. A hip joins two trapezoids to triangular cheeks.
 * A square plan becomes a pyramid; never emit a zero-length ridge. */
export function roof(
  d: Draft,
  p: Pick<Stalinka, "chimneys" | "pitch" | "roof" | "chimneyRise">,
  parent: string,
  c: V,
  width: number,
  depth: number,
) {
  const [x, base, z] = c,
    id = parent + ".roof",
    opt = { parent: id };
  d.group(id, "Roof", c, parent);
  d.box(id + ".deck", "RoofDeck", "panel", [x, base + 0.05, z], [width, 0.1, depth], {
    ...opt,
    solid: true,
  });
  const run = width / 2,
    span = depth / 2,
    hip = p.roof === "hip",
    peak = base + 0.11,
    slope = p.roof === "flat" ? 0 : Math.tan((p.pitch * Math.PI) / 180),
    rise = slope * (hip ? Math.min(run, span) : span),
    a = hip ? Math.max(run - span, 0) : run,
    b = hip ? Math.max(span - run, 0) : 0;
  if (!rise) d.box(id + ".sheet", "RoofPlane", "roof", [x, peak, z], [width, 0.045, depth], opt);
  else {
    for (const s of [-1, 1]) {
      const top = peak + rise;
      const side: V[] = [
        [x - run, peak, z + s * span],
        [x + run, peak, z + s * span],
        [x + a, top, z + s * b],
      ];
      if (a > 1e-5) side.push([x - a, top, z + s * b]);
      d.face(id + ".slope" + String(s), "RoofPlane", "roof", [0, 1, s], side, opt);
      const cheek: V[] = [
        [x + s * run, peak, z - span],
        [x + s * run, peak, z + span],
        [x + s * a, top, z + b],
      ];
      if (b > 1e-5) cheek.push([x + s * a, top, z - b]);
      d.face(
        id + ".end" + String(s),
        hip ? "RoofPlane" : "GableWall",
        hip ? "roof" : "wall",
        [s, 1, 0],
        cheek,
        opt,
      );
    }
    if (a + b > 1e-5)
      d.box(
        id + ".ridge",
        "RoofRidge",
        "metal",
        [x, peak + rise, z],
        [2 * a + 0.12, 0.09, 2 * b + 0.12],
        opt,
      );
  }
  // A broad combined service stack and a single flue have different
  // widths, but the fabricator and cap finish repeat across one property.
  const paired = d.random("roof.flueCluster");
  const hood = d.random("roof.hood") < 0.29 ? "stone" : "metal";
  const masonry = d.random("roof.render") < 0.39 ? "wall" : "brick";
  for (let i = 0; i < p.chimneys; i++) {
    const k = id + ".stack" + String(i),
      dx = 1.7 * run * ((i + 0.5) / p.chimneys - 0.5),
      dz = (i % 2 ? 1 : -1) * span * 0.24;
    const height =
      p.chimneyRise + Math.min(hip ? run - Math.abs(dx) : span, span - Math.abs(dz)) * slope;
    // The caps may not overlap even on the narrowest corner drum.
    const spacing = 1.7 * run / p.chimneys;
    const breadth = Math.min(spacing*0.86-0.14,
      0.55 + (d.random(k+".pair") < paired ? 0.58 : 0));
    d.box(k, "Chimney", masonry, [x + dx, peak + height / 2, z + dz], [breadth, height, 0.66], opt);
    d.box(
      k + ".cap",
      "ChimneyCap",
      hood,
      [x + dx, peak + height + 0.075, z + dz],
      [breadth + 0.14, 0.15, 0.81],
      opt,
    );
  }
}
