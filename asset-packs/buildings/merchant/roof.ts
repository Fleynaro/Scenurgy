import type { Draft, V } from "../houses/draft";
import type { TradeProfile } from "./profile";
import type { frame } from "./frame";

/** @param d - Requested level. @param p - Admitted line of eaves.
 * @param upper - Shared elevations. The short axis is not always the public
 * face: a long cross-ridge inn can present a broad eave to the square. */
export function roof(d: Draft, p: TradeProfile, upper: ReturnType<typeof frame>) {
  const { width, depth, elevations } = upper;
  const half = (p.ridgeAlongZ ? width : depth) / 2,
    length = p.ridgeAlongZ ? depth : width;
  const h = p.floors * p.storeyHeight,
    top = h + p.ridge;
  // Extend 16 cm beyond the gable. The final 9 cm of the plot allowance
  // contains the tile gauge even for a steep pitch and a maximal jetty.
  const edge = half + 0.16,
    drop = (p.ridge * edge) / half;
  /** @param u - Cross-roof offset. @param y - Height. @param s - Station along ridge.
   * @returns Building axes, shared by rafters, eaves and chimney supports. */
  const at = (u: number, y: number, s: number): V =>
    p.ridgeAlongZ ? [p.houseX + u, y, p.houseZ + s] : [p.houseX + s, y, p.houseZ + u];
  for (const side of elevations) {
    if ((side.axis % 2 === 0) !== p.ridgeAlongZ) continue;
    const id = "gable.end." + String(side.axis);
    d.face(id, "ExteriorWall", "plaster", side.out, [
      side.at(-half, h, 0),
      side.at(half, h, 0),
      side.at(0, top, 0),
    ]);
    side.panel(id + ".plate", "beam", 0, h, 0.011, half * 2, 0.18, 0.081, "WallPlate");
    // Flank a central loft shutter with two uninterrupted braces. Neither
    // cuts the opening, even on the shortest valid pair of roof planes.
    const hatch = Math.min(1.11, p.ridge * 0.42),
      w = Math.min(0.99, half * 0.33);
    side.panel(id + ".hatch", "wood", 0, h + 0.18 + hatch / 2, 0.019, w, hatch, 0.057, "Shutter");
    for (const sign of [-1, 1]) {
      const end = id + (sign < 0 ? ".left" : ".right");
      const jamb = w / 2 + 0.048;
      const high = top - (p.ridge * jamb) / half;
      side.panel(end + ".post", "beam", sign * jamb, (high + h) / 2, 0.014, 0.102, high - h, 0.05);
      side.brace(
        end + ".brace",
        sign * (half - 0.14),
        h + 0.089,
        sign * jamb,
        high - 0.21,
        0.025,
        0.128,
      );
      side.brace(end + ".barge", sign * edge, top - drop, 0, top, 0.167, 0.19);
      if (d.level < 2)
        side.brace(
          end + ".strut",
          sign * jamb,
          h + 0.154,
          sign * (half * 0.52),
          top - p.ridge * 0.54,
          0.021,
          0.111,
        );
    }
    if (d.level < 2) {
      side.panel(id + ".head", "beam", 0, h + 0.21 + hatch, 0.017, w + 0.2, 0.118, 0.058, "Lintel");
      side.brace(id + ".strap", -w * 0.47, h + 0.2, w * 0.47, h + 0.14 + hatch, 0.08, 0.061);
      if (p.ridge > 2.9)
        side.panel(
          id + ".collar",
          "beam",
          0,
          h + p.ridge * 0.58,
          0.029,
          half * 0.84,
          0.112,
          0,
          "TieBeam",
        );
    }
  }
  for (const sign of [-1, 1]) {
    const id = "roof." + (sign < 0 ? "west" : "east");
    d.beam(
      id + ".slope",
      "RoofPlane",
      "roof",
      at(sign * edge, top - drop, 0),
      at(0, top, 0),
      0.131,
      length + 0.32,
      { solid: true },
    );
    d.beam(
      id + ".edge",
      "Rafter",
      "beam",
      at(sign * edge, top - drop - 0.047, -length / 2 - 0.14),
      at(sign * edge, top - drop - 0.047, length / 2 + 0.14),
      0.151,
      0.1,
    );
    if (d.level === 0) {
      // Courses project a few centimetres through the upper tile face.
      // Offset normal to the slope, rather than vertically on steep roofs.
      const count = Math.ceil(Math.hypot(drop, edge) / 0.439);
      const normal = 0.065 / Math.hypot(drop, edge);
      for (let j = 1; j < count; j++) {
        const u = sign * ((edge * j) / count + drop * normal),
          y = top - (drop * j) / count + edge * normal;
        d.beam(
          id + ".lap." + String(j),
          "TileCourse",
          "roof",
          at(u, y, -length / 2 - 0.134),
          at(u, y, length / 2 + 0.134),
          0.025,
          0.032,
        );
      }
      for (let i = 0; i <= 8; i++) {
        const v = (i / 8 - 0.5) * (length - 0.24);
        d.beam(
          id + ".tail." + String(i),
          "Rafter",
          "wood",
          at(sign * (edge - 0.23), top - drop - 0.15, v),
          at(sign * edge, top - drop - 0.15, v),
          0.113,
          0.09,
        );
      }
    }
  }
  d.beam(
    "roof.cap",
    "Ridge",
    "tile",
    at(0, top + 0.05, -length / 2 - 0.17),
    at(0, top + 0.05, length / 2 + 0.17),
    0.17,
    0.238,
  );
  if (p.lucarne) {
    const side = elevations.find((s) => s.axis === (p.ridgeAlongZ ? 1 : 0));
    if (side) loft(d, p, half, length, side);
  }
  if (!p.chimney) return;
  // Pass the shaft through the roof by a full course, then finish above the ridge.
  const u = -half * 0.38,
    s = length * 0.205,
    head = top + 0.58,
    foot = top - p.ridge * 0.38 - 0.66;
  d.box("roof.stack", "Chimney", "stone", at(u, (foot + head) / 2, s), [0.56, head - foot, 0.65]);
  d.box("roof.coping", "ChimneyCap", "brick", at(u, head, s), [0.71, 0.17, 0.79]);
  if (d.level < 2) d.box("roof.flue", "Flue", "dark", at(u, head + 0.085, s), [0.32, 0.035, 0.41]);
}

/** @param d - LOD budget. @param p - Shared stock. @param half - Half span.
 * @param length - Ridge run. @param side - Drawing board at the outward eave.
 * A merchant's loft gets daylight from a dormer on the side opposite its
 * fireplace. Terminate the hipped cheeks inside the main pitch; neither
 * the base course nor the ridge should float when the pitch is adjusted. */
function loft(
  d: Draft,
  p: TradeProfile,
  half: number,
  length: number,
  side: ReturnType<typeof frame>["elevations"][number],
) {
  const halfWidth = Math.min(0.898, 0.113 * length, 0.416 * p.ridge);
  const sill = p.storeyHeight * p.floors + 0.234 * p.ridge,
    rise = Math.min(p.ridge * 0.652, 1.987);
  const face = -0.208 * half,
    head = sill + 0.582 * rise,
    roof = sill + rise;
  const back = face - (half * rise) / p.ridge - 0.24;
  const stations = length > 8.48 && p.kind === "coaching-inn" ? [-0.241, 0.241] : [0];
  for (const [n, t] of stations.entries()) {
    const id = "roof.lucarne." + String(n),
      mid = t * length;
    side.panel(
      id + ".box",
      "plaster",
      mid,
      (head + sill) / 2 - 0.084,
      back,
      2 * halfWidth,
      head - sill + 0.168,
      face - back,
      "ExteriorWall",
    );
    d.face(id + ".gable", "ExteriorWall", "plaster", side.out, [
      side.at(mid - halfWidth, head, face),
      side.at(mid + halfWidth, head, face),
      side.at(mid, roof, face),
    ]);
    for (const s of [-1, 1]) {
      const end = id + (s < 0 ? ".left" : ".right"),
        x = mid + s * halfWidth;
      const z = (back + face) / 2;
      d.beam(
        end + ".tile",
        "RoofPlane",
        "roof",
        side.at(x, head, z),
        side.at(mid, roof, z),
        0.109,
        face - back + 0.19,
      );
      side.brace(end + ".rake", x, head, mid, roof, face + 0.105, 0.122);
      if (d.level !== 2)
        side.panel(
          end + ".stud",
          "beam",
          x - s * 0.057,
          (sill + head) / 2,
          face,
          0.106,
          head - sill,
          0.052,
        );
    }
    side.panel(
      id + ".frame",
      "beam",
      mid,
      (sill + head) / 2,
      face + 0.001,
      1.169 * halfWidth,
      (head - sill) * 0.91,
      0.059,
      "WindowFrame",
    );
    side.panel(
      id + ".light",
      "glass",
      mid,
      (sill + head) / 2,
      face + 0.061,
      0.94 * halfWidth,
      (head - sill) * 0.71,
      0,
      "GlassPane",
    );
    if (d.level !== 2) {
      side.panel(
        id + ".post",
        "trim",
        mid,
        (sill + head) / 2,
        face + 0.062,
        0.063,
        (head - sill) * 0.78,
        0,
        "WindowFrame",
      );
      side.panel(
        id + ".rail",
        "beam",
        mid,
        head - 0.047,
        face + 0.014,
        halfWidth * 2,
        0.098,
        0.066,
      );
    }
  }
}
