import type { Draft, V } from "../houses/draft";
import type { HillProfile } from "./profile";

/** @param d - Detail tier. @param p - Native surveyed roof. Open-sided
 * loggias share the same closed tile shell without adding a ghost wall.
 * The eaves follow the roof length independently of the house frontage. */
export function tiled(d: Draft, p: HillProfile) {
  const run = (p.ridgeAlongZ ? p.bodyWidth : p.bodyDepth) / 2 + 0.24;
  const long = (p.ridgeAlongZ ? p.bodyDepth : p.bodyWidth) / 2 + 0.24;
  const crown = long * (1 - p.hip),
    y = p.eaveHeight,
    top = y + p.ridge;
  const mid = (p.bodyFront + p.bodyBack) / 2;
  const at = (u: number, v: number, h: number): V =>
    p.ridgeAlongZ ? [p.bodyX + u, h, mid + v] : [p.bodyX + v, h, mid + u];
  const arrows = (u: number, v: number, h: number): V => (p.ridgeAlongZ ? [u, h, v] : [v, h, u]);
  for (const i of [-1, 1]) {
    const id = i < 0 ? "roof.west" : "roof.east",
      end = i * run;
    const e = at(end, -long, y),
      f = at(end, long, y),
      g = at(0, crown, top),
      h = at(0, -crown, top);
    d.face(id, "RoofPlane", "roof", arrows(i * p.ridge, 0, run), [e, f, g, h]);
    d.face(
      id + ".soffit",
      "Soffit",
      "beam",
      arrows(-i * p.ridge, 0, -run),
      [e, f, g, h].map(([x, v, z]) => [x, v - 0.112, z]),
    );
    d.beam(
      id + ".fascia",
      "Rafter",
      "wood",
      at(end, -long, y - 0.081),
      at(end, long, y - 0.081),
      0.218,
      0.101,
    );
    const rows = Math.ceil(run / 0.38);
    if (d.level !== 2) {
      for (let k = 1; k < rows; k += d.level === 0 ? 1 : 4) {
        const t = k / rows,
          len = crown + (long - crown) * t;
        const u = end * t + i * 0.012,
          y0 = top - p.ridge * t + 0.015;
        d.beam(
          id + ".course." + String(k),
          "TileCourse",
          k % 5 === 0 ? "tile" : "roof",
          at(u, -len + 0.027, y0),
          at(u, len - 0.027, y0),
          0.027,
          0.074,
        );
        if (d.level === 0) {
          const seams = Math.ceil((2 * len) / 0.824);
          for (let j = 1; j < seams; j++) {
            const v = ((2 * (j + (k % 2) * 0.36)) / seams - 1) * len;
            if (Math.abs(v) > len - 0.055) continue;
            // A shallow tile joint needs only the exterior face; don't
            // stream four buried interfaces beneath every ceramic ribbon.
            const start = y0 + 0.012,
              end = start - 0.152 * p.pitch;
            d.face(
              id + ".lap." + String(k) + "." + String(j),
              "TileLap",
              "roof",
              arrows(i * p.ridge, 0, run),
              [
                at(u, v - 0.024, start),
                at(u, v + 0.024, start),
                at(u + i * 0.152, v + 0.024, end),
                at(u + i * 0.152, v - 0.024, end),
              ],
            );
          }
        }
      }
    }
    const endLong = i * long,
      cap = i * crown;
    const tip = at(0, cap, top),
      a = at(-run, endLong, y),
      b = at(run, endLong, y);
    if (p.hip > 0) {
      d.face(id + ".hip", "RoofPlane", "roof", arrows(0, i * p.ridge, long - crown), [a, b, tip]);
      d.face(
        id + ".hipBack",
        "Soffit",
        "beam",
        arrows(0, -i * p.ridge, crown - long),
        [a, b, tip].map(([x, v, z]) => [x, v - 0.112, z]),
      );
      for (const s of [-1, 1])
        d.beam(
          id + ".hipcap." + String(s),
          "Ridge",
          "tile",
          at(s * run, endLong, y + 0.028),
          at(0, cap, top + 0.028),
          0.115,
          0.207,
        );
    } else if (p.kind === "masonry-house") {
      // Gable stands above the closed body. The eaves project; use the
      // supporting wall rather than roofing relief as the stone boundary.
      const wallEnd = endLong - i * 0.24;
      d.face(
        id + ".gable",
        "ExteriorWall",
        p.renderPlaster ? "plaster" : "stone",
        arrows(0, i, 0),
        [at(-run + 0.24, wallEnd, y), at(run - 0.24, wallEnd, y), at(0, wallEnd, top)],
      );
    }
  }
  d.beam(
    "roof.ridge",
    "Ridge",
    "tile",
    at(0, -crown, top + 0.047),
    at(0, crown, top + 0.047),
    0.116,
    0.198,
  );
  if (p.chimney) {
    const u = run * 0.4,
      v = long * 0.27,
      foot = top - p.ridge * 0.4 - 0.36,
      head = top + 0.48;
    d.box(
      "roof.stack",
      "Chimney",
      "stone",
      at(u, v, (head + foot) / 2),
      [0.515, head - foot, 0.463],
      { solid: true },
    );
    d.box("roof.cap", "ChimneyCap", "tile", at(u, v, head), [0.644, 0.133, 0.602]);
  }
}
