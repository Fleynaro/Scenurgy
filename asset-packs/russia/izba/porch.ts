import { bookGate } from "@scenurgy/buildings-pack/architecture";
import type { Elevation } from "../elevation";
import type { Izba } from "./parameters";
import type { Bore } from "./wall";

/** Balustrade in the horizontal elevation chart. Keep both end posts at Far
 * so no horizontal rail appears suspended when the pickets are removed. */
function rail(
  e: Elevation,
  p: Izba,
  parent: string,
  id: string,
  x: number,
  z: number,
  u: number,
  t: number,
  y: number,
) {
  const { d } = e,
    h = p.railing;
  if (h < 0.14) return;
  const n =
    d.level === 2
      ? 1
      : Math.max(2, Math.round((Math.hypot(u - x, t - z) * p.balusters) / (d.level + 1)));
  for (let i = 0; i <= n; i++) {
    const post = i === 0 || i === n,
      s = post ? 0.078 : 0.042,
      a = x + ((u - x) * i) / n,
      b = z + ((t - z) * i) / n;
    if (!post && d.random(id + String(i)) < 0.6 * p.damage) continue;
    e.box(
      parent,
      id + "." + (i === n ? "end" : String(i)),
      post ? "CornerPost" : "Baluster",
      "trim",
      a,
      y + h / 2,
      b,
      s,
      h,
      s,
    );
    if (!d.level && !post && p.lace > 0.34)
      e.box(
        parent,
        id + "." + String(i) + ".knop",
        "SpindleBead",
        "accent",
        a,
        y + h * 0.45,
        b,
        s * 1.6,
        h * 0.21,
        s * 1.6,
      );
  }
  d.beam(id + ".top", "Handrail", "accent", e.at(x, y + h, z), e.at(u, y + h, t), 0.072, 0.09, {
    parent,
  });
}
/** @param x - Flight centre. @param width - Landing width, fit to jamb spacing.
 * @param balcony - A gallery at the upper storey carries a guard across its nose.
 * A stacked porch uses that deck as its own weather cover; never duplicate roofs. */
function landing(
  e: Elevation,
  p: Izba,
  parent: string,
  x: number,
  width: number,
  y: number,
  balcony: boolean,
  stacked: boolean,
) {
  const { d } = e,
    t = p.deck,
    w = width / 2,
    key = parent + ".deck";
  e.box(parent, key, "StairLanding", "floor", x, y - 0.078, t / 2, width, 0.156, t, true);
  const head = balcony || stacked ? p.storeyHeight - 0.06 : 2.476 - 0.12 * (t + 0.12);
  if (!balcony) {
    const steps = Math.max(1, Math.ceil(y / p.stairRise));
    for (let i = 0; i < steps; i++) {
      const h = (y * (steps - i)) / steps;
      e.box(
        parent,
        parent + ".step" + String(i),
        "StairTread",
        "floor",
        x,
        h / 2,
        t + 0.15 + 0.3 * i,
        width - 0.16,
        h,
        0.3,
        true,
      );
    }
    for (const s of [-1, 1]) {
      const at = x + s * (w - 0.082),
        id = parent + (s > 0 ? ".right" : ".left");
      e.box(
        parent,
        id + ".post",
        "CornerPost",
        "floor",
        at,
        head / 2 + y / 2 - 0.025,
        t - 0.096,
        0.135,
        head + y - 0.05,
        0.135,
        true,
      );
      if (!d.level)
        d.beam(
          id + ".brace",
          "CanopyBrace",
          "accent",
          e.at(at, head + y - 0.72, t - 0.096),
          e.at(at - s * 0.44, head + y - 0.072, t - 0.096),
          0.091,
          0.095,
          { parent },
        );
    }
  }
  for (const s of [-1, 1]) {
    const u = x + s * (w - 0.08);
    rail(e, p, parent, parent + (s > 0 ? ".east" : ".west"), u, 0.092, u, t - 0.143, y);
  }
  if (balcony) {
    rail(e, p, parent, parent + ".nose", x - w + 0.078, t - 0.085, x + w - 0.078, t - 0.085, y);
    for (const s of [-1, 1]) {
      const at = x + s * (w - 0.11);
      d.beam(
        parent + ".knee" + String(s),
        "CanopyBrace",
        "floor",
        e.at(at, y - 0.85, 0),
        e.at(at, y - 0.135, t - 0.1),
        0.15,
        0.14,
        { parent },
      );
    }
  } else if (!stacked) {
    const run = t + 0.22;
    e.box(
      parent,
      parent + ".hood",
      "Canopy",
      "roof",
      x,
      y + 2.45 - 0.06 * run,
      run / 2,
      width + 0.24,
      0.11,
      run * Math.hypot(1, 0.12),
      false,
      Math.atan(0.12),
    );
    e.box(
      parent,
      parent + ".fascia",
      "CanopyTrim",
      "trim",
      x,
      y + 2.45 - 0.12 * run,
      run,
      width + 0.28,
      0.17,
      0.067,
    );
  }
}
/** Entrance hardware follows its own leaf, not the surrounding building. The
 * full bearing remains closed; this preview intentionally has no traversal port. */
export function porch(
  e: Elevation,
  p: Izba,
  o: Bore,
  width: number,
  balcony: boolean,
  stacked: boolean,
) {
  const { x, y, w, h, id } = o,
    { d } = e,
    v = y + h / 2;
  d.group(id, "Entrance", e.at(x, y), id.slice(0, id.lastIndexOf(".")));
  for (const s of [-1, 1])
    e.box(
      id,
      id + ".jamb" + String(s),
      "DoorJamb",
      "trim",
      x + s * (w / 2 + 0.051),
      v,
      -0.012,
      0.108,
      h,
      0.24,
    );
  e.box(id, id + ".head", "DoorLintel", "trim", x, y + h + 0.077, -0.012, w + 0.26, 0.16, 0.24);
  const from = d.shapes.length;
  e.box(id, id + ".leaf", "EntranceDoor", "tile", x, v, 0.079, w - 0.008, h - 0.018, 0.066);
  e.box(
    id,
    id + ".pull",
    "DoorHandle",
    "metal",
    x + w / 2 - 0.12,
    y + 1.04,
    0.151,
    0.047,
    0.21,
    0.09,
  );
  if (d.level < 2)
    for (const s of [-1, 1]) {
      e.box(
        id,
        id + ".brace" + String(s),
        "DoorPanel",
        "dark",
        x,
        v + s * h * 0.334,
        0.117,
        w - 0.02,
        0.095,
        0.043,
      );
      if (!d.level)
        e.box(
          id,
          id + ".strap" + String(s),
          "StrapHinge",
          "metal",
          x - w * 0.34,
          v + s * h * 0.334,
          0.146,
          w * 0.32,
          0.052,
          0.023,
        );
    }
  bookGate(d, [id], balcony ? "Open balcony door" : "Open entrance", 0, [
    {
      from,
      pivot: e.at(x - w / 2, y, 0.118),
      radians: -Math.PI * 0.478,
      parts: new Set(d.shapes.slice(from).map((s) => s.id)),
    },
  ]);
  landing(e, p, id, x, width, y, balcony, stacked);
}
