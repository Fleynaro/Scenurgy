import type { Draft } from "../houses/draft";
import type { HillProfile } from "./profile";
import { courtPlan } from "./access";
import { bearing } from "./shapes";

/** @param d - Tier. @param p - Grade schedule. Lay the treads before any
 * stone cheeks or roof supports. The shade is off-axis and may be disabled
 * without changing the dimensions, grade or approach on either side. */
export function court(d: Draft, p: HillProfile) {
  const { treads, lowSides, highSides, columns } = courtPlan(p);
  for (const [i, b] of treads.entries()) {
    const id = "court.tread." + String(i);
    bearing(d, id, b, "StairTread", "floor");
    if (d.level !== 2 && i > 0 && b.top > (treads[i - 1]?.top ?? Infinity) + 0.001) {
      const lip = b.z + b.depth / 2 - 0.05;
      d.box(
        id + ".edge",
        "StairNosing",
        "mortar",
        [b.x, b.top - 0.026, lip],
        [b.width, 0.052, 0.101],
        { solid: true },
      );
    }
    if (d.level === 0 && b.depth > 0.49) {
      for (let j = 1; j <= 3; j++) {
        const u = b.x + ((j + (i % 2) * 0.38) / 4 - 0.5) * b.width;
        d.box(
          id + ".joint." + String(j),
          "MortarJoint",
          "mortar",
          [u, b.top + 0.0015, b.z],
          [0.008, 0.003, b.depth * 0.985],
        );
      }
    }
  }
  for (const [i, b] of [...lowSides, ...highSides].entries()) {
    const id = "court.terrace." + String(i),
      s = i % 2 === 0 ? -1 : 1;
    bearing(d, id, b, "RetainingWall", "stone");
    const x = b.x + s * (b.width / 2 - 0.192);
    d.box(id + ".parapet", "Parapet", "stone", [x, b.top + 0.43, b.z], [0.384, 0.86, b.depth], {
      solid: true,
    });
    if (d.level < 2)
      d.box(
        id + ".coping",
        "Coping",
        "mortar",
        [x - s * 0.025, b.top + 0.858, b.z],
        [0.423, 0.092, b.depth],
      );
    // Low buttresses lie inside the flanking terraces, not on the gangway.
    if (d.level !== 2)
      for (const a of [-1, 1]) {
        const z = b.z + a * (b.depth * 0.35);
        d.box(
          id + ".buttress." + String(a),
          "Buttress",
          "worn",
          [x - s * 0.18, b.top + 0.239, z],
          [0.521, 0.478, 0.37],
          { solid: true },
        );
      }
    if (p.bench) {
      const u = x - s * 0.533;
      d.box(
        id + ".seat",
        "Bench",
        "stone",
        [u, b.top + 0.425, b.z],
        [0.459, 0.116, b.depth * 0.56],
        { solid: true },
      );
      for (const a of [-1, 1])
        d.box(
          id + ".seatbase." + String(a),
          "Bearing",
          "mortar",
          [u, b.top + 0.191, b.z + a * b.depth * 0.223],
          [0.342, 0.382, 0.271],
          { solid: true },
        );
    }
  }
  if (!p.shade) return;
  const base = Math.max(p.rise, 0.022),
    y = base + 2.51;
  const west = p.routeWidth / 2 + 0.47,
    east = p.width / 2 - 0.43;
  const roofRun = east - west + 0.46,
    z = -p.depth / 4,
    depth = p.depth / 2 - 0.245;
  for (const [i, b] of columns.entries()) {
    const id = "shade.post." + String(i);
    bearing(d, id, b, "Column", "wood");
    d.box(id + ".plinth", "Plinth", "mortar", [b.x, base + 0.125, b.z], [0.417, 0.25, 0.419]);
    const ux = b.x + (b.x <= (west + east) / 2 ? 0.322 : -0.322);
    if (d.level < 2)
      d.beam(
        id + ".brace",
        "Brace",
        "beam",
        [b.x, y - 0.432, b.z],
        [ux, y - 0.112, b.z],
        0.076,
        0.108,
      );
  }
  for (const x of [west, east]) {
    const id = "shade.plate." + String(x === west ? 0 : 1);
    d.beam(
      id,
      "TieBeam",
      "beam",
      [x, y - 0.066, z - depth / 2],
      [x, y - 0.066, z + depth / 2],
      0.178,
      0.152,
    );
  }
  d.beam(
    "shade.roof",
    "RoofPlane",
    "roof",
    [west - 0.23, y + 0.206, z],
    [east + 0.23, y - 0.102, z],
    0.145,
    depth,
    { solid: true },
  );
  if (d.level === 0) {
    for (let i = 1; i < Math.ceil(roofRun / 0.3); i++) {
      const t = i / Math.ceil(roofRun / 0.3),
        x = west - 0.23 + t * roofRun,
        h = y + 0.283 - 0.308 * t;
      d.beam(
        "shade.course." + String(i),
        "TileCourse",
        "tile",
        [x, h, z - depth / 2],
        [x, h, z + depth / 2],
        0.025,
        0.065,
      );
    }
  }
}
