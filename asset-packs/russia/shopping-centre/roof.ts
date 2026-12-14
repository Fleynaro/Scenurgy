import type { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import { marquee } from "./signs";
import type { ShoppingCentre as P } from "./parameters";

/** The roof follows each actual footprint. Mechanical units share no
 * airspace with clerestory strips, the directory extension or gable.
 * The hall gable uses two inclined panels with triangular return caps. */
export function roof(
  d: Draft,
  p: P,
  id: string,
  x: number,
  w: number,
  back: number,
  front: number,
  y: number,
  detail: number,
) {
  const depth = front - back,
    z = (front + back) / 2;
  d.box(id + ".deck", "RoofDeck", "roof", [x, y + 0.055, z], [w, 0.11, depth], { parent: id });
  d.box(
    id + ".rearCap",
    "Parapet",
    "rail",
    [x, y + p.parapet / 2, back + 0.095],
    [w, p.parapet, 0.19],
    { parent: id },
  );
  if (id === "hall" && p.gable) {
    const h = p.gable,
      base = y + Math.max(p.drumCrown, p.parapet),
      tip = base + h;
    const centre = new Elevation(d, 0, front);
    d.box(id + ".loft", "ExteriorWall", "wall", [x, (base + y) / 2, z], [w, base - y, depth], {
      parent: id,
    });
    for (const s of [-1, 1]) {
      d.beam(
        id + ".slope" + String(s + 2),
        "RoofPlane",
        "metal",
        [x + (s * w) / 2, base, z],
        [x, tip, z],
        0.18,
        depth + 0.18,
        { parent: id },
      );
      const end = s > 0 ? front : back;
      d.face(
        id + ".gable" + String(s + 2),
        "GableWall",
        "panel",
        [0, 0, s],
        [
          [x - w / 2, base, end],
          [x + w / 2, base, end],
          [x, tip, end],
        ],
        { parent: id },
      );
      if (d.level < 2)
        d.beam(
          id + ".crest" + String(s + 2),
          "RoofRib",
          "beam",
          [x + (s * w) / 2, base, front + 0.13],
          [x, tip, front + 0.13],
          0.28,
          0.15,
          { parent: id },
        );
    }
    d.box(id + ".ridge", "RoofRidge", "beam", [x, tip, z], [0.2, 0.21, depth + 0.21], {
      parent: id,
    });
    marquee(centre, p, id, x, w, tip, detail);
    return;
  }
  const n = Math.min(p.plant, Math.floor(w / 2.2));
  // Leave the last 40% for front directory towers. Fan grilles are
  // material-backed slats, never a unique per-unit texture.
  for (let i = 0; i < n; i++) {
    const key = id + ".hv" + String(i + 1),
      u = x + (w / n) * (i + 0.5 - n / 2),
      length = Math.min(1.81, depth * 0.24);
    const z = back + depth * 0.25,
      h = 0.58 + 0.62 * d.random(key);
    d.box(key, "VentStack", "metal", [u, y + 0.11 + h / 2, z], [1.69, h, length], { parent: id });
    if (d.level < 2) {
      d.box(
        key + ".lid",
        "ChimneyCap",
        "trim",
        [u, y + 0.15 + h, z],
        [1.78, 0.095, length + 0.12],
        { parent: key },
      );
      if (d.level === 0 && detail > 0)
        for (let j = 0; j < 4; j++)
          d.box(
            key + ".vent" + String(j + 1),
            "Louvre",
            "dark",
            [u, y + 0.11 + h * (0.3 + 0.15 * j), z + length / 2 + 0.025],
            [1.41, 0.044, 0.06],
            { parent: key },
          );
    }
  }
  const rows = Math.min(p.skylight, Math.floor(w / 2.6));
  for (let i = 0; i < rows; i++) {
    const u = x + w * ((i + 0.5) / rows - 0.5),
      key = id + ".sky" + String(i + 1);
    const len = depth * 0.19;
    d.box(key, "RoofLightFrame", "trim", [u, y + 0.27, z], [1.18, 0.33, len], { parent: id });
    if (d.level < 2)
      d.box(key + ".glass", "RoofGlazing", "tile", [u, y + 0.455, z], [1.055, 0.06, len * 0.94], {
        parent: key,
      });
    if (detail === 3 && d.level === 0)
      for (let j = 1; j <= 3; j++)
        d.box(
          key + ".rib" + String(j),
          "RoofRib",
          "metal",
          [u, y + 0.486, z + len * (j / 4 - 0.5)],
          [1.12, 0.08, 0.055],
          { parent: key },
        );
  }
}
